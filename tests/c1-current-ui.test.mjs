import {test} from 'node:test';
import assert from 'node:assert/strict';
import {c1UI,isEnglishFallback,lightOrigin,localeResume,verifiedResume} from '../src/lib/c1-ui.mjs';
const locales=['fr','en','es','it','fi','de'];
test('six localized UI notices; no candidate promotion',()=>{
 for(const l of locales){const w=c1UI(l); for(const k of ['heading','text','policy','policyDescription','corpus','federation','historical','disabled'])assert(w[k]);assert(w.capabilities.network);if(l!=='en')assert.notEqual(w.policy,c1UI('en').policy);}
});
test('observed markers, not guesses from words',()=>{
 assert(isEnglishFallback('urban nature [EN]','fr')); assert(isEnglishFallback('urban nature [EN] [entity]','fi'));
 assert(!isEnglishFallback('urban nature','en'));assert(!isEnglishFallback('urban nature [EN]','en'));assert(!isEnglishFallback('guerrilla gardening','fr'));assert(!isEnglishFallback('Organopónicos','fr'));
});
test('only explicitly configured loopback destination',()=>{
 assert.equal(lightOrigin('http://127.0.0.1:65356/'),'http://127.0.0.1:65356/');
 for(const x of [undefined,'https://127.0.0.1:65356/','http://localhost:65356/','http://127.0.0.1:99999/','http://127.0.0.1:65356/private','http://127.0.0.1:65356/@evil.test','http://example.com/'])assert.equal(lightOrigin(x),null);
});
test('local language switch validates exact dataset, graph, identity and language',()=>{
 const a={dataset:'agriculture',id:'KQ2327738',locale:'fr',graph:'a'.repeat(64)};
 const available=[{id:'agriculture',available:true}];
 const boot={c1Private:true,kristal:a.dataset,c1:{source:{graph_sha256:a.graph},locale:a.locale,publication_authorized:false,canonical_admission:false},entities:[{id:a.id}]};
 assert(localeResume(a,'fr',available));assert(!localeResume(a,'it',available));assert(!localeResume(a,'fr',[]));assert(verifiedResume(a,boot));
 assert(!verifiedResume({...a,graph:'b'.repeat(64)},boot));assert(!verifiedResume({...a,id:'KQ1'},boot));assert(!verifiedResume({...a,locale:'it'},boot));assert(!verifiedResume(a,{...boot,c1Private:false}));assert(!verifiedResume(a,{...boot,c1:{...boot.c1,publication_authorized:true}}));
});
