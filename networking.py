"""Direct private IPv4 listener. Loopback remains the unconfigured default."""
import ipaddress
import json
from http.server import ThreadingHTTPServer
import os
from pathlib import Path
import ssl
import threading

LAN = tuple(map(ipaddress.ip_network, ('10.0.0.0/8','172.16.0.0/12','192.168.0.0/16')))


def private(value):
    block = ipaddress.IPv4Network(value, strict=True)
    if not any(block.subnet_of(r) for r in LAN):
        raise ValueError('Only private IPv4 networks are supported')
    return block


def validate(config):
    ip = ipaddress.IPv4Address(config['address'])
    private(str(ip))
    port = config['port']
    if type(port) is not int or not 1024 <= port <= 65535:
        raise ValueError('Invalid port')
    if config['mode'] not in ('http','https') or not config['clients']:
        raise ValueError('Invalid LAN configuration')
    if config['mode']=='http' and config.get('confirmed') is not True:
        raise ValueError('HTTP not confirmed')
    return [private(net) for net in config['clients']]


def check_headers(headers, cfg):
    authority = cfg['address'] + ':' + str(cfg['port'])
    host = headers.get_all('Host', [])
    if host != [authority]:
        return False
    origins = headers.get_all('Origin', [])
    if origins and origins != [cfg['mode']+'://'+authority]:
        return False
    return headers.get('Sec-Fetch-Site') not in ('cross-site','same-site')


class PrivateServer(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 32

    def __init__(self, cfg, directory, handler):
        self.network = cfg
        self.allowed = validate(cfg)
        self.capacity = threading.BoundedSemaphore(32)
        self.tls = None
        if cfg['mode']=='https':
            self.tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            self.tls.minimum_version = ssl.TLSVersion.TLSv1_2
            self.tls.load_cert_chain(directory/'server.pem',directory/'server.key')
        super().__init__((cfg['address'],cfg['port']),handler)

    def verify_request(self, request, address):
        ip = ipaddress.IPv4Address(address[0])
        return (str(ip)==self.network['address'] or any(ip in net for net in self.allowed)) and self.capacity.acquire(False)

    def process_request_thread(self, request, address):
        try:
            request.settimeout(12)
            if self.tls:
                request = self.tls.wrap_socket(request, server_side=True)
            request.settimeout(60)
            super().process_request_thread(request, address)
        except (OSError, ssl.SSLError):
            request.close()
        finally:
            self.capacity.release()


def serve(handler, settings, read):
    directory = Path(os.environ.get('RP_NETWORK','/etc/rpffree/network'))
    path = directory/'access.json'
    if 'RP_NETWORK' in os.environ and path.exists():
        if not read(settings,{}).get('_auth'):
            raise RuntimeError('LAN requires a protected workspace')
        server = PrivateServer(json.loads(path.read_text()),directory,handler)
    else:
        server = ThreadingHTTPServer(('127.0.0.1',int(os.getenv('RP_PORT','8200'))),handler)
    with server:
        server.serve_forever()
