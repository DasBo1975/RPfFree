"""Root-only first installation and subsequent supervised network configuration."""
import argparse
import grp
import hashlib
import http.client
import ipaddress
import json
import os
from pathlib import Path
import shutil
import socket
import ssl
import subprocess
import sys
import tempfile
import time

from networking import private, validate

BASE=Path('/etc/rpffree')
ACTIVE=BASE/'network'
UNIT='rpffree.service'


def addresses():
    rows=json.loads(subprocess.check_output(['ip','-j','-4','addr','show','up','scope','global']))
    result=[]
    for row in rows:
        for record in row['addr_info']:
            try:
                addr=record['local']
                private(addr)
                network=ipaddress.ip_interface(addr+'/'+str(record['prefixlen'])).network
                private(str(network))
            except ValueError:
                continue
            result.append((row['ifname'],addr,str(network)))
    return result


def choose(args, rows):
    mode=args.mode
    if mode is None:
        print('Zugang wählen · 1 HTTPS im LAN (empfohlen) · 2 Lokal / eigener Proxy · 3 HTTP im LAN')
        mode={'1':'https','2':'local','3':'http'}[input('Auswahl [1]: ').strip() or '1']
    p=args.port if args.port is not None else (8200 if args.mode else int(input('Port [8200]: ').strip() or '8200'))
    if not 1024<=p<=65535:
        raise ValueError('Port muss zwischen 1024 und 65535 liegen.')
    if mode=='local':
        return dict(address='127.0.0.1',port=p,mode=mode)
    if not rows:
        raise ValueError('Keine aktive private IPv4-Adresse. Netzwerk prüfen oder lokal einrichten.')
    if args.address:
        row=next((x for x in rows if x[1]==args.address),None)
        if not row:
            raise ValueError('Adresse ist keiner aktiven privaten Schnittstelle zugeordnet.')
    else:
        for n,(nic,address,net) in enumerate(rows,1):
            print(f'{n}. {nic} · {address} · lokales Netz {net}')
        n=int(input('Nummer der Schnittstelle: ') if len(rows)>1 else '1')
        if not 1<=n<=len(rows):
            raise ValueError('Ungültige Schnittstelle.')
        row=rows[n-1]
    nic,address,net=row
    if not args.clients:
        print('Zugriff nur für die genannten Geräte oder Netze. Bei getrennten Netzen die IP des Arbeitsplatzes eintragen.')
    clients=args.clients or input(f'Private Client-IP oder CIDR, mehrere mit Komma [{net}]: ').strip() or net
    cfg=dict(mode=mode,address=address,port=p,interface=nic,
             clients=[str(private(x.strip())) for x in clients.split(',')])
    print(f'{mode}://{address}:{p}/ · erlaubte Quellen: '+', '.join(cfg['clients']))
    if mode=='http':
        print('ACHTUNG: Passwort, Sitzung und Spielinhalte werden im Klartext übertragen. Nur in einem vertrauenswürdigen LAN.')
        cfg['confirmed']=args.confirm_http or input('Zur Freigabe HTTP LAN eingeben: ')=='HTTP LAN'
        if not cfg['confirmed']:
            raise ValueError('HTTP nicht bestätigt.')
    elif not args.mode and input('HTTPS für diese Geräte freigeben? [ja/Nein] ').lower()!='ja':
        raise ValueError('Keine Freigabe.')
    validate(cfg)
    return cfg


