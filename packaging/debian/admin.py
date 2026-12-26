"""Debian maintenance worker. Root-owned paths, fixed actions, no shell or web-supplied URLs."""
import datetime as dt
import fcntl
import getpass
import grp
import hashlib
import http.client
import json
import os
from pathlib import Path
import pwd
import re
import runpy
import secrets
import shutil
import stat
import subprocess
import sys
import tempfile
import time
from urllib.parse import urljoin, urlsplit

STATE=Path('/var/lib/rpffree-maint')
HOME=Path('/var/lib/rpffree')
ETC=Path('/etc/rpffree')
BACKUPS=Path('/var/backups/rpffree')
STATUS=HOME/'updates.json'
ACTIVE=Path('/run/rpffree-maint.active')
PENDING=STATE/'transaction.json'
HOLD=Path('/var/lib/rpffree-maintenance-pending')
KEY=STATE/'signers'
MANUAL=STATE/'manual.json'
SOURCE=STATE/'source.json'
CURRENT=STATE/'current'
FEED=Path('/var/cache/rpffree/channel')
PROGRAM=Path('/usr/lib/rpffree')
TOKEN=Path('/run/rpffree-upgrading')
SERVICE='rpffree.service'
PUBLIC=runpy.run_path(str(Path(__file__).with_name('release_version.py')))
VERSION=re.compile(r'[0-9]+\.[0-9]+\.[0-9]+-[a-z0-9.~]{1,48}')
SNAP=re.compile('[0-9]{8}-[0-9]{6}-[a-f0-9]{8}')
ROOTS={'config':HOME/'config','data':HOME/'data','site':ETC}


def require(ok):
    if not ok:
        raise ValueError('check')


def run(*args,body=None,cwd=None):
    return subprocess.run(args,cwd=cwd,check=True,input=body or b'',stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL).stdout.decode().strip()


def installed():
    return run('dpkg-query','-W','-f=${Version}','rpffree')


def write(path,value,mode=0o600):
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
        f.write(json.dumps(value,ensure_ascii=False).encode())
        f.flush()
        os.fsync(f.fileno())
        os.fchmod(f.fileno(),mode)
    os.replace(f.name,path)
    fd=os.open(path.parent,os.O_DIRECTORY)
    try: os.fsync(fd)
    finally: os.close(fd)


def read(path,default=None):
    return json.loads(path.read_bytes()) if path.exists() else default


def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()


REPO=re.compile(r'[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}')


def repository():
    # Trust is selected once at first installation, never by a web request or network response.
    if not os.path.lexists(MANUAL):
        return None
    require(not os.path.lexists(KEY))
    st=MANUAL.lstat()
    require(stat.S_ISREG(st.st_mode) and st.st_uid==0 and not st.st_mode&0o077)
    repo=read(MANUAL)['repository']
    require(REPO.fullmatch(repo) and '..' not in repo)
    return repo


def status(**fields):
    cfg=read(SOURCE,{})
    old=read(STATUS,{})
    repo=repository()
    if repo:
        if fields.get('result') in ('failed','installed','rolledBack','recovery') or fields.get('available')=='':
            old.update(release='',immutable=None,checked=0,changes='',available='')
        fields.update(repository=repo,digest='')
    old.update(fields,installed=installed(),channel=cfg.get('channel','test'),
               automatic=bool(cfg.get('auto')),configured=bool(cfg.get('url')),
               latestBackup=max((p.name for p in BACKUPS.iterdir() if SNAP.fullmatch(p.name)),default=''))
    write(STATUS,old,0o644)


def validate_data(root):
    # Stage only complete records. Never interpret a backup as executable input.
    auth=read(root/'config/settings.json')['_auth']
    require(re.fullmatch('[a-f0-9]{32}',auth['salt']) and re.fullmatch('[a-f0-9]{128}',auth['hash']))
    for path in (root/'data').rglob('*.json'):
        obj=read(path)
        require(isinstance(obj,dict) and not obj.get('temp') and not obj.get('temporary'))
        require(obj.get('id')==path.stem)
    require(read(root/'config/schema.json',{'schema':0})['schema'] in (0,1))


def inventory(root):
    records={}
    for base in ROOTS:
        path=root/base
        require(path.is_dir() and not path.is_symlink())
        for p in [path,*path.rglob('*')]:
            info=p.lstat()
            directory=stat.S_ISDIR(info.st_mode)
            require(directory or (stat.S_ISREG(info.st_mode) and info.st_nlink==1))
            records[str(p.relative_to(root))]=[info.st_uid,info.st_gid,info.st_mode&0o777,
                                               None if directory else digest(p)]
    return records


