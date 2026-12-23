import {test} from 'node:test';
import assert from 'node:assert/strict';
import {c1EntryPoint,c1NeighborFacets,c1DirectCandidates,c1Page} from '../server/navigation/c1-entry-neighbors.mjs';
test('authorization, all pages, directional and predicate filters',()=>{
 const ids=Array.from({length:33},(_,i)=>'KQ'+(i+2));
 const center='KQ1', engine={entities:new Map([center,...ids].map(id=>[id,{id,label:id}])),relations:new Map([['p',{valueKind:'entity',label:{fr:'relation p'}}],['q',{valueKind:'entity',label:{fr:'relation q'}}],['literal',{valueKind:'string',label:{fr:'not entity'}}]])};
 const edges=ids.map((id,i)=>({assertion:{id:'KA'+(i+1),relation:i%2?'q':'p'},value:id,direction:i%2?'incoming':'outgoing'}));
 edges.push({assertion:{id:'KA100',relation:'literal'},value:ids[0],direction:'incoming'});
 const index={state:{entityIds:new Set([center,...ids.slice(0,32)])},entityEdges:new Map([[center,edges]])};
 assert.deepEqual(c1NeighborFacets(engine,index,center).map(r=>r.id),['p','q']);
 assert.equal(c1EntryPoint([{id:'KQ1'},{id:'KQ2'}],[{subject:'KQ1',value:'KQ2',c1NativeAssertion:{object:{kind:'entity'}}}],'unavailable').id,'KQ1');
 const all=c1DirectCandidates(engine,index,center),seen=new Set();
 for(let i=0;i<32;i+=8){const p=c1Page(all,i,8);assert.equal(p.total,32);for(const x of p.items){assert(!seen.has(x.id));seen.add(x.id);}}
 assert.equal(seen.size,32);
 assert.equal(c1Page(all,1000,8).offset,24);
 assert.equal(c1DirectCandidates(engine,index,center,{relationId:'q',direction:'incoming'}).length,16);
 assert.equal(c1DirectCandidates(engine,index,center,{relationId:'q',direction:'outgoing'}).length,0);
 assert(!all.some(x=>x.target.focus.id===ids.at(-1)));
});
test('Engine validates private paged response and rejects inaccessible predicate',async()=>{
function fixture(){
  const entry=(id,kind,term,locale='fr')=>({semantic_id:id,kind,lexical:{status:'missing'},external_observation:{scope:'EXTERNAL_REFERENCE_ONLY',external_id:id.slice(1),mapping_status:'candidate',relation:'exactMatch',term,locale,source:locale==='fr'?'V6_DIRECT':'V6_DISPLAY_FALLBACK',publication_authorized:false,canonical_admission:false}});
  return {profile:'kristal.integration.read-view/v11.0-draft.1',derived_only:true,read_only:true,publication_authorized:false,access_profile:'local-explicit-only',requested_locale:'en',external_requested_locale:'fr',source:{namespace_id:'test:agriculture',graph_id:'g',framework_version:'11.0.0-draft.4',...Object.fromEntries(['graph','registry','crosswalk','catalog'].map(k=>[k+'_sha256','1'.repeat(64)]))},presentation:[entry('KQ1','entity','irrigation'),entry('KQ2','entity','micro-irrigation','en'),entry('KP1','property','nature de l’élément'),entry('KP2','property','date')],coverage_counts:{direct:0,fallback:0,missing:4},external_observation_counts:{selected:4,missing:0},assertions:[{id:'KA1',subject:'KQ2',predicate:'KP1',object:{kind:'entity',id:'KQ1'},sources:['KS1'],qualifiers:[{predicate:'KP2',object:{kind:'literal',datatype:'date',value:'2020-01-01'}}]},{id:'KA2',subject:'KQ1',predicate:'KP1',object:{kind:'literal',datatype:'string',value:'observed'},sources:[]}]};
}

 const {projectC1Explorer}=await import('../server/integrations/c1-explorer-projection.mjs');
 const {Engine}=await import('../server/engine.mjs');
 const {loadLenses}=await import('../server/index.mjs');
 const engine=new Engine(projectC1Explorer(fixture(),'fr','Agriculture'));
 const lenses=loadLenses(engine,false),boot=engine.bootstrap(lenses);
 const req={focus:{kind:'entity',id:'KQ1'},context:boot.context,lensRef:lenses[0].id,limit:8,c1Neighbors:true,neighborOffset:0,neighborRelation:'KP1:entity',neighborDirection:'incoming'};
 const page=engine.constellation(req,lenses);
 assert.equal(page.neighborPage.total,1);
 assert.equal(page.satellites[0].target.focus.id,'KQ2');
 assert.equal(engine.constellation({...req,neighborDirection:'outgoing'},lenses).neighborPage.total,0);
 assert.throws(()=>engine.constellation({...req,neighborRelation:'KP9:entity'},lenses));
 assert.throws(()=>engine.constellation({...req,c1Neighbors:false},lenses));
});
