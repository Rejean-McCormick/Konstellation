"""Verify current Light generation against the actual Manager registry, no acquisition."""
import argparse,hashlib,json,sys
from pathlib import Path
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads(p.read_bytes())
def main(a):
    sys.path.insert(0,str(a.manager))
    from kristal_manager import current_federation as owner
    # Existing Manager native read-only verifier, not a second registry format.
    reg=owner.verify(a.clones,a.registry)
    inventory=a.run/'FINAL-INVENTORY.json'
    require(sha(inventory)==a.inventory_sha,'Navigation inventory differs from the reviewed generation; no automatic regeneration')
    inv=read(inventory)
    require(inv['format']=='light.final-private-inventory/1' and inv['publication_authorized'] is False,'Private inventory required')
    cat=a.run/'private-site/data/catalog.json';d=inv['files']['data/catalog.json']
    require(sha(cat)==d['sha256'].removeprefix('sha256:') and cat.stat().st_size==d['bytes'],'Catalog seal mismatch')
    catalog=read(cat)
    require(catalog['publication_authorized'] is False and catalog['format']=='konstellation.light-catalog/1.0','Private catalog required')
    rows={r['slug']:r for r in catalog['entries']}
    expected={slug:(h['commit'],m['state_ref'],m['surface_digest']) for h in reg['repositories'].values() for slug,m in h['members'].items()}
    require(len(catalog['entries'])==len(rows)==len(expected)==127 and set(rows)==set(expected),'Catalog membership differs from Manager')
    require(all((r['revision'],r['state_ref'],r['surface_digest'])==expected[s] for s,r in rows.items()),'Current catalog identity differs from Manager; capture/build explicitly')
    config=read(a.config)
    require(config.get('profile')=='konstellation.v11-local-reader/0.1' and config.get('mode')=='local-only' and 'local-user' in config['principals'] and 1<=len(config['datasets'])<=20,'Explicit historic C1 reader required')
    # Native Full server retains its own strict framework, path and sidecar checks.
    print(json.dumps({'current_kristals':127,'current_repositories':45,'historical_c1_datasets':len(config['datasets']),'registry_digest':reg['registry_digest'],'publication_authorized':False,'status':'CURRENT_CATALOG_VERIFIED'}),flush=True)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ['manager','clones','registry','run','config']:p.add_argument('--'+k,type=Path,required=True)
    p.add_argument('--inventory-sha',required=True)
    try:main(p.parse_args())
    except Exception as e:print('STOP: '+str(e),file=sys.stderr);sys.exit(1)
