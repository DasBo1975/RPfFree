"""Transport policy of the Debian update worker. No network or root needed."""
import importlib.util
from email.message import Message
from io import BytesIO
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

if sys.platform != 'linux':
    raise unittest.SkipTest('Debian worker')

spec = importlib.util.spec_from_file_location('worker', Path(__file__).resolve().parents[1]
                                            / 'packaging/debian/admin.py')
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)
GH = 'https://github.com'
LATEST = GH + '/sample/project/releases/latest/download'
PIN = GH + '/sample/project/releases/download/v1.2.3'
NAME = 'release.json'
CDN = 'https://release-assets.githubusercontent.com'
ASSET = CDN + '/github-production-release-asset/42/01234567-abcd-abcd-abcd-0123456789ab?x=a%2Bb&y=two'


class Reply(BytesIO):
    def __init__(self, status, *targets, data=b'file', left=0):
        super().__init__(data)
        self.status, self.length = status, left
        self.headers = Message()
        for value in targets:
            self.headers['Location'] = value


class Policy(unittest.TestCase):
    def run_fetch(self, base, *replies, size=4, name=NAME):
        requests = []
        with patch.object(worker.http.client, 'HTTPSConnection') as constructor:
            client = constructor.return_value
            client.getresponse.side_effect = replies
            client.request.side_effect = lambda method, path: requests.append(
                (constructor.call_args.args[0], method, path))
            with tempfile.TemporaryDirectory() as dest:
                root = Path(dest)
                try:
                    worker.fetch(base, root, name, size)
                except ValueError:
                    self.assertFalse(list(root.iterdir()))
                    raise
                self.assertEqual((root / name).read_bytes(), b'file')
            self.assertEqual(len(replies), client.close.call_count)
        return requests

    def test_latest_preserves_exact_file_and_query(self):
        for name in (NAME, NAME+'.sig', 'rpffree_1.2.3-1~test_all.deb', 'rpffree_1.2.3-1~test_all.deb.sig'):
            for tag in (PIN, PIN[len(GH):]):
                req = self.run_fetch(LATEST, Reply(302, tag+'/'+name), Reply(302, ASSET),
                                     Reply(200), name=name)
                self.assertEqual(req, [('github.com','GET',LATEST[len(GH):]+'/'+name),
                                       ('github.com','GET',PIN[len(GH):]+'/'+name),
                                       ('release-assets.githubusercontent.com','GET',ASSET[len(CDN):])])

    def test_pinned_or_direct(self):
        for code in (301,302,303,307,308):
            self.run_fetch(PIN, Reply(code, ASSET), Reply(200))
        self.run_fetch('https://mirror.example:8443/files', Reply(200))

    def test_reject_unauthorised_sources(self):
        for base in ('https://mirror.example/files', GH+'.example/sample/project/releases/download/v1',
                     PIN.replace('.com/', '.com:444/'), PIN+'/more', LATEST):
            with self.subTest(base=base), self.assertRaises(ValueError):
                self.run_fetch(base, Reply(302, ASSET))

    def test_repository_filename_and_tag(self):
        good = PIN+'/'+NAME
        for bad in (good.replace('/sample/','/other/'),good.replace('/project/','/else/'),
                    good+'.sig',good+'?token=x',good+'#x',good.replace('/v1','/../v1'),
                    good.replace('/v1','/%2e%2e/v1'),good.replace('https:','http:'),
                    good.replace('https:',''),good.replace('.com/','.com@else.example/'),
                    LATEST+'/'+NAME):
            with self.subTest(target=bad), self.assertRaises(ValueError):
                self.run_fetch(LATEST, Reply(302,bad))
        with self.assertRaises(ValueError):
            self.run_fetch(PIN, Reply(302,good.replace('v1','v2')))

    def test_exact_delivery_host_and_terminal_response(self):
        for target in (ASSET.replace('https:','http:'), ASSET.replace('.com/','.com.example/'),
                       ASSET.replace('.com/','.com:444/'), ASSET.replace('https://','https://user@'),
                       ASSET.replace('/42/','/../'), ASSET+'#x', ASSET+'\r\n', CDN+'/file',
                       ASSET.replace('release-assets.','objects.'), 'https://127.0.0.1/file'):
            with self.subTest(target=target), self.assertRaises(ValueError):
                self.run_fetch(PIN, Reply(302,target))
        with self.assertRaises(ValueError):
            self.run_fetch(PIN, Reply(302,ASSET), Reply(302,ASSET))

    def test_size_status_and_ambiguous_location(self):
        for reply in (Reply(302),Reply(302,ASSET,ASSET),Reply(206),Reply(204),Reply(404),
                      Reply(200,data=b''),Reply(200,data=b'large'),Reply(200,left=1)):
            with self.assertRaises(ValueError):
                self.run_fetch(PIN, reply)


