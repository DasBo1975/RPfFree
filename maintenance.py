"""Unprivileged end of the maintenance protocol. No programs or paths from clients."""
import json
import os
from pathlib import Path
import re
import socket
import threading
from contextlib import contextmanager

SOCKET=Path('/run/rpffree-maint.sock')
BLOCK=Path('/run/rpffree-maint.active')
STATUS=Path('/var/lib/rpffree/updates.json')
gate=threading.RLock()
requests=0
tabs={}
debian=bool(os.getenv('RP_PACKAGED'))


@contextmanager
def track():
    global requests
    with gate:
        allowed=not (debian and BLOCK.exists())
        if allowed:
            requests+=1
    try:
        yield allowed
    finally:
        if allowed:
            with gate:
                requests-=1


def tab_id(headers):
    key=headers.get('X-RP-Tab','')
    return key if re.fullmatch('[a-z0-9-]{16,50}',key) else ''


def register(key,sid,action,playing=False):
    if not key:
        return
    with gate:
        if action=='close':
            if tabs.get(key,(None,))[0]==sid:
                tabs.pop(key,None)
        else:
            tabs[key]=(sid,bool(playing))


def command(data,key,sid,working):
    action=data.get('action')
    if action=='status':
        return json.loads(STATUS.read_text()) if STATUS.is_file() else {}
    if action not in ('backup','check','enable','disable'):
        raise ValueError('maintenanceDenied')
    with gate:
        if action=='backup':
            if working or requests!=1 or not key or tabs!={key:(sid,False)}:
                raise ValueError('maintenanceBusy')
        with socket.socket(socket.AF_UNIX,socket.SOCK_STREAM) as conn:
            conn.settimeout(4)
            conn.connect(str(SOCKET))
            conn.sendall(action.encode('ascii')+b'\n')
            if conn.recv(1)!=b'1':
                raise ValueError('maintenanceBusy')
    return {'accepted':True}
