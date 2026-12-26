"""Health test after unpack. All imports come from the installed package."""
import json
from pathlib import Path
from network_setup import check, ACTIVE
from profiles import settings
data=json.loads(Path('/var/lib/rpffree/config/settings.json').read_bytes())
settings(data)
config=ACTIVE/'access.json'
if config.exists():
    cfg=json.loads(config.read_bytes())
else:
    lines=Path('/etc/rpffree/service.env').read_text().splitlines()
    port=int(next(line[8:] for line in lines if line.startswith('RP_PORT=')))
    cfg=dict(mode='local',address='127.0.0.1',port=port)
check(cfg)
