"""Optional, bounded local WAV synthesis. No model job, files, redirects or proxies."""
import http.client
import ipaddress
import json
import re
import threading
import ssl
import targets
from pathlib import Path
from urllib.parse import urlsplit

_busy = threading.BoundedSemaphore(2)
_LIMIT = 12 * 1024 * 1024
_NETWORKS = tuple(map(ipaddress.ip_network, (
    '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '127.0.0.0/8', '::1/128', 'fc00::/7')))


def target(url):
    try:
        u = urlsplit(url)
        address = ipaddress.ip_address(u.hostname)
        if (u.scheme in ('http', 'https') and u.username is None and not u.query and not u.fragment
                and (u.port is None or u.port > 0) and '%' not in u.hostname
                and any(address in net for net in _NETWORKS)
                and re.fullmatch(r'[/a-zA-Z0-9._~-]*', u.path) and '..' not in u.path
                and not u.path.startswith('//') and url.isascii() and len(url) <= 512
                and not any(c.isspace() for c in url)):
            return u
    except (ValueError, AttributeError, TypeError):
        pass
    raise ValueError('voiceURLBad')


def profile(raw):
    if not isinstance(raw, dict):
        raise ValueError('voiceInvalid')
    out = {}
    for key in ('enabled', 'auto', 'dialogue', 'allowTemp', 'match'):
        value = raw.get(key, False)
        if type(value) is not bool:
            raise ValueError('voiceInvalid')
        out[key] = value
    for key, lo, hi in [('rate', .5, 2), ('volume', 0, 1)]:
        value = raw.get(key, 1)
        if type(value) not in (int, float) or not lo <= value <= hi:
            raise ValueError('voiceInvalid')
        out[key] = value
    for key in ('url', 'model', 'cast', 'narrator'):
        value = raw.get(key, '')
        if not isinstance(value, str) or len(value) > 512:
            raise ValueError('voiceInvalid')
        out[key] = value.strip()
    out['backend'] = raw.get('backend', 'device')
    if out['backend'] not in ('device', 'piper', 'wav', 'audio'):
        raise ValueError('voiceInvalid')
    if out['url'] or out['backend'] != 'device':
        target(out['url'])
    voices = raw.get('voices', {})
    if not isinstance(voices, dict) or len(voices) > 4096 or not all(
            isinstance(k, str) and len(k) <= 128 and isinstance(v, str) and len(v) <= 512
            for k, v in voices.items()):
        raise ValueError('voiceInvalid')
    out['voices'] = voices
    for k, default, limit in [('id','initial',80), ('name','Standard',100), ('language','',16),
                               ('catalog','',8192), ('discovery','',256)]:
        value = raw.get(k, default)
        if not isinstance(value, str) or len(value) > limit:
            raise ValueError('voiceInvalid')
        out[k] = value.strip()
    if not re.fullmatch(r'[A-Za-z0-9_-]+', out['id']) or not out['name']:
        raise ValueError('voiceInvalid')
    if out['discovery'] and not re.fullmatch(r'/(?!/)[a-zA-Z0-9._/-]+', out['discovery']):
        raise ValueError('voiceURLBad')
    effects = raw.get('effects', [])
    if not isinstance(effects, list) or not all(k in ('laugh','sigh','breath') for k in effects):
        raise ValueError('voiceInvalid')
    out['effects'] = list(dict.fromkeys(effects))
    return out


def settings(raw, extra=None):
    base = profile(raw)
    rows = raw.get('servers', [base] + ([extra] if extra else []))
    if not isinstance(rows, list) or not 1 <= len(rows) <= 32:
        raise ValueError('voiceInvalid')
    servers = [profile(row) for row in rows]
    if len({p['id'] for p in servers}) != len(rows) or len({p['name'].casefold() for p in servers}) != len(rows):
        raise ValueError('voiceDuplicate')
    mode = raw.get('mode', 'dialogue' if base['dialogue'] else 'full')
    if mode not in ('dialogue', 'full', 'scene'):
        raise ValueError('voiceInvalid')
    active = resolve({'servers':servers}, raw.get('active', base['id']))
    return dict(active, servers=servers, active=active['id'], mode=mode, dialogue=mode=='dialogue',
                **{k:base[k] for k in ('enabled','auto','volume','rate')})


def resolve(cfg, key):
    for row in cfg['servers']:
        if row['id'] == key:
            return row
    raise ValueError('voiceMissing')


def connect(u):
    if u.scheme == 'http':
        return http.client.HTTPConnection(u.hostname, u.port, timeout=25)
    context = ssl.create_default_context()
    cert = Path('/etc/rpffree/speech-trust.pem')
    if cert.is_file():
        context.load_verify_locations(cafile=str(cert))
    return http.client.HTTPSConnection(u.hostname, u.port, timeout=25, context=context)


def discover(cfg):
    if not cfg['discovery'] or cfg['backend']=='device':
        raise ValueError('voiceInvalid')
    u = target(cfg['url'])
    conn = connect(u)
    try:
        conn.request('GET', cfg['discovery'], headers={'Cache-Control':'no-store',**targets.headers(cfg['url'])})
        with conn.getresponse() as r:
            data = r.read(65537)
            if r.status != 200 or len(data)>65536:
                raise ValueError()
            obj = json.loads(data)
            if isinstance(obj, list):
                obj = {'voices':obj}
            values = obj.get('voices',obj.get('data',[]))
            if not isinstance(values,list):
                raise ValueError()
            names = [x.get('id',x.get('name')) if isinstance(x,dict) else x for x in values[:128]]
            return dict(voices=[x for x in names if isinstance(x,str) and re.fullmatch(r'[\w .-]{1,128}',x)],
                        effects=[k for k in ('laugh','breath','sigh') if k in obj.get('effects',[])],
                        **{k:obj[k][:128] for k in ('language','model') if isinstance(obj.get(k),str)})
    except (ValueError,TypeError,AttributeError,RecursionError,OSError,http.client.HTTPException):
        raise ValueError('voiceError') from None
    finally:
        conn.close()


def synthesize(cfg, data):
    if (cfg['backend'] == 'device' or type(data.get('temporary')) is not bool
            or (data['temporary'] and not cfg['allowTemp'])):
        raise ValueError('voiceDenied')
    text, voice = data.get('text'), data.get('voice', '')
    if (not isinstance(text, str) or not 1 <= len(text.strip()) <= 2000 or len(text) > 2000
            or not isinstance(voice, str) or (voice and not re.fullmatch(r'[\w .-]{1,128}', voice))
            or '..' in voice):
        raise ValueError('voiceInvalid')
    u = target(cfg['url'])
    if cfg['backend'] == 'piper':
        body = {'text': text}
    else:
        body = {'input': text, 'response_format': 'wav'}
        if cfg['model']:
            body['model'] = cfg['model']
    if cfg['backend']=='audio' and cfg['language']:
        body['language'] = cfg['language']
    if voice:
        body['voice'] = voice
    if not _busy.acquire(False):
        raise ValueError('voiceBusy')
    try:
        conn = connect(u)
        try:
            conn.request('POST', u.path or '/', json.dumps(body).encode(),
                         {'Content-Type': 'application/json', 'Cache-Control': 'no-store', **targets.headers(cfg['url'])})
            with conn.getresponse() as response:
                if response.status == 429:
                    raise BlockingIOError()
                if response.status != 200:
                    raise ValueError()
                audio = response.read(_LIMIT + 1)
                if len(audio) > _LIMIT or len(audio) <= 44 or audio[:4] != b'RIFF' or audio[8:12] != b'WAVE':
                    raise ValueError()
                return audio
        finally:
            conn.close()
    except BlockingIOError:
        raise ValueError('voiceBusy') from None
    except (ValueError, OSError, http.client.HTTPException):
        raise ValueError('voiceError') from None
    finally:
        _busy.release()
