"""Bind Full to owner-verified current commits and existing ML6 seals.
No Git writes, no lexical production, no new canonical or dictionary resource."""
import argparse, hashlib, json, os, re, sys
from pathlib import Path
def main(a):
    os.environ["GIT_NO_LAZY_FETCH"]="1"
    os.environ["GIT_NO_REPLACE_OBJECTS"]="1"
    sys.path[:0]=[str(a.manager),str(a.light/'scripts/final-ml6')]
    from kristal_manager import current_federation as owner
    from final_batch import checked_path,rawhash,read,need,claim,relpath,git,sha,descriptor
    a.run=checked_path(a.run); a.out=checked_path(a.out)
    reg=owner.verify(a.clones,a.registry)
    inv=a.run/'FINAL-INVENTORY.json';site=a.run/'private-site'
    need(rawhash(inv)==a.inventory_sha,'Existing reviewed Light generation changed')
    seal=read(inv);need(seal['format']=='light.final-private-inventory/1' and seal['publication_authorized'] is False,'Private seal required')
    files=seal['files'];need(len(files)==1121,'Expected navigation generation (1121 resources)')
    for i,(rel,d) in enumerate(files.items(),1):
        claim(site/relpath(rel),d)
        if i%250==0:print(f'SEALED {i}/{len(files)}',flush=True)
    cat=read(site/'data/catalog.json')
    need(cat['format']=='konstellation.light-catalog/1.0' and cat['publication_authorized'] is False,'Private catalog required')
    rows={r['slug']:r for r in cat['entries']}
    expected={s:(name,h,m) for name,h in reg['repositories'].items() for s,m in h['members'].items()}
    need(len(cat['entries'])==len(rows)==len(expected)==127 and set(rows)==set(expected),'Catalog/registry scope mismatch')
    idxs=[p for p in files if re.fullmatch(r'data/final-index-[a-f0-9]{64}\.json',p)]
    need(len(idxs)==1,'Existing owner native observation index not unique')
    idx=read(site/idxs[0]);need(idx['format']=='light.final-additive/1' and idx['publication_authorized'] is False,'Invalid owner observation index')
    result=[]
    def blob(repo,head,slug,rel):
        full='kristals/'+slug+'/'+relpath(rel)
        b=git(repo,'ls-tree','-z',head,'--',full)
        parts=b.rstrip(b'\0').split(b'\t')
        need(len(parts)==2 and parts[1].decode()==full,'Git blob path absent: '+full)
        mode,kind,oid=parts[0].decode().split()
        need(mode in ('100644','100755') and kind=='blob' and re.fullmatch(r'[a-f0-9]{40}',oid),'Not a regular Git blob')
        size=int(git(repo,'cat-file','-s',oid))
        need(0<size<=128*1024**2,'Blob outside reader budget')
        raw=git(repo,'cat-file','blob',oid)
        need(len(raw)==size and hashlib.sha1(b'blob '+str(size).encode()+b'\0'+raw).hexdigest()==oid,'Git object mismatch')
        return {'path':rel,'oid':oid,'sha256':sha(raw),'bytes':size},raw
    for i,(s,row) in enumerate(sorted(rows.items()),1):
        host,h,m=expected[s];head=h['commit'];repo=checked_path(a.clones/host)
        need((row['revision'],row['state_ref'],row['surface_digest'])==(head,m['state_ref'],m['surface_digest']),'Source revision mismatch: '+s)
        bundle=descriptor(site,files,row,'pack')
        need(all(bundle[k]==row[k] for k in ('slug','revision','state_ref','surface_digest')) and bundle.get('semantic_authority') is False,'Pack binding: '+s)
        bound={'slug':s,'revision':head,'state_ref':m['state_ref'],'surface_digest':m['surface_digest'],'pack_sha256':row['sha256']}
        rec={'id':s,'host':host,'tree':m['tree'],'title':row.get('title',s),**bound,'artifacts':[]}
        member=idx['members'].get(s,{})
        if bundle['view_kind']=='derived-public-knowledge':
            rec['kind']='graph'
            index_desc,index_raw=blob(repo,head,s,'canon/state.index.json')
            arts=json.loads(index_raw)['canonical_artifacts']
            p=bundle['knowledge']['graph_path']
            need(any(x['path']==p and (x.get('logical_contract') or {}).get('id')=='kristal.v11.semantic-graph' for x in arts),'Graph not registered: '+s)
            d,b=blob(repo,head,s,p);g=json.loads(b)
            need(g['artifact_type']=='kristal_semantic_graph' and g['schema_version']=='11.0','Unexpected graph contract')
            need(set(g['entities'])=={n['id'] for n in bundle['nodes'] if n['kind']=='notion'},'Graph identities mismatch: '+s)
            aa={x['id']:x for x in g['assertions']}
            need(len(aa)==len(g['assertions']),'Repeated assertion')
            for e in bundle['edges']:
                x=aa[e['assertion_id']];o=x['object']
                need((e['from'],e['relation'],e['to'])==(x['subject'],x['predicate'],o['id'] if o['kind']=='entity' else 'value:'+x['id']),'Graph edge differs: '+s)
            rec['artifacts']=[{**d,'kind':'owner_graph','contract_id':'kristal.v11.semantic-graph'}];rec['namespace_id']=g['namespace_id'];rec['graph_id']=g['graph_id'];rec['assertions']=len(aa)
            rec['state_index']=index_desc
            for l in ('fr','en','es','it','fi','de'):
                pd=row['r6_proofs'][l];proof=descriptor(site,files,pd,'r6-proof')
                need(proof['graph_sha256']==d['sha256'] and proof['namespace_id']==g['namespace_id'],'Lexical proof graph differs: '+s+'/'+l)
        else:
            need(bundle['view_kind']=='derived-hosting-navigation','Unexpected native form')
            rec['kind']='native'
            desc=member['native'];obs=descriptor(site,files,desc,'final-native')
            need(obs['format']=='light.final-native/1' and obs['publication_authorized'] is False and all(obs[k]==v for k,v in bound.items()),'Native owner observation differs: '+s)
            for item in obs['items']:
                d,b=blob(repo,head,s,item['path'])
                need(d['sha256']==item['sha256'],'Native owner blob changed: '+s)
                rec['artifacts'].append({**item,**d})
            rec['native']=desc
        result.append(rec)
        print(f'NATIVE {i}/127 {s} ({rec["kind"]}, {len(rec["artifacts"])} artifacts)',flush=True)
    need(sum(x['kind']=='graph' for x in result)==77 and sum(x['kind']=='native' for x in result)==50,'Unexpected native scope')
    # Recheck HEADs after binding, without dirty-worktree data.
    for host,h in reg['repositories'].items():
        need(git(a.clones/host,'rev-parse','HEAD').decode().strip()==h['commit'],'HEAD advanced: '+host)
    doc={'format':'konstellation.current-native/1','publication_authorized':False,'qualification':'NOT_EVALUATED','manager':str(a.manager),'light':str(a.light),'clones':str(a.clones),'registry':str(a.registry),'registry_sha256':sha(a.registry.read_bytes()),'registry_digest':reg['registry_digest'],'run':str(a.run),'inventory_sha256':'sha256:'+a.inventory_sha,'final_index':idxs[0],'members':result}
    a.out.parent.mkdir(parents=True,exist_ok=True)
    with a.out.open('x',encoding='utf8') as f:json.dump(doc,f,ensure_ascii=False,indent=2)
    print('CURRENT_MANIFEST '+str(a.out),flush=True)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ('manager','light','clones','registry','run','out'):p.add_argument('--'+k,type=lambda x:Path(x).absolute(),required=True)
    p.add_argument('--inventory-sha',required=True)
    try:main(p.parse_args())
    except Exception as e:print('STOP CURRENT:',e,file=sys.stderr,flush=True);raise SystemExit(1)
