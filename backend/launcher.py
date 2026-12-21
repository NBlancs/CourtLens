"""Stable launcher. Only app.py is replaced."""
import json, os, tempfile, urllib.request, sys
from pathlib import Path
from base64 import b64decode
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

ROOT = Path(__file__).resolve().parent
APP = ROOT / 'app.py'
OLD = ROOT / 'previous.py'

def version(data):
    line = data.decode().splitlines()[0]
    if not line.startswith('BUILD = ') or not line[8:].isdigit():
        raise ValueError('Missing build number')
    return int(line[8:])

def verify(bundle, key, current):
    data = b64decode(bundle['source'], validate=True)
    key.verify(b64decode(bundle['signature'], validate=True), data)
    if version(data) <= current:
        raise ValueError('No newer build')
    compile(data, 'app.py', 'exec')
    return data

def check():
    url = os.getenv('COURT_FEED','')
    if not url.startswith('https://'):
        raise ValueError('Set COURT_FEED to an HTTPS release file')
    key = Ed25519PublicKey.from_public_bytes(b64decode(os.environ['COURT_PUBLIC_KEY'],validate=True))
    with urllib.request.urlopen(url, timeout=12) as r:
        if not r.url.startswith('https://'):
            raise ValueError('Unsafe redirect')
        return verify(json.loads(r.read(2000000)), key, version(APP.read_bytes()))

def write(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        f.write(data)
    os.replace(f.name,path)

def install(data):
    write(OLD,APP.read_bytes())
    write(APP,data)

def rollback():
    write(APP,OLD.read_bytes())

if __name__ == '__main__':
    if '--rollback' in sys.argv:
        rollback()
    import app
    app.run()
