"""Initialise only a new workspace, with the application's password format."""
import getpass
import json
import os
from pathlib import Path
import secrets
import sys
import warnings

from server import password

os.umask(0o077)
dest = Path('/var/lib/rpffree/config/settings.json')
if dest.exists():
    if '--password-stdin' in sys.argv:
        sys.exit('Einstellungen vorhanden. Kein Überschreiben.')
    sys.exit(0)  # Only repeat the service check.
if sys.argv[1:] == ['--password-stdin']:
    if sys.stdin.isatty():
        sys.exit('Passwort nur über eine geschützte Pipe einlesen.')
    value = sys.stdin.readline(1026).rstrip('\r\n')
else:
    warnings.simplefilter('error', getpass.GetPassWarning)
    try:
        value = getpass.getpass('Neues RPfFree-Passwort (mindestens 12 Zeichen): ')
        if value != getpass.getpass('Passwort bestätigen: '):
            sys.exit('Passwörter stimmen nicht überein.')
    except (EOFError, getpass.GetPassWarning):
        sys.exit('Interaktives Terminal erforderlich. Bitte rpffree-setup im Terminal starten.')
if not 12 <= len(value) <= 1024 or not value.strip():
    sys.exit('Bitte 12 bis 1024 Zeichen verwenden. Erneut mit rpffree-setup starten.')
salt = secrets.token_hex(16)
auth = dict(salt=salt, hash=password(value, salt))
with dest.open('x', encoding='utf-8') as f:
    json.dump({'_auth': auth}, f)
    f.flush()
    os.fsync(f.fileno())
