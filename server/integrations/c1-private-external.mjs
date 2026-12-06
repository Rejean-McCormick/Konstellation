// Read-only private display metadata. Never replaces the native lexical layer or semantic IDs.
import {fail} from '../errors.mjs';
const langs=['fr','en','es','it','fi','de'];
const statuses=new Set(['NO_PREFERRED_LABEL','IDENTITY_NOT_FOUND','MULTIPLE_TERMS_NO_AUTOMATIC_PREFERENCE']);
const direct=new Set(['V6_DIRECT','R7_INTERNAL_ATTESTED_TERM_NOT_PREFERRED_LABEL']);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const need=(v,m)=>{if(!v)fail('V11_EXTERNAL_OBSERVATION_INVALID',m,422);};
export function attachPrivateExternal(view,side,crosswalk,locale){
  need(obj(side)&&side.profile==='c1.private-external-display/1'&&side.publication_authorized===false&&side.canonical_admission===false&&side.local_identity_resolution===false,'Profil externe privé requis.');
  need(langs.includes(locale)&&Array.isArray(side.locales)&&side.locales.includes(locale)&&side.namespace_id===view.source.namespace_id&&side.graph_id===view.source.graph_id,'Périmètre externe incompatible.');
  for(const k of ['graph','registry','crosswalk','catalog'])need(side.hashes?.[k]===view.source[k+'_sha256'],'Empreinte native modifiée.');
  need(obj(side.references)&&obj(side.observations)&&Array.isArray(crosswalk.mappings),'Inventaire externe invalide.');
  const index=new Map();
  for(const m of crosswalk.mappings){
    if(m.local_ref?.namespace_id!==side.namespace_id||m.external_ref?.system!=='wikidata'||!['candidate','accepted'].includes(m.status)||m.relation!=='exactMatch')continue;
    const id=m.local_ref.id;
    need(!index.has(id),'Références externes ambiguës.');index.set(id,m);
  }
  const seen=new Set();let selected=0, missing=0;
  const presentation=view.presentation.map(p=>{
    const m=Object.hasOwn(side.references,p.semantic_id)?side.references[p.semantic_id]:null;
    if(!m){need(!index.has(p.semantic_id),'Référence admissible absente du fichier externe.');return p;}
    const raw=index.get(p.semantic_id); const q=m.external_id;
    need(raw&&raw.mapping_id===m.mapping_id&&raw.status===m.mapping_status&&raw.relation===m.relation&&raw.external_ref.id===q&& (p.kind==='entity'?/^Q[1-9][0-9]*$/:/^P[1-9][0-9]*$/).test(q),'Référence externe non attestée dans le crosswalk.');
    const o=side.observations[q]?.[locale];need(obj(o),'Observation externe manquante.');
    let observation;
    if(statuses.has(o.status)){
      need(!Object.hasOwn(o,'term'),'Terme inattendu sur observation manquante.');missing++;observation={status:o.status};
    }else{
      const exact=direct.has(o.source)&&o.status===o.source+'|EXACT'&&o.locale===locale&&o.italic===false;
      const fallback=o.source==='V6_DISPLAY_FALLBACK'&&o.status===o.source+'|FALLBACK'&&o.locale==='en'&&locale!=='en'&&o.italic===true;
      need((exact||fallback)&&typeof o.term==='string'&&o.term.trim(),'Terme externe invalide.');selected++;observation={status:o.status,term:o.term,locale:o.locale,source:o.source,italic:o.italic};
    }
    seen.add(p.semantic_id);
    return {...p,external_observation:{scope:'EXTERNAL_REFERENCE_ONLY',publication_authorized:false,canonical_admission:false,external_id:q,mapping_id:m.mapping_id,mapping_status:m.mapping_status,relation:m.relation,...observation}};
  });
  need(seen.size===Object.keys(side.references).length,'Identités externes hors graphe.');
  return {...view,presentation,external_requested_locale:locale,external_observation_counts:{selected,missing},publication_authorized:false};
}
