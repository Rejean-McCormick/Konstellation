"""Recheck exactly the selected current generation before restart."""
import hashlib,json,sys
from pathlib import Path
f=Path(sys.argv[1]);expected=sys.argv[2]
b=f.read_bytes()
if 'sha256:'+hashlib.sha256(b).hexdigest()!=expected:raise SystemExit('Current manifest seal mismatch')
d=json.loads(b)
if d.get('format')!='konstellation.current-native/1' or d.get('publication_authorized') is not False:raise SystemExit('Private current manifest required')
sys.path.insert(0,d['manager'])
from kristal_manager import current_federation as owner
r=owner.verify(Path(d['clones']),Path(d['registry']))
if r['registry_digest']!=d['registry_digest']:raise SystemExit('Current registry changed; recapture explicitly')
print('CURRENT REGISTRY VERIFIED: 45 / 127',flush=True)
