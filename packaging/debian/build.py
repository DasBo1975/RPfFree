"""Build a Debian candidate from a pinned, reviewed source tree. No Git/network required."""
import argparse
import hashlib
import os
from pathlib import Path
import re
import runpy
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[1]
EPOCH = "1798300800"
release = runpy.run_path(str(HERE / 'release_version.py'))['release']
PUBLIC_README_HASH = "f7027ddf1e9ea019d137c1fd4efea28a0dc45bfae922bf0f8da32961f4e20d59"
LICENSE_HASH = "0d96a4ff68ad6d4b6f1f30f713b18d5184912ba8dd389f86aa7710db079abcb0"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write(path, data, mode=0o644):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data if isinstance(data, bytes) else data.encode())
    path.chmod(mode)


def build(tree,repo):
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}', repo) or '..' in repo:
        raise ValueError('Expected GitHub owner/repository')
    control = (HERE / 'control').read_text()
    version = re.search(r'^Version: (\S+)$', control, re.M)[1]
    app = release(version)[0]
    if sha(PROJECT / 'LICENSE') != LICENSE_HASH:
        raise ValueError('Unexpected AGPL text')
    names = set()
    for line in (HERE / 'runtime.sha256').read_text().splitlines():
        digest, name = line.split('  ')
        if not re.fullmatch(r'(?:[a-z]+\.py|web/[a-z.-]+\.(?:html|css|js|json|svg))', name):
            raise ValueError(name)
        src = PROJECT / name
        if name in names or src.resolve() != src or sha(src) != digest:
            raise ValueError('Unreviewed source: ' + name)
        names.add(name)
        write(tree / 'usr/lib/rpffree' / name, src.read_bytes())
    if len(names) != 41 or f"version='{app}'" not in (PROJECT / 'server.py').read_text():
        raise ValueError('Unexpected release manifest')
    for item in ('preinst', 'postinst', 'prerm', 'postrm'):
        write(tree / 'DEBIAN' / item, (HERE / item).read_text(), 0o755)
    write(tree / 'DEBIAN/control', control.rstrip() + f'\nRPfFree-Repository: {repo}\n')
    write(tree / 'DEBIAN/conffiles', '/etc/rpffree/service.env\n')
    write(tree / 'etc/rpffree/service.env', (HERE / 'service.env').read_text())
    write(tree / 'usr/lib/systemd/system/rpffree.service', (HERE / 'rpffree.service').read_text())
    for unit in ('rpffree-maint.socket','rpffree-maint@.service','rpffree-check.service','rpffree-check.timer'):
        write(tree / 'usr/lib/systemd/system' / unit, (HERE / unit).read_text())
    for script in ('admin.py','verify_start.py','release_version.py'):
        write(tree / 'usr/lib/rpffree' / script, (HERE / script).read_text())
    write(tree / 'usr/sbin/rpffree-admin',(HERE/'admin').read_text(),0o755)
    write(tree / 'usr/lib/rpffree/first_login.py', (HERE / 'first_login.py').read_text())
    write(tree / 'usr/lib/rpffree/network_setup.py', (HERE / 'network_setup.py').read_text().replace('@APP@', app))
    write(tree / 'usr/sbin/rpffree-network', (HERE / 'network').read_text(), 0o755)
    write(tree / 'usr/sbin/rpffree-setup', (HERE / 'setup').read_text().replace('@APP@', app), 0o755)
    docs = tree / 'usr/share/doc/rpffree'
    # Keep local document links usable. Never copy a development README or a directory wholesale.
    readme = (PROJECT / 'README.md').read_bytes()
    if hashlib.sha256(readme).hexdigest() != PUBLIC_README_HASH:
        raise ValueError('Build from the reviewed distribution tree with its public README')
    write(docs / 'README.md', readme)
    for name in ('LICENSE', 'LEGAL.md', 'DISCLAIMER.md', 'THIRD_PARTY_NOTICES.md',
                 'PRIVACY.md', 'README.en.md', 'SECURITY.md', 'CONTRIBUTING.md', 'packaging/debian/README.md',
                 'packaging/debian/maintenance.md', 'packaging/debian/proxy.md',
                 'docs/start.de.md', 'docs/start.en.md', 'docs/trust.md', 'docs/library.de.md',
                 'docs/library.en.md', 'docs/operations.de.md', 'docs/operations.en.md',
                 'docs/network.de.svg', 'docs/network.en.svg',
                 'docs/screenshots/play.png', 'docs/screenshots/encounter.png',
                 'docs/screenshots/library.png', 'docs/screenshots/editor.png',
                 'docs/screenshots/settings.png', 'docs/screenshots/status.png'):
        write(docs / name, (PROJECT / name).read_bytes())
    write(docs / 'copyright',
          'RPfFree – RolePlay for Free\nCopyright © 2026 DasBo1975 · Original contributions\nLicense: AGPL-3.0-only\n\n'
          + (PROJECT / 'LICENSE').read_text())
    for directory in [tree, *tree.rglob('*')]:
        if directory.is_dir():
            directory.chmod(0o755)
    return version


