import io
import os
import unittest
from unittest.mock import patch
import ssl
import socket
import http.client
from urllib.error import URLError, HTTPError

import networking
import profiles
import engine


class SetupTests(unittest.TestCase):
    def setUp(self):
        self.p = dict(profiles.settings({})['profiles'][0], text='https://model.example')
        self.net = dict(address='192.168.10.3', clients=['192.168.10.9/32'], port=8430, mode='https')

    def test_explicit_private_scope(self):
        self.assertEqual(len(networking.validate(self.net)), 1)
        for override in [dict(address='0.0.0.0'), dict(address='203.0.113.1'),
                         dict(clients=[]),dict(clients=['0.0.0.0/0']),dict(clients=['169.254.1.1']),
                         dict(mode='http'),dict(port=65536),dict(mode='none')]:
            with self.assertRaises(ValueError):
                networking.validate({**self.net, **override})
        self.assertTrue(networking.validate(dict(self.net, mode='http', confirmed=True)))

    def test_host_and_origin(self):
        h=http.client.HTTPMessage()
        h['Host']='192.168.10.3:8430'
        self.assertTrue(networking.check_headers(h,self.net))
        h['Origin']='http://192.168.10.3:8430'
        self.assertFalse(networking.check_headers(h,self.net))
        h.replace_header('Origin','https://192.168.10.3:8430')
        self.assertTrue(networking.check_headers(h,self.net))
        h['Host']='other.example'
        self.assertFalse(networking.check_headers(h,self.net))

    def test_no_unprotected_lan(self):
        with patch.dict(os.environ,RP_NETWORK='test'),patch('pathlib.Path.exists',return_value=True):
            with self.assertRaises(RuntimeError):
                networking.serve(None,None,lambda *a:{})

    def test_catalogue_never_proves_load(self):
        for adapter in ('llama','openai'):
            with patch.object(engine,'request',return_value=io.BytesIO(b'{"data":[{"id":"offered"}]}')):
                r=profiles.probe(dict(self.p,adapter=adapter))
                self.assertEqual(r['source'],'/v1/models')
                self.assertEqual(r['models'],['offered'])
        with patch.object(engine,'request',side_effect=[HTTPError('',404,'',{},None),io.BytesIO(b'{"data":[{"id":"listed"}]}')]):
            self.assertEqual(profiles.probe(self.p)['source'],'/v1/models')

    def test_network_messages(self):
        for err,code in [(ssl.SSLError(),'probeTLS'),(socket.gaierror(),'probeDNS'),
                         (ConnectionRefusedError(),'probeRefused'),(TimeoutError(),'probeFailedTimeout'),
                         (HTTPError('',403,'',{},None),'probeAuth')]:
            with patch.object(engine,'request',side_effect=err if isinstance(err,HTTPError) else URLError(err)) as req:
                with self.assertRaisesRegex(ValueError,code):
                    profiles.probe(self.p)
                self.assertEqual(req.call_count,1)

    def test_image_metadata_only(self):
        with patch.object(engine,'request',return_value=io.BytesIO(b'[{"title":"demo"}]')) as req:
            self.assertEqual(profiles.image_probe(dict(image='https://images.example',imageAdapter='sd')),{'count':1})
            req.assert_called_once_with('https://images.example','/sdapi/v1/sd-models',None,4)
        with patch.object(engine,'request') as req:
            with self.assertRaisesRegex(ValueError,'imageManual'):
                profiles.image_probe(dict(imageAdapter='png'))
            req.assert_not_called()
