// Bounded, read-only navigation over the already validated MESH display.
// The complete display stays on the server; the historical engine sees one window.
import {createHash} from 'node:crypto';
import {fail} from '../errors.mjs';
import {projectC1Explorer, c1DisplayEntity, C1_LOCALES} from './c1-explorer-projection.mjs';
export const MESH_WINDOW=24;
const cached=new WeakMap();
const digest=x=>'sha256:'+createHash('sha256').update(JSON.stringify(x)).digest('hex');
const norm=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const need=(v,m,status=422)=>{if(!v)fail('C1_MESH_EXPLORER',m,status);};
export function meshContext(view,externalSha,principal){
  need(view.derived_only===true&&view.publication_authorized===false&&C1_LOCALES.includes(view.external_requested_locale)&&/^[a-f0-9]{64}$/.test(externalSha),'Périmètre MESH non vérifié.');
  return {datasetRef:digest([view.source,view.external_requested_locale,externalSha,principal]),registryRef:digest([view.source.registry_sha256,'bounded-v11']),readerPolicyRef:digest(['local-explicit-only',principal]),executionProfileRef:digest(['c1-mesh-explorer/1',MESH_WINDOW])};
}
export function requireMeshContext(actual,expected){need(actual&&Object.keys(expected).every(k=>actual[k]===expected[k])&&Object.keys(actual).length===4,'Contexte MESH périmé.',409);}
function offsetOf(value){const n=value==null?0:typeof value==='string'&&/^\d{1,6}$/.test(value)?Number(value):value;need(Number.isSafeInteger(n)&&n>=0&&n<=120000&&n%MESH_WINDOW===0,'Page MESH invalide.',400);return n;}
function index(view){
  if(cached.has(view))return cached.get(view);
  const byId=new Map(view.presentation.map(p=>[p.semantic_id,p])), ordinals=new Map(), sources=new Map(), adjacent=new Map(), neighbors=new Map();
  for(const kind of ['entity','property'])view.presentation.filter(p=>p.kind===kind).map(p=>p.semantic_id).sort().forEach((id,i)=>ordinals.set(id,i+1));
  const sourceIds=new Set();
  const add=(id,a)=>{if(!adjacent.has(id))adjacent.set(id,[]);adjacent.get(id).push(a);};
  const link=(a,b)=>{if(a===b)return;if(!neighbors.has(a))neighbors.set(a,new Set());neighbors.get(a).add(b);};
  for(const a of view.assertions){add(a.subject,a);for(const s of a.sources)sourceIds.add(s);if(a.object.kind==='entity'){if(a.object.id!==a.subject)add(a.object.id,a);link(a.subject,a.object.id);link(a.object.id,a.subject);}}
  // First pages favor navigable entity edges; literal statements remain in the
  // same complete, deterministic sequence and are not discarded.
  for(const [id,rows] of adjacent){const isEdge=a=>a.object.kind==='entity'&&a.subject!==a.object.id;rows.sort((a,b)=>Number(isEdge(b))-Number(isEdge(a)));}
  [...sourceIds].sort().forEach((id,i)=>sources.set(id,i+1));
  const entities=view.presentation.filter(p=>p.kind==='entity').map(p=>c1DisplayEntity(p,view.external_requested_locale,ordinals.get(p.semantic_id)));
  const display=new Map(entities.map(e=>[e.id,e]));
  const out={byId,ordinals,sources,adjacent,neighbors,entities,display};cached.set(view,out);return out;
}
export function meshSearch(view,q='',offset=0){
  const start=offsetOf(offset);need(typeof q==='string'&&q.length<=160,'Recherche MESH invalide.',400);const key=norm(q),idx=index(view);
  const score=e=>{if(!key)return e.c1Presentation.selected?1:0;const a=norm(e.c1Presentation.selected?.term),ids=e.aliases.map(norm);return ids.includes(key)?5:a&&(a===key||norm(e.label)===key)?4:a.startsWith(key)?3:a.includes(key)?2:0;};
  const matches=idx.entities.map(e=>({e,s:score(e)})).filter(r=>r.s>0).sort((a,b)=>b.s-a.s||cmp(a.e.id,b.e.id));
  return {entities:matches.slice(start,start+MESH_WINDOW).map(r=>r.e),page:{offset:start,limit:MESH_WINDOW,total:matches.length}};
}
export function meshEntry(view,title){
  const idx=index(view),target=norm(title);let best=null;
  for(const e of idx.entities){if(!e.c1Presentation.selected)continue;const ns=idx.neighbors.get(e.id);if(!ns?.size)continue;const count=[...ns].filter(id=>idx.display.get(id)?.c1Presentation.selected).length,exact=norm(e.c1Presentation.selected.term)===target;const score=[Number(exact),count,ns.size];if(!best||score[0]>best.score[0]||score[0]===best.score[0]&&(score[1]>best.score[1]||score[1]===best.score[1]&&(score[2]>best.score[2]||score[2]===best.score[2]&&e.id<best.entity.id)))best={entity:e,score};}
  return best?.entity||idx.entities.find(e=>e.c1Presentation.selected)||idx.entities[0]||null;
}
export function meshWindow(view,id,offset=0,title='MESH'){
  const idx=index(view),start=offsetOf(offset),entity=idx.display.get(id);need(entity,'Entité MESH indisponible.',404);
  const all=idx.adjacent.get(id)||[];need(start===0||start<all.length,'Page MESH indisponible.',404);
  const assertions=all.slice(start,start+MESH_WINDOW),ids=new Set([id]);
  for(const a of assertions){ids.add(a.subject);ids.add(a.predicate);if(a.object.kind==='entity')ids.add(a.object.id);for(const q of a.qualifiers||[]){ids.add(q.predicate);if(q.object.kind==='entity')ids.add(q.object.id);}}
  const presentation=[...ids].map(k=>idx.byId.get(k));need(presentation.every(Boolean),'Référence MESH absente.');
  const coverage_counts={direct:0,fallback:0,missing:0},external_observation_counts={selected:0,missing:0};
  for(const p of presentation){coverage_counts[p.lexical.status]++;if(p.external_observation)external_observation_counts[p.external_observation.term?'selected':'missing']++;}
  const page={offset:start,limit:MESH_WINDOW,total:all.length};
  // No fictitious registry relation for an isolated entity.
  const pack=assertions.length?projectC1Explorer({...view,read_only:true,access_profile:'local-explicit-only',presentation,assertions,coverage_counts,external_observation_counts},view.external_requested_locale,title,{ordinals:idx.ordinals,sourceOrdinals:idx.sources}):null;
  return {entity,pack,page,totals:{identities:view.presentation.length,entities:idx.entities.length,assertions:view.assertions.length}};
}
export function meshTotals(view){return {identities:view.presentation.length,entities:index(view).entities.length,assertions:view.assertions.length};}