def main():
    parser=argparse.ArgumentParser(description='Build a manual Debian release. No signing key required.')
    parser.add_argument('output',type=Path)
    parser.add_argument('--repository',required=True,help='Approved GitHub owner/repository')
    parser.add_argument('--channel',choices=('test','stable'),default='test')
    args=parser.parse_args()
    out=args.output.resolve()
    if out.is_relative_to(PROJECT):
        sys.exit('Keep artifacts outside the source tree.')
    out.mkdir(mode=0o700)
    with tempfile.TemporaryDirectory() as work:
        root = Path(work)
        ver = build(root,args.repository)
        _,channel,tag,filename = release(ver)
        if channel != args.channel:
            sys.exit('Version and channel do not match')
        pkg = out / filename
        subprocess.run(['dpkg-deb', '--root-owner-group', '-Zxz', '-z6', '--threads-max=1',
                        '--build', root, pkg], check=True,
                       env={**os.environ, 'SOURCE_DATE_EPOCH': EPOCH})
    url='https://github.com/'+args.repository+'/releases/download/'+tag
    script = (HERE / 'install.in').read_text()
    for token,value in {'PRECHECK':(HERE/'preinst').read_text(),'REPO':args.repository,
                        'CHANNEL':args.channel,'URL':url,'FILE':pkg.name,
                        'HASH':sha(pkg),'VERSION':ver}.items():
        script=script.replace('@'+token+'@',value)
    write(out / 'install.sh',script,0o755)
    subprocess.run(['sh','-n',out / 'install.sh'],check=True)
    write(out / 'CHANGES.txt',(HERE/'changes.txt').read_text())
    # The command (including its pin) must reach the operator through a trusted channel.
    command = ("sh -ec 'umask 077; t=$(mktemp /run/rpffree.XXXXXXXX); "
               'trap "rm -f -- $t" EXIT; cat ./install.sh > "$t"; '
               f'echo "{sha(out / "install.sh")}  $t" | sha256sum -c -; '
               'sh "$t" "$@"' + "' rpffree")
    write(out / 'INSTALL.txt', command + '\n')
    fetch = ('[ "$(id -u)" = 0 ]; . /etc/os-release; [ "$ID:$VERSION_ID" = debian:13 ]; '
             '[ -d /run/systemd/system ]; '
             'if ! command -v curl >/dev/null || ! test -s /etc/ssl/certs/ca-certificates.crt; then '
             'apt-get update; apt-get --no-upgrade --no-remove --no-install-recommends -y install curl ca-certificates; fi; '
             'curl -q -fsSL --proto =https --proto-redir =https --max-redirs 4 '
             '--max-filesize 1048576 --connect-timeout 15 --max-time 120 "$1/install.sh" > "$t"')
    online = command.replace('cat ./install.sh > "$t"', fetch).replace(
        'sh "$t" "$@"', 'RP_RELEASE_URL="$1" sh "$t"') + ' "https://RELEASE-BASE/TAG"'
    online=online.replace('https://RELEASE-BASE/TAG',url)
    write(out / 'HTTPS.txt', online + '\n')
    write(out / 'UPDATE.txt',f'rpffree-admin update "$PWD/{pkg.name}" {sha(pkg)}\n')
    write(out / 'SHA256SUMS',''.join(f'{sha(f)}  {f.name}\n' for f in sorted(out.iterdir())))
    print('GitHub:',args.repository,tag,args.channel)
    print(sha(pkg), pkg.name)
    print(command)


if __name__ == '__main__':
    main()