def verify_snapshot(folder):
    expected=read(folder/'inventory.json')
    require(expected['files']==inventory(folder))
    if 'sourceHash' in expected:
        require(digest(folder/'source.json')==expected['sourceHash'])
    validate_data(folder)
    return expected


def backup():
    ident=time.strftime('%Y%m%d-%H%M%S')+'-'+secrets.token_hex(4)
    require(not (BACKUPS/ident).exists())
    with tempfile.TemporaryDirectory(dir=BACKUPS) as temp:
        dest=Path(temp)/'copy'
        dest.mkdir()
        for key,path in ROOTS.items():
            run('cp','-a','--',path,dest/key)
        shutil.copyfile(SOURCE,dest/'source.json')
        write(dest/'inventory.json',dict(version=installed(),files=inventory(dest),sourceHash=digest(dest/'source.json')))
        verify_snapshot(dest)
        os.sync()
        dest.rename(BACKUPS/ident)
    return ident


def restore(ident):
    require(SNAP.fullmatch(ident))
    src=BACKUPS/ident
    require(verify_snapshot(src)['version']==installed())
    for name,target in ROOTS.items():
        with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
            stage=Path(tmp)/'new'
            run('cp','-a','--',src/name,stage)
            target.rename(Path(tmp)/'old')
            try: stage.rename(target)
            except BaseException:
                (Path(tmp)/'old').rename(target)
                raise
    validate_data(HOME)
    if 'sourceHash' in read(src/'inventory.json'):
        cfg=read(src/'source.json')
        source_valid(cfg['url'])
        require(cfg['channel'] in ('test','stable') and type(cfg['auto']) is bool)
        write(SOURCE,cfg)
    for name,(_,_,_,sha) in read(src/'inventory.json')['files'].items():
        key,_,rel=name.partition('/')
        if sha: require(digest(ROOTS[key]/rel)==sha)


def source_valid(url):
    if url=='local': return
    u=urlsplit(url)
    require(u.scheme=='https' and u.hostname and u.username is None and not u.query and not u.fragment
            and u.port!=0 and re.fullmatch(r'https://[a-zA-Z0-9.:-]+(/[a-zA-Z0-9._~+-]+)*',url)
            and '..' not in url)


# Only an administrator-selected GitHub release directory opts into redirects.
# Other HTTPS directories remain direct. Never inherit proxies or credentials.
GITHUB=re.compile(r'https://github\.com/(?P<repo>[A-Za-z0-9][A-Za-z0-9-]{0,38}/'
                  r'[A-Za-z0-9_-][A-Za-z0-9._-]{0,99})/releases/'
                  r'(?P<route>latest/download|download/[A-Za-z0-9_][A-Za-z0-9._+~-]{0,127})')
ASSET=re.compile(r'https://release-assets\.githubusercontent\.com/'
                 r'github-production-release-asset/[0-9]+/'
                 r'[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}\?'
                 r"[A-Za-z0-9._~!$&'()*+,;=:@/?%-]+")


def release_target(base,name,location):
    source=GITHUB.fullmatch(base)
    require(source and location and len(location)<=16384 and location.isascii()
            and all(32<ord(c)<127 for c in location)
            and '#' not in location and '\\' not in location)
    if source['route']=='latest/download':
        # A relative Location may only resolve to this repository's tagged asset.
        require((location.startswith('https://github.com/') or re.match(r'^/[^/]',location))
                and '?' not in location and '%' not in location
                and not any(part in ('.','..') for part in location.split('/')))
        target=urljoin(base+'/'+name,location)
        directory,_,filename=target.rpartition('/')
        tag=GITHUB.fullmatch(directory)
        require(tag and tag['repo']==source['repo'] and tag['route'].startswith('download/')
                and '..' not in directory and filename==name)
        return target
    # The opaque query is used for this request only. No further hops from the CDN.
    require(ASSET.fullmatch(location))
    return location


def https_file(base,name,limit):
    url=base+'/'+name
    # Longest permitted chain: latest -> tagged file -> asset -> 200.
    for _ in range(3):
        u=urlsplit(url)
        conn=http.client.HTTPSConnection(u.hostname,u.port,timeout=12)
        try:
            conn.request('GET',u.path+('?' + u.query if u.query else ''))
            with conn.getresponse() as response:
                if response.status==200:
                    data=response.read(limit+1)
                    require(0<len(data)<=limit and not response.length)
                    return data
                require(response.status in (301,302,303,307,308))
                require(u.hostname=='github.com')
                locations=response.headers.get_all('Location',[])
                require(len(locations)==1)
                url=release_target(url.rpartition('/')[0],name,locations[0])
        finally:
            conn.close()
    raise ValueError('check')


