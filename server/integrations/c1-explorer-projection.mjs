// In-memory adapter for the historical Explorer query engine. Not a migration,
// canonical Kristal, new semantic model, public pack, or publication approval.
import { requireKristalV11ReadView } from './kristal-v11-envelope.mjs';
import { fail } from '../errors.mjs';
import { c1UI } from '../../src/lib/c1-ui.mjs';
import { c1EntryPoint } from '../navigation/c1-entry-neighbors.mjs';
const TYPE='kristal_entity';
export const C1_LOCALES=['fr','en','es','it','fi','de'];
const need=(v,m)=>{if(!v)fail('C1_PROJECTION_REFUSED',m,422);};
const typeNames={fr:'Entités',en:'Entities',es:'Entidades',it:'Entità',fi:'Entiteetit',de:'Entitäten'};
// These strings identify UI placeholders, never new lexical observations.
const displayNames={
 fr:['Entité','Relation','sans libellé','Réf. source'],en:['Entity','Relation','no label','Source ref.'],
 es:['Entidad','Relación','sin etiqueta','Ref. fuente'],it:['Entità','Relazione','senza etichetta','Rif. fonte'],
 fi:['Entiteetti','Suhde','ei nimikettä','Lähdeviite'],de:['Entität','Relation','ohne Bezeichnung','Quellenref.']};
