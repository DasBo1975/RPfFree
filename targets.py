"""Server-side endpoint policy and operator-managed, exact-target bearer tokens."""
import ipaddress
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

FILE=Path('/etc/rpffree/targets.json')


def validate(base):
    if not base:
        return
    try:
        url=urlsplit(base)
        if (url.scheme not in ('http','https') or not url.hostname or url.username is not None
                or url.port==0 or url.query or url.fragment or not base.isascii()
                or not re.fullmatch(r'[a-zA-Z0-9.:\[\]-]+',url.netloc)
                or not re.fullmatch(r'[/a-zA-Z0-9._~-]*',url.path) or '..' in url.path):
            raise ValueError()
        try:
            ip=ipaddress.ip_address(url.hostname)
        except ValueError:
            ip=None
        if ip and (ip.is_link_local or ip.is_unspecified or ip.is_multicast or ip.is_reserved and not ip.is_loopback):
            raise ValueError()
    except (ValueError,TypeError):
        raise ValueError('badAddress') from None


def headers(base):
    validate(base)
    if not FILE.exists():
        return {}
    policy=json.loads(FILE.read_text())
    key=base.rstrip('/')
    if policy.get('restrict') and key not in policy['allowed']:
        raise ValueError('targetDenied')
    value=policy.get('tokens',{}).get(key)
    if not value:
        return {}
    if not key.startswith('https://') or not re.fullmatch(r'[!-~]{1,4096}',value):
        raise ValueError('targetDenied')
    return {'Authorization':'Bearer '+value}
