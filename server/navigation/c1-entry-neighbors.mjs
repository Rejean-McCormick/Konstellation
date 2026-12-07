// Derived navigation only: never invent edges, titles or semantic qualification.
const named = e => Boolean(e?.c1Presentation?.selected?.term);
const cmp = (a,b) => a<b?-1:a>b?1:0;
const normal = s => String(s||'').normalize('NFC').trim().toLowerCase();
export function c1EntryPoint(entities, assertions, title){
  const byId=new Map(entities.map(e=>[e.id,e])), neighbors=new Map();
  const add=(a,b)=>{if(a===b||!byId.has(a)||!byId.has(b))return; if(!neighbors.has(a))neighbors.set(a,new Set()); neighbors.get(a).add(b);};
  for(const a of assertions){if(a.c1NativeAssertion?.object?.kind!=='entity')continue;add(a.subject,a.value);add(a.value,a.subject);}
  const candidates=entities.filter(e=>named(e)&&neighbors.get(e.id)?.size).map(e=>({id:e.id,
    exactTitle:normal(e.c1Presentation.selected.term)===normal(title),
    namedNeighbors:[...neighbors.get(e.id)].filter(id=>named(byId.get(id))).length,
    neighbors:neighbors.get(e.id).size}));
  candidates.sort((a,b)=>Number(b.exactTitle)-Number(a.exactTitle)||b.namedNeighbors-a.namedNeighbors||b.neighbors-a.neighbors||cmp(a.id,b.id));
  return candidates[0]||null;
}
// The historical NavigationIndex has already applied the reader policy.
export function c1DirectCandidates(engine,index,id){
  const map=new Map();
  for(const edge of index.entityEdges.get(id)||[]){
    const a=edge.assertion, relation=engine.relations.get(a.relation), other=edge.value;
    if(relation?.valueKind!=='entity'||other===id||!index.state.entityIds.has(other))continue;
    const entity=engine.entities.get(other);if(!entity)continue;
    const key='entity:'+other;
    const c=map.get(key)||{id:key,kind:'entity',label:entity.label,target:{focus:{kind:'entity',id:other},groupId:null},family:'direct',priority:named(entity)?1:0.25,directness:1,evidence:{assertionRefs:[],entityRefs:[id,other],sourceRefs:[]},relationshipMap:new Map()};
    if(!c.evidence.assertionRefs.includes(a.id))c.evidence.assertionRefs.push(a.id);
    for(const s of a.sourceRefs||[])if(!c.evidence.sourceRefs.includes(s))c.evidence.sourceRefs.push(s);
    const k=JSON.stringify([a.relation,edge.direction]);
    const r=c.relationshipMap.get(k)||{label:relation.label?.fr||relation.label?.en||a.relation,direction:edge.direction,ids:new Set()};r.ids.add(a.id);c.relationshipMap.set(k,r);map.set(key,c);
  }
  return [...map.values()].map(({relationshipMap,...c})=>({...c,relationships:[...relationshipMap.values()].map(r=>({label:r.label.slice(0,500),direction:r.direction,assertionCount:r.ids.size})).sort((a,b)=>cmp(a.label,b.label)||cmp(a.direction,b.direction)).slice(0,12)}));
}
