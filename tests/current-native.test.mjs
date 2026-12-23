import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {projectCurrentGraph} from '../server/integrations/current-native.mjs';
import {currentUI} from '../src/lib/current-ui.mjs';
const site=process.env.KONSTELLATION_CURRENT_TEST_SITE;
const langs=['fr','en','es','it','fi','de'];
const h='sha256:'+'a'.repeat(64);
const graph={schema_version:'11.0',artifact_type:'kristal_semantic_graph',namespace_id:'urn:fixture',graph_id:'g',entities:['KQ1','KQ2','KQ3'],properties:['KP1'],sources:['KS1'],assertions:[{id:'KA1',subject:'KQ1',predicate:'KP1',object:{kind:'entity',id:'KQ2'},sources:['KS1']},{id:'KA2',subject:'KQ2',predicate:'KP1',object:{kind:'entity',id:'KQ3'},sources:[]},{id:'KA3',subject:'KQ1',predicate:'KP1',object:{kind:'literal',datatype:'integer',value:9007199254740992},sources:[]}]};
const bundle={nodes:graph.entities.map(id=>({id,kind:'notion',label:id})),edges:[{from:'KQ1',to:'KQ2',assertion_id:'KA1',relation:'KP1'}],relation_labels:{}};
const row={namespace_id:graph.namespace_id,graph_id:'g',revision:'a'.repeat(40),state_ref:'urn:fixture',surface_digest:h,artifacts:[{sha256:h}],assertions:3};
async function modules(){
 const mods={};for(const [k,p] of Object.entries({native:'semantic-display.mjs',r6:'r6-reader.mjs',ui:'ui-languages.mjs',policy:'r6-policy.mjs'}))mods[k]=await import(pathToFileURL(path.join(site,p)).href);return mods;
}
test('six locales, exact identities, fallback and typed representations not named',{skip:!site},async()=>{
 assert(site,'Set test site to the existing sealed owner modules');
 const mods=await modules();
 for(const l of langs){
   const p={provider:'dik',source_refs:[h],review_status:'candidate'};
   const proof=new Map([['KQ3',{mode:'STRUCTURED',status:'STRUCTURED_VALUE'}]]);
   const d={nodes:new Map([['KQ1',{label:'title '+l,provenance:p}],['KQ2',{label:'English name',englishFallback:l!=='en',provenance:p}]]),relations:new Map([['KP1',{label:'relation '+l,provenance:p}]]),proof,effectiveNodes:new Map(),effectiveRelations:new Map()};
   const pack=projectCurrentGraph(graph,bundle,row,l,d,mods,'title '+l);
   assert.equal(pack.integration.adapter,'current-native-graph-explorer');assert.equal(pack.integration.c1.entrypoint.id,'KQ1');assert.equal(pack.integration.c1.omitted,1);
   assert.deepEqual(pack.assertions.map(a=>a.c1NativeAssertion),graph.assertions.slice(0,2));
   assert.equal(pack.entities[1].label,l==='en'?'English name':'English name [EN]');
   assert.equal(pack.entities[2].c1Presentation.selected,null);
   assert.equal(pack.entities[0].c1Presentation.selected.locale,l);
   assert.equal(pack.integration.c1.publication_authorized,false);
   assert.equal(pack.description,currentUI(l).description);
   assert.throws(()=>projectCurrentGraph(graph,{...bundle,edges:[{...bundle.edges[0],to:'KQ3'}]},row,l,d,mods,'x'));
 }
});
