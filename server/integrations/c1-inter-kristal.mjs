// Navigation by declared shared external reference, never identity equivalence.
import {fail} from '../errors.mjs';
const KQ=/^KQ[1-9][0-9]*$/, Q=/^Q[1-9][0-9]*$/;
const admissible=s=>['candidate','accepted'].includes(s);
const need=(v,m,status=422)=>{if(!v)fail('C1_REFERENCE_NAVIGATION',m,status);};
export function referenceOf(entity,source,dataset){
  need(entity&&KQ.test(entity.id||''),'Entité indisponible.',404);
  const x=entity.c1Presentation?.external_observation;
  if(!x)return null;
  need(x.scope==='EXTERNAL_REFERENCE_ONLY'&&x.publication_authorized===false&&x.canonical_admission===false&&Q.test(x.external_id||'')&&x.relation==='exactMatch'&&admissible(x.mapping_status)&&typeof x.mapping_id==='string'&&x.mapping_id&&source?.namespace_id&&source?.graph_id,'Référence externe non vérifiée.');
  return {dataset,namespace_id:source.namespace_id,graph_id:source.graph_id,local_id:entity.id,external_id:x.external_id,mapping_id:x.mapping_id,mapping_status:x.mapping_status,relation:x.relation,label:entity.label};
}
// Inputs here have already been hash checked against the configured sidecar.
// The target graph is validated by the normal reader before an actual jump.
export function matchingDeclarations(source,ds,side,crosswalk){
  need(side?.profile==='c1.private-external-display/1'&&side.publication_authorized===false&&side.canonical_admission===false&&side.local_identity_resolution===false&&typeof side.namespace_id==='string'&&side.namespace_id&&typeof side.graph_id==='string'&&side.graph_id&&side.references&&Array.isArray(crosswalk?.mappings),'Déclarations privées invalides.');
  const byLocal=new Map();
  for(const m of crosswalk.mappings){
    if(m.local_ref?.namespace_id!==side.namespace_id||m.external_ref?.system!=='wikidata'||m.relation!=='exactMatch'||!admissible(m.status))continue;
    const id=m.local_ref.id;
    if(!KQ.test(id||''))continue;
    need(!byLocal.has(id),'Référence locale ambiguë.');byLocal.set(id,m);
  }
  const targets=[];
  for(const [id,r] of Object.entries(side.references)){
    if(!KQ.test(id)||r.external_id!==source.external_id)continue;
    const m=byLocal.get(id);
    need(m&&m.mapping_id===r.mapping_id&&m.status===r.mapping_status&&m.relation===r.relation&&m.external_ref.id===r.external_id,'Déclaration externe incompatible.');
    targets.push({dataset:ds.id,title:ds.title,namespace_id:side.namespace_id,graph_id:side.graph_id,local_id:id,external_id:r.external_id,mapping_id:r.mapping_id,mapping_status:r.mapping_status,relation:r.relation});
  }
  // Omission of a relevant mapping in the sidecar is not a valid empty result.
  for(const [id,m] of byLocal)if(m.external_ref.id===source.external_id)need(targets.some(t=>t.local_id===id),'Déclaration externe absente.');
  return targets.sort((a,b)=>a.local_id.localeCompare(b.local_id,'en'));
}
export function sharedReferenceResult(source,targets){
  return {profile:'c1.shared-external-reference-navigation/1',source,targets:targets.slice(0,200),total:targets.length,truncated:targets.length>200,identity_equivalence:false,publication_authorized:false,canonical_admission:false,target_validation:'required_before_open'};
}
