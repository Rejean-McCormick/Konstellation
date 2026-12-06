// Bounded projections of a fully verified private V11 view; not a new semantic model.
import {fail} from '../errors.mjs';
const PAGE=100;
function offsetOf(value){
  if(value==null||value==='')return 0;
  if(typeof value!=='string'||!/^\d{1,6}$/.test(value))fail('INVALID_QUERY','Pagination invalide.',400);
  return Number(value);
}
function meta(view,id){return {dataset:id,source:view.source,requested_locale:view.requested_locale,coverage_counts:view.coverage_counts,external_requested_locale:view.external_requested_locale,external_observation_counts:view.external_observation_counts,totals:{identities:view.presentation.length,assertions:view.assertions.length},derived_only:true,read_only:true,publication_authorized:false,canonical_admission:false};}
function bounded(value){if(Buffer.byteLength(JSON.stringify(value),'utf8')>4_000_000)fail('V11_BUDGET_EXCEEDED','Page MESH trop volumineuse.',422);return value;}
export function meshPage(view,id,query='',offset){
  const start=offsetOf(offset);query=query??'';
  if(typeof query!=='string'||query.length>160)fail('INVALID_QUERY','Recherche limitée à 160 caractères.',400);
  const q=query.toLocaleLowerCase().trim();
  const matches=view.presentation.filter(p=>p.kind==='entity'&&[p.semantic_id,p.lexical.term,p.external_observation?.term,p.external_observation?.external_id].filter(Boolean).join(' ').toLocaleLowerCase().includes(q));
  return bounded({...meta(view,id),profile:'konstellation.v11-mesh-page/1',presentation:matches.slice(start,start+PAGE),page:{offset:start,limit:PAGE,total:matches.length}});
}
export function meshNeighborhood(view,id,entity,offset){
  if(!/^KQ[1-9][0-9]*$/.test(entity||''))fail('NOT_FOUND','Entité v11 indisponible.',404);
  const start=offsetOf(offset),index=new Map(view.presentation.map(p=>[p.semantic_id,p])),entry=index.get(entity);
  if(!entry||entry.kind!=='entity')fail('NOT_FOUND','Entité v11 indisponible.',404);
  const matches=view.assertions.filter(a=>a.subject===entity||(a.object.kind==='entity'&&a.object.id===entity));
  const assertions=matches.slice(start,start+PAGE),ids=new Set([entity]);
  for(const a of assertions){ids.add(a.subject);ids.add(a.predicate);if(a.object.kind==='entity')ids.add(a.object.id);for(const q of a.qualifiers||[]){ids.add(q.predicate);if(q.object.kind==='entity')ids.add(q.object.id);}}
  return bounded({...meta(view,id),profile:'konstellation.v11-mesh-neighborhood/1',entity:entry,assertions,presentation:[...ids].map(k=>index.get(k)),page:{offset:start,limit:PAGE,total:matches.length}});
}
