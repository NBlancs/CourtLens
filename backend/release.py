import sys,json,base64
from pathlib import Path
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from launcher import APP,version
def encode(data):
    return base64.b64encode(data).decode()
if __name__=='__main__':
    action,path=sys.argv[1:]
    if action=='init':
        key=Ed25519PrivateKey.generate()
        with open(path,'xb') as f:
            f.write(key.private_bytes_raw())
        print(encode(key.public_key().public_bytes_raw()))
    elif action=='sign':
        key=Ed25519PrivateKey.from_private_bytes(Path(path).read_bytes())
        data=APP.read_bytes()
        compile(data,'app.py','exec')
        print(version(data))
        Path('latest.json').write_text(json.dumps(dict(source=encode(data),signature=encode(key.sign(data)))))
    else:
        raise SystemExit('Use init or sign')
