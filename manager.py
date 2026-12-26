"""Optional operator-only link. Profile data never selects the administrative target."""
from pathlib import Path
import http.client
import json
import os
import ssl
from urllib.parse import urlsplit

ROOT=Path(os.environ.get('RP_MANAGER','/etc/rpffree/manager'))

def access(headers,peer):
    path=ROOT/'link.json'
    if not path.is_file() or peer!='127.0.0.1' or headers.get('X-Forwarded-Proto')!='https':
        return None
    data=json.loads(path.read_text())
    if headers.get('X-Real-IP') not in data['operators'] or headers.get('Origin') not in data['origins']:
        return None
    return data

def dispatch(link,body):
    if not link:raise ValueError('adminDenied')
    action=body.get('action')
    if action not in ('status','save','remove','apply','undo'):raise ValueError('invalidPlan')
    if action in ('apply','undo') and body.get('confirm') is not True:raise ValueError('refreshPlan')
    target=urlsplit(link['url'])
    if target.scheme!='https' or target.username is not None:raise ValueError('managerError')
    context=ssl.create_default_context()
    context.load_cert_chain(ROOT/'client.pem',ROOT/'client.key')
    conn=http.client.HTTPSConnection(target.hostname,target.port,context=context,timeout=10)
    try:
        conn.request('POST','/control',json.dumps(body),{'Content-Type':'application/json'})
        r=conn.getresponse()
        if r.status!=200:raise ValueError('managerError')
        result=json.loads(r.read(131072))
        if action=='status':result.update(target=link['target'])
        return result
    finally:
        conn.close()