class Discovery(unittest.TestCase):
    def item(self,version='1.2.3~beta1-1',**extra):
        _,kind,tag,name=worker.PUBLIC['release'](version)
        return dict({'tag_name':tag,'prerelease':kind=='test','draft':False,
                     'immutable':True,'body':'<b>untrusted</b>',
                     'assets':[dict(state='uploaded',name=name)]},**extra)

    def releases(self,items,channel='test',status=200):
        with patch.object(worker.http.client,'HTTPSConnection') as conn:
            conn.return_value.getresponse.return_value=Reply(status,data=worker.json.dumps(items).encode())
            info=worker.release_info('example/Project',channel)
            conn.assert_called_once_with('api.github.com',timeout=12)
            self.assertEqual(conn.return_value.request.call_args.args,
                             ('GET','/repos/example/Project/releases?per_page=30'))
            return info

    def test_select_latest_per_channel(self):
        rows=[self.item('1.2.3~beta10-1'),self.item('1.2.3~beta2-1'),self.item('2.0.0-1',draft=True),
              self.item('1.2.2-1',immutable=False)]
        self.assertEqual(self.releases(rows),dict(available='1.2.3~beta10-1',release='v1.2.3-beta10',
                                                   immutable=True,changes='<b>untrusted</b>'))
        self.assertEqual(self.releases(rows,'stable')['available'],'1.2.2-1')
        self.assertFalse(self.releases(rows,'stable')['immutable'])
        self.assertEqual(self.releases([self.item()])['release'],'v1.2.3-beta1')
        rows.append(self.item('1.2.3-1'))
        self.assertEqual(self.releases(rows)['release'],'v1.2.3')
        self.assertEqual(self.releases(rows+[self.item('1.2.4~beta1-1')],'stable')['release'],'v1.2.3')

    def test_debian_order_and_tags(self):
        seq=['0.9.23-1','0.9.24~beta1-1','0.9.24~beta1-2','0.9.24~beta2-1',
             '0.9.24~beta10-1','0.9.24~rc1-1','0.9.24-1','0.9.24-2','0.9.25~beta1-1','0.9.25-1']
        self.assertTrue(worker.newer('0.9.24-beta1','0.9.24-1'))
        tags=[]
        for i,v in enumerate(seq):
            if i:
                self.assertTrue(worker.newer(v,seq[i-1]))
                self.assertFalse(worker.newer(seq[i-1],v))
            app,channel,tag,name=worker.PUBLIC['release'](v)
            self.assertEqual(worker.PUBLIC['from_asset'](name),v)
            tags.append(tag)
        self.assertEqual(len(tags),len(set(tags)))
        self.assertEqual(tags[1:3],['v0.9.24-beta1','v0.9.24-beta1-deb2'])
        self.assertEqual(tags[6:8],['v0.9.24','v0.9.24-deb2'])

    def test_channel_tag_and_filename_agree(self):
        for row in (self.item(prerelease=False),self.item('1.2.3-1',prerelease=True),
                    self.item(tag_name='v1.2.3'),self.item(tag_name='v1.2.3-beta2'),
                    self.item(assets=self.item()['assets']*2)):
            with self.assertRaises(ValueError): self.releases([row])
        for bad in ('1.2.3-beta1','1.2.3~beta1-0','1.2.3~beta01-1','1.2.3-1~rp53.5','1.2.3~beta-1'):
            with self.assertRaises(ValueError): worker.PUBLIC['release'](bad)

    def test_invalid_is_not_current(self):
        for rows in ([],[self.item(tag_name='https://invalid.example')],[self.item(assets=[])],
                     [self.item(tag_name='v8.8.8')],[self.item(draft=True)]):
            with self.assertRaises(ValueError): self.releases(rows)
        with self.assertRaises(ValueError): self.releases([],status=403)
        with self.assertRaises(ValueError): worker.release_info('evil.invalid/x/y','test')

    def test_signed_cannot_fall_back(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            with patch.object(worker,'MANUAL',root/'manual.json'),patch.object(worker,'KEY',root/'signers'):
                worker.KEY.touch()
                deb=root/'package.deb'
                deb.write_bytes(b'old signed fixture')
                with patch.object(worker,'signature',side_effect=ValueError) as sig:
                    with self.assertRaises(ValueError):
                        worker.package(root,'1.2.3-1',worker.digest(deb))
                    sig.assert_called_once_with(deb,root/'package.sig','rpffree-deb')
                worker.MANUAL.write_text('{}')
                with self.assertRaises(ValueError): worker.repository()
