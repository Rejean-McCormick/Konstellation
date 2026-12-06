import test from 'node:test';
import assert from 'node:assert/strict';
import { LOCALES,words,display,searchEntries,neighborhood,previewEdges } from '../src/lib/c1-v11-navigation.mjs';
const x={kind:'entity',semantic_id:'KQ1',lexical:{status:'missing'},external_observation:{term:'irrigazione',locale:'it',source:'V6_DIRECT',italic:false,mapping_status:'candidate',external_id:'Q1'}};
const y={kind:'entity',semantic_id:'KQ2',lexical:{status:'direct',term:'native'},external_observation:{term:'English',locale:'en',source:'V6_DISPLAY_FALLBACK',italic:true,external_id:'Q2'}};
const a=(id,subject,predicate,object)=>({id,subject,predicate,object,sources:['KS1']});
const data=[a('a','KQ1','KP1',{kind:'entity',id:'KQ2'}),a('b','KQ3','KP2',{kind:'entity',id:'KQ1'}),a('c','KQ1','KP3',{kind:'literal',value:42}),a('d','KQ4','KP4',{kind:'entity',id:'KQ5'})];
test('all six UI languages have every key',()=>{for(const l of LOCALES){assert.equal(Object.keys(words(l)).length,Object.keys(words('fr')).length);assert(Object.values(words(l)).every(v=>typeof v==='string'&&v.length));}});
test('external selected term keeps source; does not mutate native identity',()=>{const old=structuredClone(x);assert.deepEqual(display(x),{term:'irrigazione',locale:'it',source:'V6_DIRECT',fallback:false});assert.deepEqual(x,old);});
test('fallback keeps language marker, missing identity is not invented',()=>{assert.equal(display(y).fallback,true);assert.equal(display(y).locale,'en');assert.equal(display({semantic_id:'KQ3',lexical:{status:'missing'}}).term,'KQ3');assert.equal(display(undefined,'KP42').term,'KP42');});
test('native term remains available when no external term selected',()=>assert.equal(display({semantic_id:'KQ3',lexical:{term:'natif',status:'direct'},external_observation:{status:'NO_PREFERRED_LABEL'}}).term,'natif'));
test('R7 source is preserved rather than called Wikidata preferred',()=>assert.equal(display({external_observation:{term:'terme',source:'R7_INTERNAL_ATTESTED_TERM_NOT_PREFERRED_LABEL',locale:'fr'}}).source,'R7_INTERNAL_ATTESTED_TERM_NOT_PREFERRED_LABEL'));
test('search includes all matching entities and excludes properties',()=>{assert.deepEqual(searchEntries([x,y,{kind:'property',semantic_id:'KP1',lexical:{term:'irrigazione'}}],'IRRIGAZIONE'),[x]);assert.deepEqual(searchEntries([x,y],'Q2'),[y]);assert.equal(searchEntries(Array.from({length:300},(_,i)=>({...x,semantic_id:'KQ'+(i+1)})),'').length,300);});
test('neighbor edges are directed and exclude unrelated and literal edges without deleting assertions',()=>{const old=structuredClone(data);assert.equal(neighborhood(data,'KQ1').length,3);assert.deepEqual(previewEdges(data,'KQ1'),[{id:'a',predicate:'KP1',target:'KQ2',direction:'out'},{id:'b',predicate:'KP2',target:'KQ3',direction:'in'}]);assert.deepEqual(data,old);});
test('preview bounded independently of full assertion list',()=>{const d=Array.from({length:20},(_,i)=>a(String(i),'KQ1','KP1',{kind:'entity',id:'KQ'+(i+2)}));assert.equal(previewEdges(d,'KQ1').length,8);assert.equal(neighborhood(d,'KQ1').length,20);});

test('native effective_locale is used for fallback even if the native view used another locale',()=>{const p={semantic_id:'KQ3',lexical:{status:'direct',term:'native',effective_locale:'en'}};assert.deepEqual(display(p,'','it'),{term:'native',locale:'en',source:'native',fallback:true});assert.equal(display(p,'','en').fallback,false);});
