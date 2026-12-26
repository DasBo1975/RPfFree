import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import maintenance as m
import targets
import server


class Guard(unittest.TestCase):
    def setUp(self):
        m.tabs.clear()
        self.addCleanup(m.tabs.clear)
        self.key='synthetic-tab-001'
        m.register(self.key,'sid','open')

    def test_gate(self):
        with m.track() as first:
            self.assertTrue(first)
            with m.track():
                with self.assertRaisesRegex(ValueError,'Busy'):
                    m.command({'action':'backup'},self.key,'sid',False)
            for reason in ('generation','other','parked'):
                if reason=='other':m.register('other','sid','open')
                if reason=='parked':m.register(self.key,'sid','open',True)
                with self.assertRaisesRegex(ValueError,'Busy'):
                    m.command({'action':'backup'},self.key,'sid',reason=='generation')
                m.register('other','sid','close')
        self.assertEqual(m.requests,0)

    def test_no_web_paths(self):
        for action in ('restore','remove','run','check extra','install'):
            with self.assertRaisesRegex(ValueError,'Denied'):
                m.command({'action':action,'digest':'../input','confirm':True},self.key,'sid',False)

    def test_install_denied_even_with_valid_legacy_confirmation(self):
        with self.assertRaisesRegex(ValueError,'Denied'):
            m.command(dict(action='install',digest='a'*64,confirm=True),self.key,'sid',False)

    def test_marker_blocks_new_jobs(self):
        with patch.object(m,'debian',True),patch.object(m,'BLOCK',Path(__file__)),m.track() as ok:
            self.assertFalse(ok)

    def test_no_secret_in_url(self):
        for base in ('http://a:p@host','https://host?key=value','http://169.254.169.254',
                     'http://host:0','https://host/../test','http://[::]'):
            with self.assertRaises(ValueError):targets.validate(base)

    def test_bearer_only_to_exact_target(self):
        with tempfile.TemporaryDirectory() as tmp,patch.object(targets,'FILE',Path(tmp)/'policy'):
            targets.FILE.write_text(json.dumps({'tokens':{'https://example.test/a':'sample'}}))
            self.assertIn('Authorization',targets.headers('https://example.test/a'))
            self.assertFalse(targets.headers('https://example.test/ab'))
            self.assertFalse(targets.headers('http://example.test/a'))
            targets.FILE.write_text('{"restrict":true,"allowed":[]}')
            with self.assertRaises(ValueError):targets.headers('https://example.test/a')

    def test_no_temporary_save(self):
        with tempfile.TemporaryDirectory() as tmp,patch.object(server,'ROOT',Path(tmp)):
            for field in ('temp','temporary'):
                item={'id':'test-0001','name':'Test',field:True}
                with self.assertRaises(ValueError):
                    server.update(dict(kind='stories',id=item['id'],item=item))
                with self.assertRaises(ValueError):
                    server.start_draft(dict(copies=[],item=item))
            self.assertFalse(list(Path(tmp).iterdir()))
