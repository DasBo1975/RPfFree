#!/bin/bash
# Destructive-to-fixture tests only. Requires a disposable, empty Debian 13 guest.
set -euo pipefail
export LC_ALL=C.UTF-8
[ "$#" = 3 ] && [ "$1" = --empty-test-guest ] && [ "$(id -u)" = 0 ] || exit 2
cd "$2"
[[ $3 =~ ^[0-9a-f]{64}$ ]] || exit 2
printf '%s  INSTALL.txt\n' "$3" | sha256sum -c -
test ! -e /var/lib/rpffree && test ! -e /etc/rpffree && ! getent passwd rpffree >/dev/null || exit 2
umask 077
T=$(mktemp -d)
trap 'rm -f "$T"/{install.sh,*.deb,*.sig,output,secret,signers}; rmdir "$T"' EXIT
sha256sum -c SHA256SUMS
pkg=$(find . -maxdepth 1 -name '*.deb' -printf '%f')
test -f "$pkg"
cmd=$(cat INSTALL.txt)
# Parameter 3 comes from the approved build, never from the test download.
test -s "$pkg"
test ! -e release.json
test ! -e "$pkg.sig"
test "$(dpkg-deb -f "$pkg" Package)" = rpffree
test "$(dpkg-deb --fsys-tarfile "$pkg" | tar -tf - | grep -Ec '/web/[^/]+$')" = 32
if dpkg-deb -c "$pkg" | grep -E 'management/|tests/|\.git/|/var/lib/|/settings.json|\.key$'; then exit 1; fi
echo 'PASS manifest and payload'
cp install.sh "$pkg" "$T"
bad() {
    if (cd "$T" && sh -c "$cmd" </dev/null) >"$T/output" 2>&1; then exit 1; fi
    grep -q "$1" "$T/output" || { cat "$T/output"; exit 1; }
    echo "PASS reject $1"
}
printf '\n' >> "$T/install.sh"
bad 'FAILED\|FEHLGESCHLAGEN'
cp install.sh "$T"
printf x >> "$T/$pkg"
bad 'Prüfsumme falsch'
cp "$pkg" "$T"
RP_RELEASE_URL=http://invalid.example bad 'Nur HTTPS'
test ! -e /var/lib/rpffree
test ! -e /etc/rpffree
python3 - "$cmd --password-stdin" <<'PY'
import socket,subprocess,sys
with socket.socket() as s:
    s.bind(('127.0.0.1',8200))
    s.listen()
    p=subprocess.run(['sh','-c',sys.argv[1]],input=b'',capture_output=True)
    assert p.returncode and b'Port 8200' in p.stderr,p
print('PASS occupied port')
PY
python3 -c 'import secrets; print(secrets.token_urlsafe(24))' > "$T/secret"
sh -c "$cmd --password-stdin" < "$T/secret"
systemctl is-active --quiet rpffree
systemctl is-enabled --quiet rpffree
pid=$(systemctl show -p MainPID --value rpffree)
test "$(stat -c %U "/proc/$pid")" = rpffree
grep -E '^(NoNewPrivs|CapEff|Uid):' "/proc/$pid/status"
grep -Eq '^NoNewPrivs:[[:space:]]+1$' "/proc/$pid/status"
grep -Eq '^CapEff:[[:space:]]+0+$' "/proc/$pid/status"
test "$(stat -c %a /var/lib/rpffree/config/settings.json)" = 600
for d in config data; do
    test "$(stat -c %a /var/lib/rpffree/$d)" = 700
    runuser -u rpffree -- test -w "/var/lib/rpffree/$d"
done
for p in /etc/rpffree/service.env /usr/lib/rpffree/server.py; do
    ! runuser -u rpffree -- test -w "$p" || exit 1
done
python3 - "$T/secret" <<'PY'
import json, http.client, sys
from pathlib import Path
c=http.client.HTTPConnection('127.0.0.1',8200,timeout=4)
def post(route,body,cookie=''):
    c.request('POST','/api/'+route,json.dumps(body),{'Content-Type':'application/json','X-RP':'1','Cookie':cookie})
    r=c.getresponse()
    return r.status,r.getheader('Set-Cookie'),json.loads(r.read())
assert post('list',{})[0]==401
assert post('login',{'password':'deliberately wrong'})[0]==401
pw=Path(sys.argv[1]).read_text().strip()
assert pw not in Path('/var/lib/rpffree/config/settings.json').read_text()
s,ck,_=post('login',{'password':pw})
assert s==200 and 'HttpOnly' in ck
s,_,info=post('list',{},ck.split(';')[0])
assert s==200 and info['protected'] and not any(info['items'].values())
assert not info['manage']
print('PASS first login, unauthenticated denial, no model, empty workspace')
PY
before=$(sha256sum /var/lib/rpffree/config/settings.json)
bad 'Vorhandenes Paket'
test "$before" = "$(sha256sum /var/lib/rpffree/config/settings.json)"
test "$(systemctl show -p MainPID --value rpffree)" = "$pid"
ss -lnt | grep ':8200 '
test "$(ss -H -lnt 'sport = :8200' | awk '{print $4}')" = 127.0.0.1:8200
test -z "$(dpkg -V rpffree)"
echo 'PASS protected state, no restart, loopback and package integrity'