def fetch(url,folder,name,limit):
    source_valid(url)
    require(re.fullmatch('[A-Za-z0-9._~-]+',name) and name not in ('.','..'))
    if url=='local':
        path=FEED/name
        for p in [FEED.parent,FEED,path]:
            info=p.lstat()
            require(not p.is_symlink() and info.st_uid==0 and not info.st_mode&0o022)
        require(path.is_file())
        with path.open('rb') as stream:
            data=stream.read(limit+1)
    else:
        data=https_file(url,name,limit)
    require(0<len(data)<=limit)
    (folder/name).write_bytes(data)


def signature(file,sig,namespace):
    run('ssh-keygen','-Y','verify','-f',KEY,'-I','rpffree','-n',namespace,'-s',sig,body=file.read_bytes())


def package(folder,version,sha):
    require(VERSION.fullmatch(version) or (repository() and PUBLIC['VERSION'].fullmatch(version)))
    f=folder/'package.deb'
    require(digest(f)==sha)
    repo=repository()
    if repo is None:
        signature(f,folder/'package.sig','rpffree-deb')
    else:
        require(not os.path.lexists(folder/'package.sig'))
        require(run('dpkg-deb','-f',f,'RPfFree-Repository')==repo)
        require(run('dpkg-deb','-f',f,'Architecture')=='all')
    require(run('dpkg-deb','-f',f,'Package')=='rpffree' and run('dpkg-deb','-f',f,'Version')==version)
    return f


def manifest(folder,config):
    for name in ('release.json','release.json.sig'):
        fetch(config['url'],folder,name,65536)
    file=folder/'release.json'
    signature(file,folder/'release.json.sig','rpffree-release')
    d=read(file)
    require(d['schema']==1 and d['product']=='rpffree' and d['architecture']=='all'
            and d['distribution']=='debian-13' and d['channel']==config['channel']
            and VERSION.fullmatch(d['package']) and d['application']==d['package'].split('-')[0])
    name='rpffree_'+d['package']+'_all.deb'
    require(set(d['files'])=={name,name+'.sig','install.sh'} and all(
        re.fullmatch('[a-f0-9]{64}',v) for v in d['files'].values()))
    require(isinstance(d['changes'],str) and len(d['changes'])<=2000)
    require(time.time()<d['expires'] and d['created']<=time.time()+300)
    version=installed()
    if d['package']!=version:
        run('dpkg','--compare-versions',d['package'],'gt',version)
    return d,digest(file)


def release_info(repo,channel):
    require(REPO.fullmatch(repo) and '..' not in repo and channel in ('stable','test'))
    client=http.client.HTTPSConnection('api.github.com',timeout=12)
    try:
        client.request('GET',f'/repos/{repo}/releases?per_page=30',
                       headers={'Accept':'application/vnd.github+json','User-Agent':'RPfFree'})
        with client.getresponse() as response:
            require(response.status==200)
            raw=response.read(2097153)
            require(len(raw)<=2097152 and not response.length)
    finally:
        client.close()
    entries=json.loads(raw)
    require(isinstance(entries,list) and len(entries)<=30)
    best=None
    for item in entries:
        if item.get('draft') is not False:
            continue
        assets=[a for a in item['assets'] if a.get('state')=='uploaded'
                and a['name'].startswith('rpffree_') and a['name'].endswith('_all.deb')]
        if len(assets)!=1: continue
        try:
            version=PUBLIC['from_asset'](assets[0]['name'])
        except ValueError:
            continue
        _,kind,tag,_=PUBLIC['release'](version)
        if item.get('tag_name')!=tag or item.get('prerelease') is not (kind=='test'):
            continue
        if channel=='stable' and kind!='stable':
            continue
        if best and not newer(version,best['available']): continue
        notes=item.get('body') or ''
        require(isinstance(notes,str))
        best=dict(available=version,release=tag,immutable=item.get('immutable') is True,
                  changes=notes[:4000]+('…' if len(notes)>4000 else ''))
    require(best)
    return best


def newer(a,b):
    rc=subprocess.run(['dpkg','--compare-versions',a,'gt',b],stderr=subprocess.DEVNULL).returncode
    require(rc in (0,1))
    return rc==0