def generate(folder,ip):
    def openssl(*cmd):
        subprocess.run(['openssl',*cmd],cwd=folder,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    with tempfile.TemporaryDirectory(dir=folder) as temp:
        ca=Path(temp)/'ca.key'
        openssl('req','-x509','-newkey','rsa:3072','-nodes','-days','730','-sha256',
                '-subj','/CN=RPfFree Local '+ip,'-addext','basicConstraints=critical,CA:TRUE,pathlen:0',
                '-addext','keyUsage=critical,keyCertSign,cRLSign','-keyout',ca,'-out','trust.crt')
        csr=Path(temp)/'req.pem'
        openssl('req','-new','-newkey','rsa:2048','-nodes','-keyout','server.key','-subj','/CN='+ip,'-out',csr)
        ext=Path(temp)/'ext'
        ext.write_text('basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=IP:'+ip+'\n')
        openssl('x509','-req','-in',csr,'-CA','trust.crt','-CAkey',ca,'-set_serial',str(int.from_bytes(os.urandom(16),'big') or 1),
                '-days','365','-sha256','-extfile',ext,'-out','server.pem')


def certificates(cfg,args,folder):
    if cfg['mode']!='https':
        return
    if not args.mode and not args.cert:
        print('1 Lokales Zertifikat erstellen · 2 Eigenes Zertifikat mit passender IP im SAN verwenden')
        choice=input('Zertifikat [1]: ').strip() or '1'
        if choice=='2':
            args.cert=input('Pfad zur vollständigen Zertifikatskette (PEM): ').strip()
            args.key=input('Pfad zum unverschlüsselten privaten Schlüssel (PEM): ').strip()
            args.trust=input('Öffentliches CA-Zertifikat (leer für Systemvertrauen): ').strip()
        elif choice!='1':
            raise ValueError('Ungültige Auswahl.')
    if args.cert or args.key or args.trust:
        if not args.cert or not args.key:
            raise ValueError('Zertifikat und Schlüssel erforderlich.')
        for name,src in [('server.pem',args.cert),('server.key',args.key),('trust.crt',args.trust)]:
            if src:
                if not Path(src).is_file() or (name!='server.key' and b'PRIVATE KEY' in Path(src).read_bytes()):
                    raise ValueError('PEM-Dateien prüfen. Private Schlüssel getrennt halten.')
                shutil.copyfile(src,folder/name)
    elif not args.renew and (ACTIVE/'server.pem').exists() and json.loads((ACTIVE/'access.json').read_text())['address']==cfg['address']:
        for name in ('server.pem','server.key','trust.crt'):
            if (ACTIVE/name).exists():
                shutil.copyfile(ACTIVE/name,folder/name)
    else:
        generate(folder,cfg['address'])
    verify=['openssl','verify','-purpose','sslserver','-verify_ip',cfg['address'],'-untrusted','server.pem']
    if (folder/'trust.crt').exists():
        verify+=['-CAfile','trust.crt']
    subprocess.run(verify+['server.pem'],cwd=folder,check=True,stdout=subprocess.DEVNULL)
    ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER).load_cert_chain(folder/'server.pem',folder/'server.key',password=lambda:b'')


def check(cfg):
    for attempt in range(24):
        try:
            host,port=cfg['address'],cfg['port']
            if cfg['mode']=='https':
                ca=ACTIVE/'trust.crt'
                ctx=ssl.create_default_context(cafile=str(ca) if ca.exists() else None)
                c=http.client.HTTPSConnection(host,port,timeout=2,context=ctx)
            else:
                c=http.client.HTTPConnection(host,port,timeout=2)
            c.request('GET','/health')
            r=c.getresponse()
            info=json.loads(r.read())
            if r.status!=200 or not info.get('ready') or info.get('version')!='@APP@':
                raise ValueError('Falscher Dienst.')
            c.request('GET','/')
            if b'RPfFree' not in c.getresponse().read(65536):
                raise ValueError('Startseite fehlt.')
            c.request('POST','/api/list',b'{}',{'Content-Type':'application/json','X-RP':'1'})
            if c.getresponse().status!=401:
                raise ValueError('Anmeldeschutz fehlt.')
            return
        except ssl.SSLError:
            raise
        except (OSError,http.client.HTTPException):
            time.sleep(.4)
    raise ValueError('Dienststart fehlgeschlagen. systemctl status rpffree prüfen.')


