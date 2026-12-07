import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewWithoutCenter,splitObservedLabel} from '../src/lib/constellation/c1-display.mjs';
const n=(id,label='same',groupId=null)=>({label,target:{focus:{kind:'entity',id},groupId},evidence:{assertionRefs:['KA1']}});
test('hover preview omits already visible center by identity, preserves real reverse evidence and other nodes',()=>{
 const center={focus:{kind:'entity',id:'KQ1'},groupId:null};
 const nodes=[n('KQ1'),n('KQ2'),n('KQ3'),n('KQ1','group','sources')];const before=JSON.stringify(nodes);
 assert.deepEqual(previewWithoutCenter(nodes,center),nodes.slice(1));assert.equal(JSON.stringify(nodes),before);
 assert.equal(previewWithoutCenter(nodes,null),nodes);
 assert.equal(previewWithoutCenter(nodes,{...center,groupId:'sources'}),nodes);
 assert.deepEqual(previewWithoutCenter([nodes[0]],center),[]);
});
test('declared fallback language remains visible even on truncated graph labels',()=>{
 for(const max of [13,15,18,19])for(const suffix of ['[EN]','[FR]','[FR-CA]']){
  const lines=splitObservedLabel('Dictionnaire très long des sciences naturelles '+suffix,max);
  assert(lines.at(-1).endsWith(suffix));assert(lines.length<=2);assert(lines.every(x=>x.length<=max+5));
 }
 assert.deepEqual(splitObservedLabel('agricultura',19),['agricultura']);
 assert.deepEqual(splitObservedLabel('irrigation [EN]',19),['irrigation [EN]']);
});