const opaqueTerm = t => /^(?:K?[QP]|KA|KS)\d+(?:\s*\[[A-Z-]+\])?$/i.test(String(t||'').trim());
function term(p,locale,ordinal){
  // Native direct term first; external observation is presentation only.
  const n=p.lexical, x=p.external_observation;
  const native=n.term?{term:n.term,locale:n.effective_locale,source:'native'}:null;
  const external=x?.term?{term:x.term,locale:x.locale,source:x.source}:null;
  const chosen=[n.status==='direct'&&n.effective_locale===locale?native:null,external,native]
    .find(t=>t?.term?.trim()&&!opaqueTerm(t.term))||null;
  const [entity,relation,missing]=displayNames[locale];
  const label=chosen?chosen.term+(chosen.locale!==locale?' ['+chosen.locale.toUpperCase()+']':''):
    `${p.kind==='entity'?entity:relation} ${ordinal} (${missing})`;
  return {label:label.length>300?label.slice(0,299)+'…':label,chosen,full_label:label};
}
function displayLiteral(o){return typeof o.value==='string'?o.value:JSON.stringify(o.value);}
function kind(o){return o.kind==='entity'?'entity':o.datatype==='integer'&&Number.isSafeInteger(o.value)?'integer':'string';}
export function c1DisplayEntity(p,locale,ordinal){
  const x=p.external_observation,t=term(p,locale,ordinal);
  return {id:p.semantic_id,type:TYPE,label:t.label,aliases:[p.semantic_id,...(x?.external_id?[x.external_id]:[])],
    description:x?.external_id?`${p.semantic_id} · ${x.external_id} · ${x.mapping_status}`:p.semantic_id,
    c1Presentation:{...p,selected:t.chosen,full_label:t.full_label}};
}
export function projectC1Explorer(view,locale,title,{ordinals:globalOrdinals,sourceOrdinals}={}){
  requireKristalV11ReadView(view);
  need(C1_LOCALES.includes(locale)&&view.external_requested_locale===locale&&view.read_only===true&&view.publication_authorized===false&&view.access_profile==='local-explicit-only','Vue privée vérifiée requise.');
  need(view.presentation.length<=6000&&view.assertions.length<=15000,'Graphe hors budget du moteur historique.');
  return projectExplorerGraph(view,locale,title,{ordinals:globalOrdinals,sourceOrdinals});
}
// The current reader independently verifies native Git graphs and their exact
// presentation records. It does not manufacture a Framework read-view.
export function projectExplorerGraph(view,locale,title,{ordinals:globalOrdinals,sourceOrdinals,resolveTerm=term,displayEntity=c1DisplayEntity,current=false,copy=null}={}){
  const index=new Map(view.presentation.map(p=>[p.semantic_id,p]));
  const ordinals=new Map();
  for(const kind of ['entity','property'])view.presentation.filter(p=>p.kind===kind).map(p=>p.semantic_id).sort().forEach((id,i)=>ordinals.set(id,i+1));
  const labels=new Map(view.presentation.map(p=>[p.semantic_id,resolveTerm(p,locale,globalOrdinals?.get(p.semantic_id)??ordinals.get(p.semantic_id))]));
  const label=id=>labels.get(id)?.label||id;
  const entities=view.presentation.filter(p=>p.kind==='entity').map(p=>displayEntity(p,locale,globalOrdinals?.get(p.semantic_id)??ordinals.get(p.semantic_id)));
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
  // Source metadata is not present in this envelope: do not fabricate titles.
  // Numbered reference labels remain stable across languages and preserve KS IDs.
  const sourceIds=[...new Set(view.assertions.flatMap(a=>a.sources))].sort();
  sourceIds.forEach((id,i)=>sources.set(id,{id,title:`${displayNames[locale][3]} ${sourceOrdinals?.get(id)??i+1}`}));
  const assertions=view.assertions.map(a=>{
    need(!ids.has(a.id),'Assertion dupliquée.');ids.add(a.id);
    const k=kind(a.object), value=k==='entity'?a.object.id:k==='integer'?a.object.value:displayLiteral(a.object);
    // No promotion to sourced/validated. Native epistemic metadata kept intact
    // in the explicit original assertion; old-engine metadata is non-evaluated.
    const qualifiers=(a.qualifiers||[]).map(q=>({predicate:{id:q.predicate,label:label(q.predicate)},object:q.object.kind==='entity'?{kind:'item',value:{id:q.object.id,label:label(q.object.id)}}:{kind:q.object.datatype,value:q.object.value}}));
    return {id:a.id,subject:a.subject,relation:relationId(a.predicate,k),value,sourceRefs:[...new Set(a.sources)],
      status:'unspecified',certainty:'not_evaluated',validationStatus:'not_evaluated',validatedAs:'unspecified',authority:'upstream_v11_not_admitted',scope:{domain:'private_v11'},
      originalPredicate:a.predicate,qualifiers,c1NativeAssertion:a,upstreamContractRef:current?'kristal.v11.semantic-graph':'kristal.integration.read-view/v11.0-draft.1'};
  });
  return {schemaVersion:'0.3',title,description:current?copy.description:c1UI(locale).description,synthetic:false,
    registry:{schemaVersion:'0.2',registryRef:(current?'current-native:':'c1-v11:')+view.source.namespace_id,entityTypes:[TYPE],relations:[...rels.values()]},entities,assertions,sources:[...sources.values()],
    policies:[{id:'c1:private',label:current?copy.policy:c1UI(locale).policy,description:current?copy.description:c1UI(locale).policyDescription,profile:'konstellation.normalized-reader.v1',showLabels:true,statuses:['unspecified'],certainties:['not_evaluated'],validationStatuses:['not_evaluated'],validatedAs:['unspecified'],authorities:['upstream_v11_not_admitted'],requireSources:false,domain:'private_v11'}],
    integration:{adapter:current?'current-native-graph-explorer':'c1-v11-private-explorer',viewKind:'derived',presentation:{typeLabels:{[TYPE]:typeNames[locale]},featuredTypes:[TYPE]},c1:{source:view.source,locale,...(current?{currentFederation:true,omitted:view.omitted,declared_assertions:view.declared_assertions}:{}),publication_authorized:false,canonical_admission:false,coverage:view.external_observation_counts,identity_count:index.size,entity_count:entities.length,assertion_count:assertions.length,entrypoint:c1EntryPoint(entities,assertions,title)}}};
}