def activate(cfg,args):
    port=cfg['port']
    if not json.loads(Path('/var/lib/rpffree/config/settings.json').read_text()).get('_auth'):
        raise ValueError('Zuerst rpffree-setup ausführen.')
    if subprocess.run(['systemctl','is-active','--quiet',UNIT]).returncode==0:
        raise ValueError('Aktive Spiele beenden. Im Leerlauf systemctl stop rpffree und danach rpffree-network aufrufen.')
    with socket.socket() as sock:
        sock.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
        sock.bind((cfg['address'],port))
    env=BASE/'service.env'
    old=env.read_bytes()
    with tempfile.TemporaryDirectory(dir=BASE) as td:
        tmp=Path(td)
        stage=tmp/'next'
        stage.mkdir()
        certificates(cfg,args,stage)
        if cfg['mode']!='local':
            (stage/'access.json').write_text(json.dumps(cfg))
        gid=grp.getgrnam('rpffree').gr_gid
        for item in [stage,*stage.iterdir()]:
            os.chown(item,0,gid)
            item.chmod(0o750 if item==stage else 0o640)
        if ACTIVE.exists():
            ACTIVE.rename(tmp/'prev')
        try:
            stage.rename(ACTIVE)
            if cfg['mode']=='local':
                lines=old.decode().splitlines()
                desired='RP_PORT='+str(port)
                if [line for line in lines if line.startswith('RP_PORT=')]!=[desired]:
                    env.write_text('\n'.join([line for line in lines if not line.startswith('RP_PORT=')]+[desired])+'\n')
            subprocess.run(['systemctl','start',UNIT],check=True)
            check(cfg)
            subprocess.run(['systemctl','enable',UNIT],check=True)
        except BaseException:
            subprocess.run(['systemctl','stop',UNIT])
            if ACTIVE.exists():
                ACTIVE.rename(tmp/'failed')
            if (tmp/'prev').exists():
                (tmp/'prev').rename(ACTIVE)
            env.write_bytes(old)
            raise
    protocol='https' if cfg['mode']=='https' else 'http'
    if (ACTIVE/'trust.crt').exists():
        print('Nur das öffentliche Zertifikat /etc/rpffree/network/trust.crt sicher auf die Endgeräte übertragen.')
        print('Vor dem Vertrauen den Fingerabdruck abgleichen. Warnungen niemals übergehen.')
        subprocess.run(['openssl','x509','-in',ACTIVE/'trust.crt','-noout','-fingerprint','-sha256'],check=True)
    if protocol=='https':
        subprocess.run(['openssl','x509','-in',ACTIVE/'server.pem','-noout','-enddate'],check=True)
    print(f"RPfFree @APP@ bereit · Browseradresse: {protocol}://{cfg['address']}:{port}/")
    print('Anmelden und Modell einrichten oder überspringen. Auf den Geräten müssen Route und Firewall den Zugriff erlauben.')
    if cfg['mode']!='local':
        print('Bei DHCP-Adressänderung oder Zertifikatswechsel im Leerlauf rpffree-network erneut ausführen.')


if __name__=='__main__':
    os.umask(0o077)
    parser=argparse.ArgumentParser()
    parser.add_argument('--mode',choices=['local','https','http'])
    for name in ('address','clients','cert','key','trust'):
        parser.add_argument('--'+name)
    parser.add_argument('--port',type=int)
    parser.add_argument('--confirm-http',action='store_true')
    parser.add_argument('--renew',action='store_true')
    args=parser.parse_args()
    try:
        if os.getuid()!=0:
            sys.exit('Bitte als root ausführen.')
        activate(choose(args,addresses()),args)
    except (ValueError, EOFError, KeyError, OSError, subprocess.SubprocessError) as e:
        sys.exit(f'Keine neue Freigabe. Netzwerk, Port und Zertifikate prüfen. Erneut mit rpffree-network starten. {e}')
