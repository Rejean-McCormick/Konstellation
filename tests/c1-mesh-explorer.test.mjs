import test from 'node:test';
import assert from 'node:assert/strict';
import {meshContext,requireMeshContext,meshEntry,meshSearch,meshWindow,meshTotals,MESH_WINDOW} from '../server/integrations/c1-mesh-explorer.mjs';
export function meshFixture(){
  const row=(id,kind,term)=>({semantic_id:id,kind,lexical:{status:'missing'},external_observation:{scope:'EXTERNAL_REFERENCE_ONLY',external_id:id.slice(1),mapping_status:'candidate',mapping_id:'m:'+id,relation:'exactMatch',canonical_admission:false,publication_authorized:false,...(term?{term,locale:'fr',source:'V6_DIRECT',status:'V6_DIRECT|EXACT'}:{status:'NO_PREFERRED_LABEL'})}});
  const presentation=[row('KQ1','entity','Centre'),...Array.from({length:55},(_,i)=>row('KQ'+(i+2),'entity',i===54?'Dernier voisin':'Voisin '+(i+2))),row('KQ57','entity','Isolé'),row('KQ58','entity',null),row('KP1','property','relation'),row('KP2','property','date')];
  const assertions=Array.from({length:55},(_,i)=>({id:'KA'+(i+1),subject:i%2?'KQ1':'KQ'+(i+2),predicate:'KP1',object:{kind:'entity',id:i%2?'KQ'+(i+2):'KQ1'},sources:['KS10'],qualifiers:[{predicate:'KP2',object:{kind:'entity',id:'KQ58'}}]}));
  assertions.push({id:'KA56',subject:'KQ1',predicate:'KP2',object:{kind:'literal',datatype:'string',value:'KQ2'},sources:['KS2']});
  return {profile:'kristal.integration.read-view/v11.0-draft.1',derived_only:true,requested_locale:'en',external_requested_locale:'fr',publication_authorized:false,source:{namespace_id:'test:mesh',graph_id:'g',framework_version:'11.0.0-draft.4',...Object.fromEntries(['graph','registry','crosswalk','catalog'].map(k=>[k+'_sha256','1'.repeat(64)]))},presentation,assertions,coverage_counts:{direct:0,fallback:0,missing:presentation.length},external_observation_counts:{selected:presentation.length-1,missing:1}};
}
test('MESH search covers whole inventory, exact matches first, stable pages, missing IDs only by explicit identity',()=>{
 const v=meshFixture();assert.equal(meshSearch(v,'Dernier voisin').entities[0].id,'KQ56');assert.equal(meshSearch(v,'Q58').entities[0].id,'KQ58');assert.equal(meshSearch(v,'isolé').entities[0].id,'KQ57');
 const all=[0,24,48].flatMap(o=>meshSearch(v,'voisin',o).entities);assert.equal(all.length,55);assert.equal(new Set(all.map(e=>e.id)).size,55);assert.equal(meshEntry(v,'Centre').id,'KQ1');assert.equal(meshTotals(v).assertions,56);
});
test('bounded historical projections preserve all raw assertions, directions, qualifiers and stable source and missing labels',()=>{
 const v=meshFixture(),before=JSON.stringify(v);const windows=[0,24,48].map(o=>meshWindow(v,'KQ1',o));assert.deepEqual(windows.map(w=>w.pack.assertions.length),[24,24,8]);assert(windows.every(w=>w.page.total===56));
 const raw=windows.flatMap(w=>w.pack.assertions.map(a=>a.c1NativeAssertion));assert.deepEqual(raw,v.assertions);assert.equal(JSON.stringify(v),before);assert.equal(windows[0].pack.sources[0].title,windows[1].pack.sources[0].title);assert.equal(windows[0].pack.entities.find(e=>e.id==='KQ58').label,windows[2].pack.entities.find(e=>e.id==='KQ58').label);assert.equal(windows[0].pack.integration.c1.publication_authorized,false);assert.equal(windows[0].pack.entities.find(e=>e.id==='KQ1').c1Presentation.external_observation.mapping_status,'candidate');
});
test('isolated identities do not gain synthetic edges, invalid offsets and contexts refused',()=>{
 const v=meshFixture();assert.equal(meshWindow(v,'KQ57').pack,null);assert.equal(meshWindow(v,'KQ57').page.total,0);assert.throws(()=>meshWindow(v,'Q1'));assert.throws(()=>meshWindow(v,'KQ1',1));assert.throws(()=>meshWindow(v,'KQ1',72));assert.throws(()=>meshSearch(v,'x'.repeat(161)));assert.throws(()=>meshSearch(v,'x',-24));
 const c=meshContext(v,'a'.repeat(64),['local-user',['public']]);requireMeshContext(c,c);assert.throws(()=>requireMeshContext({...c,datasetRef:'changed'},c));assert.throws(()=>requireMeshContext(c,meshContext(v,'b'.repeat(64),['local-user',['public']])));assert.throws(()=>meshContext({...v,publication_authorized:true},'a'.repeat(64),'local-user'));assert.equal(MESH_WINDOW,24);
});
