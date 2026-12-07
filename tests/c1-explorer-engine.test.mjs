import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './c1-explorer-projection.test.mjs';
import {projectC1Explorer} from '../server/integrations/c1-explorer-projection.mjs';
import {Engine} from '../server/engine.mjs';
import {createServer,loadLenses} from '../server/index.mjs';
import {loadConfig} from '../server/config.mjs';
test('historical engine runs query, facets, entity detail and constellation on private projection',()=>{
 const engine=new Engine(projectC1Explorer(fixture(),'fr','Agriculture'));const lenses=loadLenses(engine,false),boot=engine.bootstrap(lenses),q={schemaVersion:'0.2',context:boot.context,selection:{entityType:'kristal_entity',filters:[],links:[]},order:'entity_id_asc',pageSize:24};
 assert.equal(engine.query(q).total.value,2);assert.equal(engine.facets(q,['KP1:entity'])['KP1:entity'].present,1);assert.equal(engine.entity('KQ1',q.context).assertions.length,2);assert.equal(engine.evidence(['KA1'],q.context)[0].payload.c1NativeAssertion.id,'KA1');
 const plan=engine.navigationPlan({query:q,lensRef:lenses[0].id,selectedEntityId:'KQ1'},lenses);assert(plan.views.some(v=>v.id==='constellation'));
 const c=engine.constellation({focus:{kind:'entity',id:'KQ1'},context:q.context,lensRef:lenses[0].id,limit:8},lenses);assert(c.satellites.length>0);assert.equal(c.center.label,'irrigation');
 const direct=engine.constellation({focus:{kind:'entity',id:'KQ1'},context:q.context,lensRef:lenses[0].id,limit:8,c1Neighbors:true},lenses);
 assert.equal(direct.satellites.length,1);assert.equal(direct.satellites[0].target.focus.id,'KQ2');assert.equal(direct.satellites[0].relationships[0].direction,'incoming');assert.equal(direct.satellites[0].evidence.assertionCount,1);assert.equal(boot.entities.find(e=>e.id===engine.pack.integration.c1.entrypoint.id).id,'KQ1');
});
test('private mode denies LAN and unauthorized principals before reading sources',async t=>{
 const engine=new Engine(projectC1Explorer(fixture(),'fr','Agriculture'));
 const reader={principals:new Set(['allowed']),datasets:[{id:'agriculture',title:'Agriculture',locales:['fr'],external:{}}]};
 assert.throws(()=>createServer({engine,c1Explorer:true,v11Reader:reader,config:loadConfig({HOST:'0.0.0.0'})}),{code:'INVALID_CONFIG'});
 const server=createServer({engine,c1Explorer:true,v11Reader:reader,config:loadConfig({HOST:'127.0.0.1',KONSTELLATION_LOCAL_PRINCIPAL:'denied'})});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const base='http://127.0.0.1:'+server.address().port;for(const p of ['/api/kristals','/api/bootstrap'])assert.equal((await fetch(base+p)).status,403);
 for(const p of ['/api/c1/reference','/api/c1/reference-targets'])assert.equal((await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,403);
});