def check():
    repo=repository()
    cfg=read(SOURCE)
    if repo:
        info=release_info(repo,cfg['channel'])
        result='available' if newer(info['available'],installed()) else 'current'
        status(result=result,checked=int(time.time()),**info)
        return
    with tempfile.TemporaryDirectory(dir=STATE) as tmp:
        d,pin=manifest(Path(tmp),cfg)
        status(result='available' if installed()!=d['package'] else 'current',
               available=d['package'],digest=pin,changes=d['changes'],checked=int(time.time()))


def migrate():
    # Version 1 introduces a storage marker. Preserve all records, including unknown fields.
    validate_data(HOME)
    marker=HOME/'config/schema.json'
    if not marker.exists():
        write(marker,{'schema':1})
        shutil.chown(marker,user='rpffree',group='rpffree')
    validate_data(HOME)


def health():
    run('systemctl','start',SERVICE)
    run('python3','-EsB',PROGRAM/'verify_start.py')
    require(not run('dpkg','-V','rpffree').replace('??5?????? c /etc/rpffree/service.env','').strip())


def unpack(folder):
    info=read(folder/'info')
    deb=package(folder,info['version'],info['sha'])
    TOKEN.touch(mode=0o600)
    try:
        run('dpkg','--force-confold','--install',deb)
    finally:
        TOKEN.unlink(missing_ok=True)
    require(installed()==info['version'])


def rollback():
    tx=read(PENDING)
    run('systemctl','stop',SERVICE)
    old=STATE/'previous' if (STATE/'previous').exists() else CURRENT
    require(read(old/'info')['version']==tx['old'])
    unpack(old)
    restore(tx['snapshot'])
    health()
    if old!=CURRENT:
        if CURRENT.exists(): shutil.rmtree(CURRENT)
        old.rename(CURRENT)
    PENDING.unlink(); HOLD.unlink(missing_ok=True)
    status(result='rolledBack',available='',digest='',changes='')


def manual_update(path,sha):
    require(repository() and re.fullmatch('[a-f0-9]{64}',sha))
    require(path.is_absolute() and not path.is_symlink() and path.is_file())
    require(0<path.stat().st_size<=67108864)
    old=read(CURRENT/'info')
    require(old['version']==installed())
    package(CURRENT,old['version'],old['sha'])
    with tempfile.TemporaryDirectory(dir=STATE) as tmp:
        candidate=Path(tmp)/'new'
        candidate.mkdir()
        dest=candidate/'package.deb'
        with path.open('rb') as src, dest.open('xb') as f:
            f.write(src.read(67108865))
        require(dest.stat().st_size<=67108864 and digest(dest)==sha)
        new=run('dpkg-deb','-f',dest,'Version')
        package(candidate,new,sha)
        require(newer(new,old['version']))
        channel=PUBLIC['release'](new)[1]
        cfg=read(SOURCE)
        require(cfg['channel']==channel or (cfg['channel']=='test' and channel=='stable'))
        write(candidate/'info',dict(version=new,sha=sha))
        require(shutil.disk_usage(STATE).free>134217728)
        quiet()
        snapshot=backup()
        print('Backup:',snapshot,flush=True)
        if (STATE/'previous').exists(): shutil.rmtree(STATE/'previous')
        write(PENDING,dict(old=old['version'],snapshot=snapshot))
        try:
            HOLD.touch(mode=0o600)
            unpack(candidate)
            # A confirmed stable installation leaves the beta feed. Rollback
            # restores source.json from the same snapshot as the user data.
            if channel!=cfg['channel']:
                write(SOURCE,dict(cfg,channel=channel))
            migrate()
            health()
            CURRENT.rename(STATE/'previous')
            candidate.rename(CURRENT)
            status(result='installed',available=new,digest='',changes='',previous=old['version'])
            HOLD.unlink(missing_ok=True)
            PENDING.unlink()
        except BaseException:
            rollback()
            sys.exit('Update fehlgeschlagen. Vorherigen Stand wiederhergestellt. / Update failed. Previous version restored.')
        print('OK',new)


def quiet():
    require(subprocess.run(['systemctl','is-active','--quiet',SERVICE]).returncode==3)


