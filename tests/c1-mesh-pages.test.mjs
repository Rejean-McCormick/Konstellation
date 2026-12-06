import test from 'node:test';
import assert from 'node:assert/strict';
import {meshPage,meshNeighborhood} from '../server/integrations/c1-mesh-pages.mjs';
import {v11MeshPage,v11View} from '../server/integrations/kristal-v11.mjs';
const entities=Array.from({length:220},(_,i)=>({kind:'entity',semantic_id:'KQ'+(i+1),lexical:{status:'missing'},external_observation:{term:'Entity '+(i+1),external_id:'Q'+(i+1),mapping_status:'candidate'}}));
const property={kind:'property',semantic_id:'KP1',lexical:{status:'missing'}};
const assertions=entities.slice(1).map((p,i)=>({id:'KA'+(i+1),subject:'KQ1',predicate:'KP1',object:{kind:'entity',id:p.semantic_id},sources:['KS1']}));
const view={source:{namespace_id:'n',graph_id:'g'},presentation:[...entities,property],assertions,coverage_counts:{missing:221},external_observation_counts:{selected:220,missing:1}};
test('page is bounded, reports full counts and leaves identity inventory intact',()=>{const a=meshPage(view,'mesh','',null),b=meshPage(view,'mesh','','100');assert.equal(a.presentation.length,100);assert.equal(b.presentation[0].semantic_id,'KQ101');assert.equal(a.totals.assertions,219);assert.equal(a.page.total,220);assert.equal(a.publication_authorized,false);assert.equal(a.canonical_admission,false);assert.equal(view.presentation.length,221);assert.equal(a.assertions,undefined);});
test('searches all entity rows by external term or KQ',()=>{assert.equal(meshPage(view,'mesh','Entity 220',null).presentation[0].semantic_id,'KQ220');assert.equal(meshPage(view,'mesh','KQ220',null).page.total,1);});
test('neighborhood paginates without deleting source references, incoming assertions preserved',()=>{const a=meshNeighborhood(view,'mesh','KQ1','100');assert.equal(a.page.total,219);assert.equal(a.assertions.length,100);assert.equal(a.assertions[0].id,'KA101');assert.deepEqual(a.assertions[0].sources,['KS1']);assert(a.presentation.some(p=>p.semantic_id==='KP1'));assert.equal(meshNeighborhood(view,'mesh','KQ220',null).assertions[0].subject,'KQ1');});
test('bad queries and hidden ids rejected',()=>{for(const offset of ['-1','1.5','x','1000000'])assert.throws(()=>meshPage(view,'mesh','',offset));assert.throws(()=>meshPage(view,'mesh','x'.repeat(161),null));assert.throws(()=>meshNeighborhood(view,'mesh','Q1',null));assert.throws(()=>meshNeighborhood(view,'mesh','KQ999',null));});
test('large full-view refused and page routes retain local access control',async()=>{const r={principals:new Set(['local-user']),datasets:[{id:'mesh-mesh-001',large:true,locales:['fr']}]};const p={id:'local-user'};assert.throws(()=>v11View(r,p,'local','mesh-mesh-001','fr'),e=>e.code==='V11_PAGED_REQUIRED');await assert.rejects(v11MeshPage(r,p,'public','mesh-mesh-001','fr','',null),e=>e.status===404);await assert.rejects(v11MeshPage(r,{id:'visitor'},'local','mesh-mesh-001','fr','',null),e=>e.status===403);await assert.rejects(v11MeshPage(r,p,'local','mesh-mesh-001','ja','',null),e=>e.status===404);});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
const digest=b=>createHash('sha256').update(b).digest('hex');
test('async validation cache reuses native view, keeps locale observations separate and refuses tampering',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'c1mesh-'));
  try{
    const write=(name,value)=>{const file=path.join(dir,name);fs.writeFileSync(file,JSON.stringify(value));return file;};
    const ns='n',g='g',mapping={local_ref:{namespace_id:ns,id:'KQ1'},external_ref:{system:'wikidata',id:'Q1'},mapping_id:'m',status:'candidate',relation:'exactMatch'};
    const inputs={graph:write('graph.json',{}),registry:write('registry.json',{}),crosswalk:write('cw.json',{mappings:[mapping]}),catalog:write('cat.json',{languages:[{tag:'en',layers:[]}]})};
    const hashes=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,digest(fs.readFileSync(v))]));
    const native={profile:'kristal.integration.read-view/v11.0-draft.1',derived_only:true,source:{namespace_id:ns,graph_id:g,framework_version:'11.0.0-draft.4',...Object.fromEntries(Object.entries(hashes).map(([k,v])=>[k+'_sha256',v]))},requested_locale:'en',coverage_counts:{direct:0,fallback:0,missing:1},presentation:[{kind:'entity',semantic_id:'KQ1',lexical:{status:'missing'}}],assertions:[]};
    const term=(locale,term)=>({status:'V6_DIRECT|EXACT',source:'V6_DIRECT',locale,term,italic:false});
    const side=write('side.json',{profile:'c1.private-external-display/1',publication_authorized:false,canonical_admission:false,local_identity_resolution:false,namespace_id:ns,graph_id:g,hashes,locales:['fr','en'],references:{KQ1:{external_id:'Q1',mapping_id:'m',mapping_status:'candidate',relation:'exactMatch'}},observations:{Q1:{fr:term('fr','bonjour'),en:term('en','hello')}}});
    const model=write('model.json',native), count=path.join(dir,'count'), script=path.join(dir,'fake.mjs');
    fs.writeFileSync(script,`import fs from 'node:fs';fs.appendFileSync(${JSON.stringify(count)},'x');console.log(fs.readFileSync(${JSON.stringify(model)},'utf8'));`);
    // Explicit synthetic stand-in for child output, NOT a Framework validation test.
    const ds={id:'mesh-mesh-001',large:true,locales:['fr','en'],inputs,external:{file:side,sha:digest(fs.readFileSync(side))},nativeLocales:{fr:'en',en:'en'}};
    const reader={principals:new Set(['local-user']),datasets:[ds],python:process.execPath,script,framework:dir};const p={id:'local-user'};
    const fetch=l=>v11MeshPage(reader,p,'local',ds.id,l,'',null);
    const fr=await fetch('fr'),en=await fetch('en');assert.equal(fr.presentation[0].external_observation.term,'bonjour');assert.equal(en.presentation[0].external_observation.term,'hello');assert.equal(fs.readFileSync(count,'utf8'),'x');
    fs.appendFileSync(side,' ');await assert.rejects(fetch('fr'),e=>e.code==='V11_VALIDATION_FAILED');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
