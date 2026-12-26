"""Main-model profiles. No model management, story or session storage."""
import json
import re
import socket
import ssl
from urllib.error import HTTPError
from urllib.parse import urlsplit
import engine
import review
import speech

MAIN = ('adapter','text','model','budget','length','narratorLength','temperature','top_p')
OPTIONAL = dict(description='',server='',instructions='',narratorInstructions='',template='',
                thinking='auto',top_k=None,min_p=None,repeat_penalty=None,temporary=False)
EXTRA = dict(top_k=(0,1000),min_p=(0,1),repeat_penalty=(1,2))
LIMITS = dict(name=80,server=120,description=1000,instructions=2000,narratorInstructions=1000,template=2000)


def validate(raw):
    if not isinstance(raw,dict):
        raise ValueError('badProfile')
    p={k:raw[k] for k in ('id','name',*MAIN)}
    p.update({k:raw.get(k,d) for k,d in OPTIONAL.items()})
    if not re.fullmatch('[a-z0-9-]{8,50}',p['id']) or not p['name'].strip():
        raise ValueError('badProfile')
    for k,n in LIMITS.items():
        if not isinstance(p[k],str) or len(p[k])>n:
            raise ValueError('badProfile')
    if p['adapter'] not in ('kobold','openai','llama') or type(p['temporary']) is not bool:
        raise ValueError('badProfile')
    if any(type(p[k]) is not int for k in ('budget','length','narratorLength')):
        raise ValueError('budgetSettings')
    if any(type(p[k]) not in (int,float) for k in ('temperature','top_p')):
        raise ValueError('badSampler')
    engine.settings(p)
    if p['text']:
        url=urlsplit(p['text'])
        if url.username is not None or url.password is not None or url.port==0 or re.search(r'[\s\\]',p['text']):
            raise ValueError('badAddress')
    for k,(lo,hi) in EXTRA.items():
        v=p[k]
        if v is not None and (type(v) not in (float,int) or not lo<=v<=hi or (k=='top_k' and type(v) is not int)):
            raise ValueError('badSampler')
    pattern=p['template']
    if pattern and (pattern.count('{system}')!=1 or pattern.count('{user}')!=1 or
                    pattern.index('{system}')>pattern.index('{user}')):
        raise ValueError('badTemplate')
    if p['thinking'] not in ('auto','on','off') or (pattern and p['thinking']!='auto'):
        raise ValueError('badThinking')
    if p['adapter']=='openai' and (p['thinking']!='auto' or any(p[k] is not None for k in EXTRA)):
        raise ValueError('unsupportedProfile')
    return p


def settings(raw):
    # Deterministic view until the first explicit save. No write on read or during play.
    if 'profiles' not in raw:
        cfg=engine.settings(raw)
        first=dict(id='initial-main',name='Standard',temporary=True,**{k:cfg[k] for k in MAIN})
        return dict(cfg,speech=speech.settings(raw.get('speech',{})),profiles=[validate(first)],defaultProfile=first['id'],profileRev=0,
                    assignments=review.assignments({},set()))
    rows=raw['profiles']
    if not isinstance(rows,list) or not 1<=len(rows)<=64:
        raise ValueError('badProfile')
    profiles=[validate(row) for row in rows]
    if len({p['id'] for p in profiles})!=len(rows) or len({p['name'].strip().casefold() for p in profiles})!=len(rows):
        raise ValueError('duplicateProfile')
    primary=next((p for p in profiles if p['id']==raw['defaultProfile']),None)
    if not primary:
        raise ValueError('missingProfile')
    # Mirror the default for 0.6.4 and standalone tools, without duplicating globals per profile.
    cfg=engine.settings({**raw,**{k:primary[k] for k in MAIN}})
    return dict(cfg,speech=speech.settings(raw.get('speech',{})),profiles=profiles,defaultProfile=primary['id'],profileRev=raw.get('profileRev',0),
                assignments=review.assignments(raw.get('assignments',{}),{p['id'] for p in profiles}))


def resolve(cfg,selection='',temporary=False):
    key=selection or cfg['defaultProfile']
    p=next((p for p in cfg['profiles'] if p['id']==key),None)
    if not p:
        raise ValueError('missingProfile')
    if temporary and not p['temporary']:
        raise ValueError('tempBlocked')
    return {**{k:cfg[k] for k in engine.DEFAULT},**p}


def probe(profile):
    if not isinstance(profile,dict):
        raise ValueError('badProfile')
    try:
        p=validate(dict(profile,name='Probe',id='probe-main'))
    except ValueError as exc:
        if str(exc)=='text' or 'port' in str(exc).lower():
            raise ValueError('badAddress') from None
        raise
    if not p['text']:
        raise ValueError('badAddress')
    # Only metadata on explicit request. Never send a story or ask for a completion.
    paths=['/v1/models']
    if p['adapter']=='kobold':
        paths.insert(0,'/api/v1/model')
    for path in paths:
        try:
            with engine.request(p['text'],path,None,4) as response:
                data=json.loads(response.read(262144))
            ids=([data.get('result')] if path=='/api/v1/model' else
                 [row.get('id') for row in data['data'] if isinstance(row,dict)])
            ids=list(dict.fromkeys(x for x in ids if isinstance(x,str) and 0<len(x)<=512 and
                                   x!='koboldcpp/protected-model'))
            if ids:
                return dict(models=ids[:50],source=path,listed=p['model'] in ids)
        except (OSError,ValueError,TypeError,AttributeError,KeyError) as exc:
            reason=probe_error(exc)
            if reason not in ('probePath','probeFormat','probeFailed'):
                raise ValueError(reason) from None
        else:
            reason='probeEmpty'
    raise ValueError(reason)


def probe_error(exc):
    cause=getattr(exc,'reason',exc)
    if isinstance(exc,HTTPError):
        exc.close()
        return {401:'probeAuth',403:'probeAuth',404:'probePath',405:'probePath',
                429:'probeBusy',503:'probeBusy'}.get(exc.code,'probeFailed')
    if isinstance(cause,ssl.SSLError):
        return 'probeTLS'
    if isinstance(cause,socket.gaierror):
        return 'probeDNS'
    if isinstance(cause,TimeoutError):
        return 'probeFailedTimeout'
    if isinstance(cause,ConnectionRefusedError):
        return 'probeRefused'
    if not isinstance(exc,OSError):
        return 'probeFormat'
    return 'probeFailed'


def image_probe(data):
    address=data.get('image','')
    path={'sd':'/sdapi/v1/sd-models','openai':'/v1/models'}.get(data.get('imageAdapter'))
    if not path:
        raise ValueError('imageManual')
    try:
        if not address or urlsplit(address).username is not None or not engine.settings({'image':address})['image']:
            raise ValueError()
        urlsplit(address).port
    except (ValueError,TypeError):
        raise ValueError('badAddress') from None
    try:
        with engine.request(address,path,None,4) as response:
            value=json.loads(response.read(262144))
        rows=value if path.startswith('/sdapi') else value['data']
        if not isinstance(rows,list):
            raise ValueError()
        return dict(count=len(rows))
    except (OSError,ValueError,TypeError,KeyError) as exc:
        raise ValueError(probe_error(exc)) from None