def offline(args):
    op,*rest=args
    if op=='update':
        file,sha=rest
        quiet()
        ACTIVE.touch(mode=0o600)
        try:
            manual_update(Path(file),sha)
        finally:
            if not PENDING.exists(): ACTIVE.unlink(missing_ok=True)
    elif op=='source':
        require(repository() is None)
        url,channel=rest
        source_valid(url)
        require(channel in ('test','stable'))
        write(SOURCE,dict(url=url,channel=channel,auto=False))
        status(result='ready',available='',changes='',digest='',checked=0)
    elif op=='target':
        url,mode=rest
        sys.path.insert(0,str(PROGRAM))
        import targets
        targets.validate(url)
        require(url and mode in ('allow','token','remove'))
        cfg=read(targets.FILE,dict(allowed=[],tokens={}))
        cfg['tokens'].pop(url,None)
        if mode=='token':
            require(sys.stdin.isatty() and url.startswith('https://'))
            value=getpass.getpass('Bearer-Token: ')
            require(re.fullmatch('[!-~]{1,4096}',value))
            cfg['tokens'][url]=value
        cfg['allowed']=sorted((set(cfg['allowed'])-{url})|({url} if mode!='remove' else set()))
        cfg['restrict']=True
        write(targets.FILE,cfg,0o640)
        shutil.chown(targets.FILE,group='rpffree')
    elif op=='recover':
        require(PENDING.is_file())
        ACTIVE.touch(mode=0o600)
        rollback()
        ACTIVE.unlink()
    elif op=='verify':
        ident,=rest
        require(SNAP.fullmatch(ident))
        print(verify_snapshot(BACKUPS/ident)['version'])
    elif op=='remove':
        quiet()
        require(rest in (['keep'],['delete','keep-backups'],['delete','delete-backups']))
        if rest[0]=='delete':
            require(input('Alle Nutzerdaten und Einstellungen löschen? DATEN LÖSCHEN eingeben: ')=='DATEN LÖSCHEN')
            if rest[1]=='delete-backups':
                require(input('Auch lokale Sicherungen löschen? SICHERUNGEN LÖSCHEN eingeben: ')=='SICHERUNGEN LÖSCHEN')
        marker=Path('/run/rpffree-removing')
        marker.touch(mode=0o600)
        try:
            run('dpkg','--purge' if rest[0]=='delete' else '--remove','rpffree')
        finally: marker.unlink(missing_ok=True)
        if rest[0]=='delete':
            for folder in (HOME,ETC,STATE):
                if folder.exists(): shutil.rmtree(folder)
            if rest[1]=='delete-backups': shutil.rmtree(BACKUPS)
            run('userdel','rpffree')
            if FEED.exists(): shutil.rmtree(FEED)
    else:
        quiet()
        if op=='backup': print(backup())
        elif op=='restore':
            ident,confirm=rest
            require(confirm=='RESTORE' and SNAP.fullmatch(ident))
            require(verify_snapshot(BACKUPS/ident)['version']==installed())
            safety=backup()
            try: restore(ident)
            except BaseException:
                restore(safety)
                raise
            status(result='ready',available='',digest='',changes='',checked=0)
            print('OK',safety)
        else: raise ValueError()


def main():
    os.umask(0o077)
    require(os.getuid()==0)
    os.chdir('/')
    with open('/run/rpffree-network.lock','a') as network_lock, open('/run/rpffree-maint.lock','a') as lock:
        fcntl.flock(network_lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        args=sys.argv[1:]
        require(args==['recover'] or not PENDING.exists())
        if args not in (['worker'],['scheduled']):
            offline(args)
            return
        scheduled=args==['scheduled']
        if scheduled:
            if not read(SOURCE,{}).get('auto'): return
            action='check'
        else:
            import signal
            signal.alarm(5)
            action=sys.stdin.buffer.readline(100).decode('ascii').rstrip('\n')
            signal.alarm(0)
            require(re.fullmatch(r'check|backup|enable|disable',action))
        guarded=action=='backup'
        if guarded: ACTIVE.touch(mode=0o600)
        try:
            status(result='busy')
            if not scheduled:
                sys.stdout.write('1')
                sys.stdout.flush()
            if action=='check':
                check()
            elif action=='backup':
                backup()
                status(result='saved')
            elif action in ('enable','disable'):
                cfg=read(SOURCE)
                require(cfg and cfg['url'])
                write(SOURCE,dict(cfg,auto=action=='enable'))
                status(result='ready')
        except BaseException:
            status(result='recovery' if PENDING.exists() else 'failed',available='',digest='',changes='')
            raise
        finally:
            if guarded and not PENDING.exists(): ACTIVE.unlink(missing_ok=True)


if __name__=='__main__':
    try: main()
    except Exception:
        sys.exit('Wartung abgelehnt oder fehlgeschlagen. Quelle, Berechtigungen, Version, Sicherung und Dienststatus prüfen.')
