"""RPfFree 0.9.24. One private workspace, loopback or protected LAN."""
import networking
import maintenance
import speech
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import tempfile
import threading
import time
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
import engine
import profiles
import manager
import review

WEB=Path(__file__).parent/'web'
ROOT=Path(os.environ.get('RP_DATA','var/data'))
CONFIG=Path(os.environ.get('RP_CONFIG','var/config'))/'settings.json'
lock=threading.RLock()
slot=threading.Lock()
admission=threading.Lock()
auxiliary=None
jobs={}
sessions={}
failures={}

def read(path,default=None):
    return json.loads(path.read_text('utf8')) if path.exists() else default

def save(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile('w',dir=path.parent,encoding='utf8',delete=False) as f:
        try:
            json.dump(data,f,ensure_ascii=False,allow_nan=False)
            f.flush()
            os.fsync(f.fileno())
            f.close()
            os.replace(f.name,path)
        finally:
            Path(f.name).unlink(missing_ok=True)

def password(value,salt):
    return hashlib.scrypt(value.encode(),salt=bytes.fromhex(salt),n=16384,r=8,p=1).hex()

def matches(value,auth):
    return not auth or hmac.compare_digest(auth['hash'],password(value,auth['salt']))

_card_fields=set('id name age description appearance personality speech strengths weaknesses interests likes dislikes background relations notes examples values boundaries approach development noAgency forms motives pic archivedRules'.split())
_card_fields.update('catalog artwork scenario greetings groupGreetings bookIds passive voice behavior dubbing'.split())
LIBRARY_FIELDS=dict(people=_card_fields,players=_card_fields,
    worlds=set('id name world lore constantLore worldEntries pic worldPic catalog artwork bookIds book passive'.split()),
    groups=set('id name playerId playerCharacterId worldId members narratorPic archivedRules catalog'.split()))

def record(kind,key):
    if kind not in ('people','players','worlds','groups','stories','directions') or not re.fullmatch('[a-z0-9-]{8,50}',key):
        raise ValueError('id')
    return ROOT/kind/(key+'.json')

def update(data):
    kind,key=data['kind'],data['id']
    path=record(kind,key)
    with lock:
        current=read(path,{})
        if current.get('rev',0)!=data.get('rev',0):
            return None
        obj=data.get('item')
        if obj is None:
            path.unlink(missing_ok=True)
            return {}
        if data.get('temporary') or obj.get('temp') or obj.get('temporary') or not obj.get('name','').strip() or obj['id']!=key:
            raise ValueError('item')
        if kind=='directions':
            terms=engine.direction_terms(obj.get('directions'))
            if not terms or len(obj['name'])>80:
                raise ValueError('dirEmpty')
            obj=dict(id=key,name=obj['name'].strip(),directions=terms)
        obj.update(rev=data.get('rev',0)+1,modified=time.time())
        save(path,obj)
        return dict(rev=obj['rev'],modified=obj['modified'])

def start_draft(data,library=False):
    """Create new records only. A failed library copy must not commit the story."""
    items=data['copies']
    if data.get('temporary') or not isinstance(items,list) or len(items)>(80 if library else 7) or (library and not items):
        raise ValueError('item')
    with lock:
        paths=set()
        batch=[]
        allowed=('people','worlds','players','groups') if library else ('people','worlds','players','stories')
        for row in (items if library else items+[dict(kind='stories',item=data['item'])]):
            obj=row['item']
            kind=row['kind']
            if library and (set(obj)-LIBRARY_FIELDS[kind] or len(obj.get('name',''))>80):
                raise ValueError('badExchange')
            if (kind not in allowed or
                (kind=='stories' and len(batch)!=len(items)) or obj.get('temp') or obj.get('temporary') or
                obj.get('rev') or not obj.get('name','').strip()):
                raise ValueError('item')
            path=record(kind,obj['id'])
            if path in paths or path.exists():
                raise ValueError('conflict')
            paths.add(path)
            obj.update(rev=1,modified=time.time())
            batch.append((path,obj))
        written=[]
        try:
            for path,obj in batch:
                save(path,obj)
                written.append(path)
        except Exception:
            for path in written:
                path.unlink(missing_ok=True)
            raise
        return [dict(rev=1,modified=obj['modified']) for _,obj in batch]

class Job(threading.Event):
    def __init__(self,cfg):
        super().__init__()
        self.cfg=cfg
        self.key=secrets.token_hex(16)
        self.guard=threading.Lock()
        self.sent=False
        self.result=None

    def begin_request(self):
        with self.guard:
            if self.is_set():
                return False
            self.sent=True
            return True


def abort(job):
    # The key is generated here and never supplied by a client. Never issue an
    # unkeyed interrupt on a model shared with another application.
    with job.guard:
        if job.result:
            return job.result
        job.set()
        job.result='stopLocal' if job.sent else 'stopBefore'
        if job.sent and job.cfg['adapter']=='kobold' and job.key:
            for delay in (0,.12,.3):
                if delay:
                    time.sleep(delay)
                try:
                    reply=engine.fetch(job.cfg['text'],'/api/extra/abort',{'genkey':job.key},3)
                    if str(reply.get('success')).lower()=='true':
                        job.result='stopAccepted' if str(reply.get('done')).lower()=='true' else 'stopPending'
                        break
                except (OSError,ValueError,AttributeError):
                    break
        return job.result

def enter(ident,job,optional=False):
    """Only one inference. Never queue a helper ahead of a player."""
    global auxiliary
    with admission:
        if ident in jobs:return False
        if not optional and auxiliary is not None:
            abort(auxiliary)
            if not slot.acquire(timeout=3):return False
        elif not slot.acquire(False):return False
        if optional:auxiliary=job
        jobs[ident]=job
        return True


def release(ident,job):
    global auxiliary
    with job.guard:
        if auxiliary is job:auxiliary=None
        jobs.pop(ident,None)
        slot.release()


class Handler(BaseHTTPRequestHandler):
    def parse_request(self):
        if not super().parse_request():
            return False
        net=getattr(self.server,'network',None)
        if net:
            if not networking.check_headers(self.headers,net):
                self.send_error(403)
                return False
            for h in ('X-Real-IP','X-Forwarded-Proto','X-Forwarded-For','Forwarded'):
                del self.headers[h]
            self.headers['X-Forwarded-Proto']=net['mode']
        return True

    def log_message(self,*args):
        pass

    def begin(self,status=200,mime='application/json',cookie=None):
        self.send_response(status)
        self.send_header('Content-Type',mime if mime=='audio/wav' else mime+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'")
        if cookie is not None:
            self.send_header('Set-Cookie','rp='+cookie+'; HttpOnly; SameSite=Strict; Path=/'+
                             ('; Secure' if self.headers.get('X-Forwarded-Proto')=='https' else ''))
        self.end_headers()

    def send(self,value,status=200,cookie=None):
        self.begin(status,cookie=cookie)
        self.line(value)

    def line(self,value):
        self.wfile.write((json.dumps(value,ensure_ascii=False)+'\n').encode())
        self.wfile.flush()

    def do_GET(self):
        if self.path=='/health':
            return self.send(dict(version='0.9.24',ready=True,busy=slot.locked()))
        name='index.html' if self.path=='/' else self.path[1:]
        path=WEB/name
        if not re.fullmatch(r'[\w-]+\.(html|css|js|json|svg)',name) or not path.is_file():
            return self.send({},404)
        self.begin(200,mimetypes.guess_type(name)[0])
        self.wfile.write(path.read_bytes())

    def do_POST(self):
        with maintenance.track() as allowed:
            if not allowed or (maintenance.debian and Path('/var/lib/rpffree-maintenance-pending').exists()):
                if self.path=='/api/list' and not self.headers.get('Cookie'):
                    return self.send({'error':'login'},401)
                return self.send({'error':'maintenanceBusy'},503)
            return self.dispatch_post()

    def dispatch_post(self):
        try:
            if self.headers.get('X-RP')!='1' or self.headers.get_content_type()!='application/json':
                return self.send({},403)
            length=int(self.headers.get('Content-Length',0))
            if length>64*1024*1024:
                return self.send({'error':'size'},413)
            d=json.loads(self.rfile.read(length))
            cfg=read(CONFIG,{})
            auth=cfg.pop('_auth',None)
            lan=bool(getattr(self.server,'network',None))
            if (lan or maintenance.debian) and not auth:
                return self.send({'error':'lanProtected'},403)
            welcome=not (cfg.get('_setup') or cfg.get('profiles') or cfg.get('text'))
            # Optional site preset. Never change the active voice or write on read.
            raw_speech=cfg.get('speech',{})
            cfg=profiles.settings(cfg)
            if 'servers' not in raw_speech:
                try:
                    extra=read(Path('/etc/rpffree/speech-profile.json'))
                    if extra:
                        cfg['speech']=speech.settings(raw_speech,extra)
                except (ValueError,OSError):
                    pass
            session=SimpleCookie(self.headers.get('Cookie','')).get('rp')
            sid=session.value if session else ''
            now=time.monotonic()
            tab=maintenance.tab_id(self.headers)
            addr=self.headers.get('X-Real-IP',self.client_address[0])
            protected_action=(self.path=='/api/config' or
                (self.path=='/api/maintenance' and d.get('action')!='status'))
            if auth and protected_action and sessions.get(sid,0)>=now:
                with lock:
                    failures[addr]=[x for x in failures.get(addr,[]) if x>now-60]
                    if len(failures[addr])>=6:
                        return self.send({'error':'wait'},429)
                    if not matches(d.get('current',''),auth):
                        failures[addr].append(now)
                        return self.send({'error':'password'},403)
            if self.path=='/api/login':
                addr=self.headers.get('X-Real-IP',self.client_address[0])
                with lock:
                    failures[addr]=[x for x in failures.get(addr,[]) if x>now-60]
                    if len(failures[addr])>=6:
                        return self.send({'error':'wait'},429)
                    if not matches(d['password'],auth):
                        failures[addr].append(now)
                        return self.send({'error':'password'},401)
                    token=secrets.token_urlsafe(32)
                    sessions[token]=now+43200
                    return self.send({},cookie=token)
            if auth and sessions.get(sid,0)<now:
                return self.send({'error':'login'},401)
            if maintenance.debian and self.path=='/api/list':
                maintenance.register(tab,sid,'open',d.get('playing',False))
            if self.path=='/api/tab':
                if maintenance.debian:
                    maintenance.register(tab,sid,'close' if d.get('close') else 'open',d.get('playing',True))
                return self.send({})
            if self.path=='/api/maintenance':
                if not maintenance.debian or not auth or (lan and self.headers.get('X-Forwarded-Proto')!='https'):
                    return self.send({'error':'maintenanceDenied'},403)
                return self.send(maintenance.command(d,tab,sid,bool(jobs) or slot.locked()))
            if self.path=='/api/logout':
                maintenance.register(tab,sid,'close')
                sessions.pop(sid,None)
                return self.send({},cookie='')
            if self.path=='/api/skip-setup':
                with lock:
                    stored=read(CONFIG,{})
                    if stored.get('_auth')!=auth:
                        return self.send({'error':'login'},401)
                    if not stored.get('_setup'):
                        save(CONFIG,{**stored,'_setup':True})
                return self.send({})
            if self.path=='/api/image-test':
                return self.send(profiles.image_probe(d))
            if self.path=='/api/config':
                with lock:
                    stored=read(CONFIG,{})
                    if stored.get('_auth')!=auth:
                        return self.send({'error':'password'},403)
                    version=stored.get('profileRev',0)
                    if d['config'].get('profileRev',0)!=version or ('profiles' not in d['config'] and (version or cfg['text'])):
                        return self.send({'error':'profileConflict'},409)
                    new=profiles.settings(d['config'])
                    if (lan or maintenance.debian) and (d.get('disable') or (d.get('password') and len(d['password'].strip())<12)):
                        return self.send({'error':'lanProtected'},400)
                    new['_setup']=True
                    new['profileRev']=version+1
                    if d.get('password'):
                        salt=secrets.token_hex(16)
                        auth=dict(salt=salt,hash=password(d['password'],salt))
                    if auth and not d.get('disable'):
                        new['_auth']=auth
                    save(CONFIG,new)
                    if d.get('password') or d.get('disable'):
                        sessions.clear()
                    return self.send({})
            if self.path=='/api/speech-test':
                test=speech.profile(d['profile'])
                if d.get('discover'):
                    return self.send(speech.discover(test))
                # Unsaved endpoints can only receive the built-in neutral sample.
                phrase='Am frühen Morgen öffnen sich die Türen. Wir hören die Vögel am Fluss.'
                audio=speech.synthesize(test,dict(text=phrase,voice=d.get('voice',''),temporary=False))
                self.begin(mime='audio/wav')
                self.wfile.write(audio)
                return
            if self.path=='/api/speech':
                if d.get('profileRev')!=cfg['profileRev']:
                    return self.send(dict(error='profileConflict'),409)
                selected=speech.resolve(cfg['speech'],d.get('server',cfg['speech']['active']))
                audio=speech.synthesize(selected,d)
                self.begin(mime='audio/wav')
                self.wfile.write(audio)
                return
            if self.path=='/api/manager':
                link=manager.access(self.headers,self.client_address[0])
                if not link:return self.send(dict(error='adminDenied'),403)
                changing=d.get('action') in ('apply','undo')
                if changing and not slot.acquire(False):return self.send(dict(error='notIdle'),409)
                try:
                    result=manager.dispatch(link,d)
                    return self.send(result,400 if 'error' in result else 200)
                except Exception:
                    return self.send(dict(error='managerError'),502)
                finally:
                    if changing:slot.release()
            if self.path=='/api/probe':
                return self.send(profiles.probe(d['profile']))
            if self.path=='/api/review':
                if d.get('profileRev')!=cfg['profileRev']:return self.send(dict(error='profileConflict'),409)
                options=review.task(d['options'])
                if type(d.get('temporary')) is not bool or not isinstance(d.get('source'),int):
                    return self.send(dict(error='badSource'),400)
                key=d.get('profileId') if options['mode']=='main' else options['profile']
                target=profiles.resolve(cfg,key,d['temporary'])
                return self.suggestion(d,target,options)
            if self.path in ('/api/chat','/api/draft','/api/compose','/api/ready'):
                if d.get('profileRev',0)!=cfg['profileRev']:
                    return self.send({'error':'profileConflict'},409)
                cfg=profiles.resolve(cfg,d.get('profileId'),d.get('temporary',False) or d.get('story',{}).get('temp'))
            if self.path=='/api/list':
                items={}
                for kind in ('people','players','groups','worlds','stories','directions'):
                    items[kind]=[]
                    for path in (ROOT/kind).glob('*.json'):
                        item=read(path)
                        if item:
                            items[kind].append({k:item[k] for k in ('id','name','modified','rev')}
                                               if kind=='stories' else item)
                    items[kind].sort(key=lambda x:-x['modified'])
                return self.send(dict(items=items,config=cfg,protected=bool(auth),welcome=welcome,lan=lan or maintenance.debian,
                                      maintenance=maintenance.debian and (not lan or self.headers.get('X-Forwarded-Proto')=='https'),
                                      manage=bool(manager.access(self.headers,self.client_address[0]))))
            if self.path=='/api/story':
                return self.send(read(record('stories',d['id'])))
            if self.path=='/api/import-library':
                return self.send(start_draft(d,library=True))
            if self.path=='/api/start-draft':
                return self.send(start_draft(d))
            if self.path=='/api/save':
                result=update(d)
                return self.send(result if result is not None else {'error':'conflict'},409 if result is None else 200)
            if self.path=='/api/ready':
                # Cancellation acknowledgement may precede the end of the stream.
                free=not slot.locked()
                if free and cfg['adapter']=='kobold':
                    try:
                        state=engine.fetch(cfg['text'],'/api/extra/perf',None,2)
                        free=state.get('idle') in (True,1) and state.get('queue')==0
                    except (OSError,ValueError,AttributeError):
                        free=False
                return self.send(dict(ready=free and not slot.locked()))
            if self.path=='/api/cancel':
                job=jobs.get(d['id'])
                return self.send(dict(status=abort(job) if job else 'stopLocal'))
            if self.path in ('/api/chat','/api/draft','/api/compose'):
                return self.chat(d,cfg)
            if self.path=='/api/picture':
                return self.send(dict(pic='data:image/png;base64,'+engine.picture(d['prompt'],cfg,d.get('size','512x512'))))
            if self.path=='/api/vision' and re.match(r'^data:image/(jpeg|png|webp);base64,',d['pic']):
                return self.send(dict(text=engine.describe(d['pic'],cfg)))
            self.send({},404)
        except HTTPError as e:
            self.send({'error':'HTTP '+str(e.code)},502)
        except (BrokenPipeError,ConnectionResetError,ConnectionAbortedError):
            pass
        except (ValueError,TypeError,KeyError,AttributeError) as e:
            self.send({'error':str(e)[:45]},400)
        except Exception:
            self.send({'error':'backend'},502)

    def suggestion(self,data,cfg,options):
        ident=data['id']
        job=Job(cfg)
        if not enter(ident,job,True):
            return self.send(dict(error='busy'),409)
        timer=threading.Timer(options['seconds'],abort,(job,))
        timer.daemon=True
        timer.start()
        try:
            result=review.suggest(data,cfg,options,job)
            if job.is_set():raise TimeoutError
            return self.send(result)
        except TimeoutError:
            abort(job)
            return self.send(dict(error='streamTimeout'),504)
        except Exception as exc:
            code=str(exc) if isinstance(exc,ValueError) else ''
            return self.send(dict(error=code if code in ('taskBudget','badSuggestion','badSource','busy','badTask') else 'backend'),502)
        finally:
            timer.cancel()
            release(ident,job)

    def chat(self,data,cfg):
        ident=data['id']
        job=Job(cfg)
        if not enter(ident,job):
            return self.send({'error':'busy'},409)
        try:
            if self.path=='/api/compose':
                return self.send(engine.story_draft(data,cfg,job))
            if self.path=='/api/draft':
                return self.send(dict(text=engine.character_draft(data['fields'],cfg,job)))
            self.begin(200,'application/x-ndjson')
            for event in engine.stream(data['story'],data['speaker'],cfg,job):
                if 'stats' in event:
                    event['stats'].update(profileId=cfg['id'],profileName=cfg['name'],requestedModel=cfg['model'])
                self.line(event)
        except (BrokenPipeError,ConnectionResetError,ConnectionAbortedError):
            abort(job)
        except TimeoutError:
            abort(job)
            if self.path in ('/api/draft','/api/compose'):
                return self.send(dict(error='streamTimeout'),504)
            self.line(dict(error='streamTimeout'))
        except Exception as e:
            if self.path=='/api/compose':
                code=str(e) if isinstance(e,ValueError) and str(e) in ('draftBudget','draftFormat','cancelled','dirLimit') else 'backend'
                return self.send(dict(error=code),502)
            if self.path=='/api/draft':
                return self.send(dict(error='backend'),502)
            self.line(dict(error=str(e)[:64] if isinstance(e,(HTTPError,ValueError)) else 'backend'))
        finally:
            release(ident,job)

if __name__=='__main__':
    os.umask(0o077)
    networking.serve(Handler,CONFIG,read)
