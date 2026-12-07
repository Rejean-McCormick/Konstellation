import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectC1Explorer} from '../server/integrations/c1-explorer-projection.mjs';
import {StructuralProfiler} from '../server/navigation/profiler.mjs';
import {buildNavigationPlan} from '../server/navigation/planner.mjs';
export function fixture(){
  const entry=(id,kind,term,locale='fr')=>({semantic_id:id,kind,lexical:{status:'missing'},external_observation:{scope:'EXTERNAL_REFERENCE_ONLY',external_id:id.slice(1),mapping_status:'candidate',relation:'exactMatch',term,locale,source:locale==='fr'?'V6_DIRECT':'V6_DISPLAY_FALLBACK',publication_authorized:false,canonical_admission:false}});
  return {profile:'kristal.integration.read-view/v11.0-draft.1',derived_only:true,read_only:true,publication_authorized:false,access_profile:'local-explicit-only',requested_locale:'en',external_requested_locale:'fr',source:{namespace_id:'test:agriculture',graph_id:'g',framework_version:'11.0.0-draft.4',...Object.fromEntries(['graph','registry','crosswalk','catalog'].map(k=>[k+'_sha256','1'.repeat(64)]))},presentation:[entry('KQ1','entity','irrigation'),entry('KQ2','entity','micro-irrigation','en'),entry('KP1','property','nature de l’élément'),entry('KP2','property','date')],coverage_counts:{direct:0,fallback:0,missing:4},external_observation_counts:{selected:4,missing:0},assertions:[{id:'KA1',subject:'KQ2',predicate:'KP1',object:{kind:'entity',id:'KQ1'},sources:['KS1'],qualifiers:[{predicate:'KP2',object:{kind:'literal',datatype:'date',value:'2020-01-01'}}]},{id:'KA2',subject:'KQ1',predicate:'KP1',object:{kind:'literal',datatype:'string',value:'observed'},sources:[]}]};
}
test('projection preserves native IDs, raw assertions, qualifiers and direction; no promotion',()=>{
 const v=fixture(),before=JSON.stringify(v),p=projectC1Explorer(v,'fr','Agriculture');
 assert.equal(JSON.stringify(v),before);assert.equal(p.entities.length,2);assert.equal(p.assertions.length,2);assert.deepEqual(p.assertions.map(a=>a.c1NativeAssertion),v.assertions);assert.deepEqual(p.assertions[0].sourceRefs,['KS1']);assert.equal(p.assertions[0].subject,'KQ2');assert.equal(p.assertions[0].value,'KQ1');assert.equal(p.assertions[0].status,'unspecified');assert.equal(p.assertions[0].validationStatus,'not_evaluated');assert.equal(p.entities[0].c1Presentation.external_observation.mapping_status,'candidate');assert.equal(p.integration.c1.publication_authorized,false);assert.equal(p.integration.c1.canonical_admission,false);
});
test('mixed object types are separated in the derived registry only',()=>{
 const p=projectC1Explorer(fixture(),'fr','Agriculture');assert.deepEqual(p.registry.relations.map(r=>r.id),['KP1:entity','KP1:string']);assert.equal(p.assertions[1].originalPredicate,'KP1');assert.equal(p.assertions[1].value,'observed');assert.equal(p.entities[1].label,'micro-irrigation [EN]');assert.equal(p.assertions[0].qualifiers[0].object.value,'2020-01-01');
});
test('native direct term takes precedence; missing never invented',()=>{
 const v=fixture();v.presentation[0].lexical={status:'direct',term:'water management',effective_locale:'en',layer_id:'l'};v.requested_locale='en';v.external_requested_locale='en';v.presentation[0].external_observation.term='other';v.presentation[0].external_observation.locale='en';v.coverage_counts={direct:1,fallback:0,missing:3};delete v.presentation[1].external_observation.term;const p=projectC1Explorer(v,'en','Agriculture');assert.equal(p.entities[0].label,'water management');assert.equal(p.entities[1].label,'Entity 2 (no label)');assert.equal(p.entities[1].c1Presentation.selected,null);assert(p.entities[1].aliases.includes('KQ2'));assert.equal(p.entities[1].id,'KQ2');
});
test('rejects unverified profiles, wrong language and duplicates',()=>{
 const v=fixture();assert.throws(()=>projectC1Explorer({...v,publication_authorized:true},'fr','x'));assert.throws(()=>projectC1Explorer(v,'de','x'));assert.throws(()=>projectC1Explorer({...v,assertions:[...v.assertions,v.assertions[0]]},'fr','x'));assert.throws(()=>projectC1Explorer({...v,assertions:[{...v.assertions[0],object:{kind:'literal',datatype:'integer',value:9007199254740992}}]},'fr','x'));
});
test('existing structural profiler and planner consume projection without a new explorer',()=>{
 const p=projectC1Explorer(fixture(),'fr','Agriculture');const profiler=new StructuralProfiler(p);const plan=buildNavigationPlan({profiler,query:{selection:{entityType:'kristal_entity'}},lens:{id:'type:kristal_entity',label:{fr:'Entités'}}});assert(plan.views.some(v=>v.id==='catalogue'));assert(plan.views.some(v=>v.id==='constellation'));
});

test('missing terms and source references are presentation-only, stable and localized',()=>{
 const v=fixture();v.presentation[0].external_observation.term='KQ1';delete v.presentation[2].external_observation.term;
 v.assertions[0].sources=['KS90','KS10'];
 const p=projectC1Explorer(v,'fr','Agriculture');
 assert.equal(p.entities[0].label,'Entité 1 (sans libellé)');assert.equal(p.entities[0].c1Presentation.selected,null);
 assert.equal(p.entities[0].c1Presentation.external_observation.term,'KQ1');
 assert.equal(p.registry.relations[0].label.fr,'Relation 1 (sans libellé) [entity]');
 assert.deepEqual(p.sources,[{id:'KS10',title:'Réf. source 1'},{id:'KS90',title:'Réf. source 2'}]);
 assert.deepEqual(p.assertions[0].sourceRefs,['KS90','KS10']);assert.deepEqual(p.assertions[0].c1NativeAssertion,v.assertions[0]);
 const es=fixture();es.external_requested_locale='es';es.presentation[0].external_observation.term='Q1';es.assertions[0].sources=['KS90','KS10'];
 const q=projectC1Explorer(es,'es','Agriculture');assert.equal(q.entities[0].label,'Entidad 1 (sin etiqueta)');assert.equal(q.sources[0].id,p.sources[0].id);assert.equal(q.sources[0].title,'Ref. fuente 1');
});
