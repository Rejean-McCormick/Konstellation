import {test} from 'node:test';
import assert from 'node:assert/strict';
import {c1EntryPoint,c1DirectCandidates} from '../server/navigation/c1-entry-neighbors.mjs';
const e=(id,term)=>({id,label:term||'Entity (no label)',c1Presentation:{selected:term?{term}:null}});
const entities=[e('KQ1','unconnected'),e('KQ2','agriculture'),e('KQ3','soil'),e('KQ4','water'),e('KQ5',null)];
const a=(id,subject,value,kind='entity')=>({id,subject,value,relation:kind==='entity'?'KP1':'KP2',sourceRefs:['KS1'],c1NativeAssertion:{object:{kind}}});
const assertions=[a('KA1','KQ2','KQ3'),a('KA2','KQ4','KQ2'),a('KA3','KQ2','KQ5'),a('KA4','KQ2','KQ2'),a('KA5','KQ3','KQ1','literal'),a('KA6','KQ2','KQ3')];
test('entry point uses actual distinct neighbors, not identifiers, and title when connected',()=>{assert.equal(c1EntryPoint(entities,assertions,'agriculture').id,'KQ2');assert.equal(c1EntryPoint(entities,assertions,'unknown').id,'KQ2');assert.equal(c1EntryPoint(entities,assertions,'agriculture').neighbors,3);assert.equal(c1EntryPoint(entities,assertions,'unconnected').id,'KQ2');assert.equal(c1EntryPoint(entities,[],'agriculture'),null);});
test('direct candidates preserve directions, provenance and authorization, deduplicate neighbors',()=>{
 const engine={entities:new Map(entities.map(x=>[x.id,x])),relations:new Map([['KP1',{valueKind:'entity',label:{fr:'related'}}],['KP2',{valueKind:'string',label:{fr:'literal'}}]])};
 const index={state:{entityIds:new Set(['KQ1','KQ2','KQ3','KQ4'])},entityEdges:new Map([['KQ2',[{assertion:assertions[0],value:'KQ3',direction:'outgoing'},{assertion:assertions[1],value:'KQ4',direction:'incoming'},{assertion:assertions[2],value:'KQ5',direction:'outgoing'},{assertion:assertions[3],value:'KQ2',direction:'outgoing'},{assertion:assertions[5],value:'KQ3',direction:'outgoing'},{assertion:assertions[4],value:'KQ1',direction:'outgoing'}]]])};
 const c=c1DirectCandidates(engine,index,'KQ2');assert.deepEqual(c.map(x=>x.target.focus.id),['KQ3','KQ4']);assert.deepEqual(c[0].evidence.assertionRefs,['KA1','KA6']);assert.deepEqual(c[0].evidence.sourceRefs,['KS1']);assert.deepEqual(c[0].relationships,[{label:'related',direction:'outgoing',assertionCount:2}]);assert.equal(c[1].relationships[0].direction,'incoming');
});
