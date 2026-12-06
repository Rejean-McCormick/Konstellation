// In-memory adapter for the historical Explorer query engine. Not a migration,
// canonical Kristal, new semantic model, public pack, or publication approval.
import { requireKristalV11ReadView } from './kristal-v11-envelope.mjs';
import { fail } from '../errors.mjs';
const TYPE='kristal_entity';
export const C1_LOCALES=['fr','en','es','it','fi','de'];
const need=(v,m)=>{if(!v)fail('C1_PROJECTION_REFUSED',m,422);};
const typeNames={fr:'Entités',en:'Entities',es:'Entidades',it:'Entità',fi:'Entiteetit',de:'Entitäten'};
function term(p,locale){
  // Native direct term first; external observation is presentation only.
  const n=p.lexical, x=p.external_observation;
  const chosen=n.status==='direct'&&n.effective_locale===locale?{term:n.term,locale:n.effective_locale,source:'native'}:
    x?.term?{term:x.term,locale:x.locale,source:x.source}:
    n.term?{term:n.term,locale:n.effective_locale,source:'native'}:null;
  const label=chosen?chosen.term+(chosen.locale!==locale?' ['+chosen.locale.toUpperCase()+']':''):p.semantic_id;
  // Historical engine has a 300-character label budget; full term retained.
  return {label:label.length>300?label.slice(0,299)+'…':label,chosen,full_label:label};
}
function displayLiteral(o){return typeof o.value==='string'?o.value:JSON.stringify(o.value);}
function kind(o){return o.kind==='entity'?'entity':o.datatype==='integer'&&Number.isSafeInteger(o.value)?'integer':'string';}
export function projectC1Explorer(view,locale,title){
  requireKristalV11ReadView(view);
  need(C1_LOCALES.includes(locale)&&view.external_requested_locale===locale&&view.read_only===true&&view.publication_authorized===false&&view.access_profile==='local-explicit-only','Vue privée vérifiée requise.');
  need(view.presentation.length<=6000&&view.assertions.length<=15000,'Graphe hors budget du moteur historique.');
  const index=new Map(view.presentation.map(p=>[p.semantic_id,p]));
  const labels=new Map(view.presentation.map(p=>[p.semantic_id,term(p,locale)]));
  const label=id=>labels.get(id)?.label||id;
  const entities=view.presentation.filter(p=>p.kind==='entity').map(p=>{
    const x=p.external_observation,t=labels.get(p.semantic_id);
    return {id:p.semantic_id,type:TYPE,label:t.label,aliases:[p.semantic_id,...(x?.external_id?[x.external_id]:[])],
      description:x?.external_id?`${p.semantic_id} · ${x.external_id} · ${x.mapping_status}`:p.semantic_id,
      c1Presentation:{...p,selected:t.chosen,full_label:t.full_label}};
  });
  const kinds=new Map();
  for(const a of view.assertions){
    for(const o of [a.object,...(a.qualifiers||[]).map(q=>q.object)])if(o.kind==='literal'&&o.datatype==='integer'&&typeof o.value==='number')need(Number.isSafeInteger(o.value),'Entier hors précision du moteur historique.');
    const k=kinds.get(a.predicate)||new Set();k.add(kind(a.object));kinds.set(a.predicate,k);}
  const rels=new Map();
  function relationId(predicate,k){return kinds.get(predicate).size===1?predicate:predicate+':'+k;}
  for(const [predicate,ks] of kinds)for(const k of ks){
    const id=relationId(predicate,k), name=label(predicate)+(ks.size>1?` [${k}]`:'');
    // Registry requires fr/en. Both carry the same *selected* display term,
    // not an invented second translation. Engine is rebuilt for requested locale.
    rels.set(id,{id,label:{fr:name,en:name},domain:[TYPE],range:k==='entity'?TYPE:k,valueKind:k,operators:['exists','missing_in_view','in','none_of']});
  }
  // Empty-assertion dataset: registry requires one entry. No fabricated facts.
  if(!rels.size)need(false,'Aucune relation native exploratoire.');
  need(rels.size<=1000,'Registre de relations hors budget.');
  const sources=new Map(), ids=new Set();
  const assertions=view.assertions.map(a=>{
    need(!ids.has(a.id),'Assertion dupliquée.');ids.add(a.id);
    for(const s of a.sources)sources.set(s,{id:s,title:s});
    const k=kind(a.object), value=k==='entity'?a.object.id:k==='integer'?a.object.value:displayLiteral(a.object);
    // No promotion to sourced/validated. Native epistemic metadata kept intact
    // in the explicit original assertion; old-engine metadata is non-evaluated.
    const qualifiers=(a.qualifiers||[]).map(q=>({predicate:{id:q.predicate,label:label(q.predicate)},object:q.object.kind==='entity'?{kind:'item',value:{id:q.object.id,label:label(q.object.id)}}:{kind:q.object.datatype,value:q.object.value}}));
    return {id:a.id,subject:a.subject,relation:relationId(a.predicate,k),value,sourceRefs:[...new Set(a.sources)],
      status:'unspecified',certainty:'not_evaluated',validationStatus:'not_evaluated',validatedAs:'unspecified',authority:'upstream_v11_not_admitted',scope:{domain:'private_v11'},
      originalPredicate:a.predicate,qualifiers,c1NativeAssertion:a,upstreamContractRef:'kristal.integration.read-view/v11.0-draft.1'};
  });
  return {schemaVersion:'0.3',title,description:'Private V11 derived display; not canonical, not authorized for publication.',synthetic:false,
    registry:{schemaVersion:'0.2',registryRef:'c1-v11:'+view.source.namespace_id,entityTypes:[TYPE],relations:[...rels.values()]},entities,assertions,sources:[...sources.values()],
    policies:[{id:'c1:private',label:'Private V11 · not evaluated',description:'All explicitly authorized local assertions; no independent semantic qualification.',profile:'konstellation.normalized-reader.v1',showLabels:true,statuses:['unspecified'],certainties:['not_evaluated'],validationStatuses:['not_evaluated'],validatedAs:['unspecified'],authorities:['upstream_v11_not_admitted'],requireSources:false,domain:'private_v11'}],
    integration:{adapter:'c1-v11-private-explorer',viewKind:'derived',presentation:{typeLabels:{[TYPE]:typeNames[locale]},featuredTypes:[TYPE]},c1:{source:view.source,locale,publication_authorized:false,canonical_admission:false,coverage:view.external_observation_counts,identity_count:index.size,entity_count:entities.length,assertion_count:assertions.length}}};
}
