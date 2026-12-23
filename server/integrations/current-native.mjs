// Private current native reader. Git blobs remain authoritative; Light supplies
// only already verified display resources and owner-contract observations.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {projectExplorerGraph,C1_LOCALES} from './c1-explorer-projection.mjs';
import {currentUI} from '../../src/lib/current-ui.mjs';
import {fail} from '../errors.mjs';
const SHA=/^sha256:[a-f0-9]{64}$/,OID=/^[a-f0-9]{40}$/,SLUG=/^[a-z0-9][a-z0-9-]{0,99}$/;
const sha=b=>'sha256:'+createHash('sha256').update(b).digest('hex');
const need=(x,m)=>{if(!x)fail('CURRENT_NATIVE_REFUSED',m,422);};
function checked(p){
 need(path.isAbsolute(p),'Absolute owner path required');
 const real=fs.realpathSync(p),norm=x=>process.platform==='win32'?x.toLowerCase():x;
 need(norm(real)===norm(path.resolve(p)),'Linked owner path refused');return real;
}
function rel(s){need(typeof s==='string'&&s.split('/').every(x=>x&&x!=='.'&&x!=='..'&&!/[\\:\x00<>|"?*]/.test(x)&&!/[ .]$/.test(x)),'Unsafe resource path');return s;}
const parse=b=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
function verified(p,d){const b=fs.readFileSync(checked(p));need(d&&Number.isSafeInteger(d.bytes)&&b.length===d.bytes&&sha(b)===d.sha256,'Resource seal mismatch');return b;}
const gitEnv=()=>Object.fromEntries(Object.entries({...process.env,GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1'}).filter(([k])=>!k.startsWith('GIT_CONFIG_')&&!['GIT_DIR','GIT_WORK_TREE','GIT_COMMON_DIR','GIT_INDEX_FILE','GIT_OBJECT_DIRECTORY','GIT_ALTERNATE_OBJECT_DIRECTORIES','GIT_NAMESPACE'].includes(k)));
function readBlob(root,row,d){
 need(OID.test(d.oid)&&SHA.test(d.sha256)&&Number.isSafeInteger(d.bytes)&&d.bytes>0&&d.bytes<=128*1024**2,'Invalid Git descriptor');
 const repo=checked(path.join(root,row.host));
 // Verify the recorded path at the exact immutable commit, not current files.
 const full='kristals/'+row.id+'/'+rel(d.path);
 const line=execFileSync('git',['-C',repo,'ls-tree','-z',row.revision,'--',full],{env:gitEnv(),timeout:30000,maxBuffer:65536}).toString('utf8');
 need(line==='100644 blob '+d.oid+'\t'+full+'\0'||line==='100755 blob '+d.oid+'\t'+full+'\0','Git path/commit binding mismatch');
 const b=execFileSync('git',['-C',repo,'cat-file','blob',d.oid],{env:gitEnv(),timeout:90000,maxBuffer:d.bytes+1024});
 need(b.length===d.bytes&&sha(b)===d.sha256&&createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')===d.oid,'Git blob seal mismatch');return b;
}
const unique=(arr,re)=>Array.isArray(arr)&&arr.every(x=>typeof x==='string'&&re.test(x))&&new Set(arr).size===arr.length;
function bound(row,b){return ['slug','revision','state_ref','surface_digest'].every(k=>b[k]===row[k]);}
// No fabricated C1 envelope. Normalize the real native graph with the existing
// Explorer projector, retaining original assertion/qualifier/source identities.
export function projectCurrentGraph(g,bundle,row,locale,display,mods,title){
 const {native,r6,ui,policy}=mods; const copy=currentUI(locale);
 need(g.schema_version==='11.0'&&g.artifact_type==='kristal_semantic_graph'&&g.namespace_id===row.namespace_id&&g.graph_id===row.graph_id&&unique(g.entities,/^KQ[1-9]\d*$/)&&unique(g.properties,/^KP[1-9]\d*$/)&&unique(g.sources,/^KS[1-9]\d*$/)&&Array.isArray(g.assertions)&&g.assertions.length===row.assertions,'Native graph contract mismatch');
 need(g.entities.length+g.properties.length<=50000&&g.assertions.length<=100000,'Native graph exceeds Explorer budget');
 const es=new Set(g.entities),ps=new Set(g.properties),ids=new Set(),nodes=new Map(bundle.nodes.map(n=>[n.id,n]));
 need(g.entities.every(id=>nodes.get(id)?.kind==='notion')&&bundle.nodes.filter(n=>n.kind==='notion').length===es.size,'Presentation identities differ');
 const original=n=>n?.label&&!native.isUnlabeledKnowledge(n)&&!native.isOpaqueReaderText(n.label)?n.label:null;
 const presentation=[];
 for(const [kind,values] of [['entity',g.entities],['property',g.properties]])for(const [i,id] of [...values].sort().entries()){
   const isNode=kind==='entity',cell=(isNode?display.nodes:display.relations).get(id),record=display.proof.get(id);
   const n=isNode?nodes.get(id):null,tech=isNode&&(n?.technical_identifier||native.readerMediaCategory(n)||native.isReaderMachineValue(n));
   const validOriginal=isNode?original(n):(policy.relationOk(bundle.relation_labels?.[id],native)?bundle.relation_labels[id]:null);
   let selected=null,label='',definition=null,aliases=[];
   if(tech)label=ui.uiText(locale,n.technical_identifier?'repairExternalRef':'repairTechnicalValue')+' · #'+(i+1);
   else if(isNode&&record?.mode==='STRUCTURED')label=r6.formatRepresentation(record,locale,locale,i+1,validOriginal);
   else if(cell?.label){
     const eff=cell.englishFallback?'en':locale;
     label=cell.label+(eff!==locale?' [EN]':'');
     selected={term:cell.label,locale:eff,source:cell.provenance?.provider||null,provenance:cell.provenance};
     if(isNode&&eff===locale){definition=cell.definition||null;aliases=cell.aliases||[];}
   }else if(validOriginal){label=validOriginal+' · '+ui.uiText(locale,'repairOriginalTag');}
   else if(isNode&&(label=r6.formatRepresentation(record,locale,locale,i+1))){}
   else label=(isNode?r6.r6Text(locale,'noLabel'):ui.uiText(locale,'declaredLink'))+' · #'+(i+1);
   if(!definition&&isNode&&!tech&&record?.mode!=='STRUCTURED'&&cell?.definition&&!cell.englishFallback)definition=cell.definition;
   const proof=(isNode?display.effectiveNodes:display.effectiveRelations).get(id)||record||null;
   presentation.push({semantic_id:id,kind,label,selected,definition,aliases,proof,source_sha256:row.artifacts[0].sha256,representation:!selected?(record?.mode||'ORIGINAL_OR_UNAVAILABLE'):null});
 }
 const ap=new Map(g.assertions.map(a=>[a.id,a]));
 need(ap.size===g.assertions.length,'Duplicate native assertion IDs');
 for(const e of bundle.edges){const a=ap.get(e.assertion_id);need(a&&a.subject===e.from&&a.predicate===e.relation&&(a.object.kind==='entity'?a.object.id:'value:'+a.id)===e.to,'Audited edge differs from native');}
 const objectOK=o=>o&&((o.kind==='entity'&&es.has(o.id))||(o.kind==='literal'&&typeof o.datatype==='string'&&['string','boolean','number'].includes(typeof o.value)&&!(typeof o.value==='number'&&(!Number.isFinite(o.value)||(o.datatype==='integer'&&!Number.isSafeInteger(o.value))))));
 const assertions=[];
 for(const a of g.assertions){
   need(/^KA[1-9]\d*$/.test(a.id)&&!ids.has(a.id)&&es.has(a.subject)&&ps.has(a.predicate)&&Array.isArray(a.sources)&&a.sources.every(x=>/^KS[1-9]\d*$/.test(x)),'Invalid native assertion identity');ids.add(a.id);
   // Unsupported/unsafe values remain in the exact raw artifact, not rounded in the Engine.
   if(!objectOK(a.object)||!(a.qualifiers||[]).every(q=>ps.has(q.predicate)&&objectOK(q.object)))continue;
   assertions.push(a);
 }
 const counts={selected:presentation.filter(p=>p.selected).length,missing:presentation.filter(p=>!p.selected).length};
 const view={presentation,assertions,omitted:g.assertions.length-assertions.length,declared_assertions:g.assertions.length,external_observation_counts:counts,source:{namespace_id:g.namespace_id,graph_id:g.graph_id,graph_sha256:row.artifacts[0].sha256.slice(7),revision:row.revision,state_ref:row.state_ref,surface_digest:row.surface_digest}};
 const resolve=p=>({label:p.label.length>300?p.label.slice(0,299)+'…':p.label,chosen:p.selected,full_label:p.label});
 const entity=p=>({id:p.semantic_id,type:'kristal_entity',label:resolve(p).label,aliases:[...new Set([p.semantic_id,...p.aliases])],description:p.definition||p.semantic_id,c1Presentation:{...p,full_label:p.label}});
 return projectExplorerGraph(view,locale,title,{current:true,copy,resolveTerm:resolve,displayEntity:entity});
}
export async function loadCurrentReader(file,expected){
 const b=fs.readFileSync(checked(file));need(SHA.test(expected)&&sha(b)===expected,'Explicit current manifest seal required');const m=parse(b);
 need(m.format==='konstellation.current-native/1'&&m.publication_authorized===false&&m.qualification==='NOT_EVALUATED'&&m.members.length===127,'Private current manifest required');
 const regBytes=fs.readFileSync(checked(m.registry));need(sha(regBytes)===m.registry_sha256,'Registry seal mismatch');const reg=parse(regBytes);
 need(reg.format==='koa.manager.current-federation/1'&&reg.registry_digest===m.registry_digest&&reg.publication_authorized===false&&Object.keys(reg.repositories).length===45,'Current registry contract mismatch');
 const expectedMembers=new Map();for(const [host,h] of Object.entries(reg.repositories)){need(SLUG.test(host)&&OID.test(h.commit),'Invalid host');for(const [s,r] of Object.entries(h.members)){need(!expectedMembers.has(s),'Duplicate registered state');expectedMembers.set(s,{host,revision:h.commit,...r});}}
 const rows=new Map(m.members.map(r=>[r.id,r]));need(rows.size===expectedMembers.size&&rows.size===127&&m.members.filter(r=>r.kind==='graph').length===77&&m.members.filter(r=>r.kind==='native').length===50,'Unexpected current fleet');
 for(const [s,r] of rows){const e=expectedMembers.get(s);need(SLUG.test(s)&&r.slug===s&&e&&['host','revision','state_ref','surface_digest','tree'].every(k=>r[k]===e[k])&&Array.isArray(r.artifacts),'Current member identity mismatch');}
 const site=checked(path.join(m.run,'private-site')),ib=fs.readFileSync(checked(path.join(m.run,'FINAL-INVENTORY.json')));
 need(sha(ib)===m.inventory_sha256,'Light inventory seal mismatch');const inv=parse(ib);need(inv.format==='light.final-private-inventory/1'&&inv.publication_authorized===false&&Object.keys(inv.files).length===1121,'Unexpected Light inventory');
 function resource(p){return verified(path.join(site,rel(p)),inv.files[p]);}
 function descriptor(d,kind){need(d?.path==='data/'+kind+'-'+d.sha256?.slice(7)+'.json'&&SHA.test(d.sha256)&&inv.files[d.path]?.sha256===d.sha256&&inv.files[d.path]?.bytes===d.bytes,'Unsealed descriptor');return parse(resource(d.path));}
 const catalog=parse(resource('data/catalog.json')),entries=new Map(catalog.entries.map(e=>[e.slug,e]));
 need(catalog.format==='konstellation.light-catalog/1.0'&&catalog.publication_authorized===false&&entries.size===127&&catalog.entries.length===127,'Unexpected catalog');
 for(const [s,r] of rows){const e=entries.get(s);need(e&&bound(r,e)&&e.sha256===r.pack_sha256,'Catalog binding mismatch');}
 const index=parse(resource(m.final_index));need(index.format==='light.final-additive/1'&&index.publication_authorized===false,'Unsealed owner index');
 const mods={};
 for(const [key,p] of Object.entries({native:'semantic-display.mjs',ml:'multilingual-read.mjs',r6:'r6-reader.mjs',policy:'r6-policy.mjs',ui:'ui-languages.mjs'})){resource(p);}
 // All dependencies are verified before evaluation.
 for(const [key,p] of Object.entries({native:'semantic-display.mjs',ml:'multilingual-read.mjs',r6:'r6-reader.mjs',policy:'r6-policy.mjs',ui:'ui-languages.mjs'}))mods[key]=await import(pathToFileURL(path.join(site,p)).href);
 const title=(r,l)=>mods.ui.localizedTitle(l,r.id,r.title,mods.native.publicKristalTitle(r.id,r.title));
 function row(id,l){need(rows.has(id)&&C1_LOCALES.includes(l),'Unknown current scope');return rows.get(id);}
 let cached=null;
 function base(id,l){
   const r=row(id,l);if(cached?.r===r)return cached;
   const e=entries.get(id),bundle=descriptor(e,'pack');need(bound(r,bundle)&&bundle.semantic_authority===false,'Pack scope mismatch');
   need(bundle.view_kind===(r.kind==='graph'?'derived-public-knowledge':'derived-hosting-navigation'),'Native shape mismatch');
   let g=null,obs=null;
   if(r.kind==='graph'){
     const ix=parse(readBlob(m.clones,r,r.state_index));need(ix.canonical_artifacts.some(x=>x.path===r.artifacts[0].path&&x.logical_contract?.id==='kristal.v11.semantic-graph')&&bundle.knowledge.graph_path===r.artifacts[0].path,'Graph is not registered');
     g=parse(readBlob(m.clones,r,r.artifacts[0]));
   }else{
     obs=descriptor(r.native,'final-native');need(obs.format==='light.final-native/1'&&obs.publication_authorized===false&&bound(r,obs)&&obs.pack_sha256===r.pack_sha256&&obs.items.length===r.artifacts.length,'Native scope mismatch');
     need(obs.items.every((a,i)=>a.path===r.artifacts[i].path&&a.sha256===r.artifacts[i].sha256),'Artifact binding mismatch');
   }
   return cached={r,e,bundle,g,obs,langs:new Map()};
 }
 function language(ctx,l){
   if(ctx.langs.has(l))return ctx.langs.get(l);
   const {r,e,bundle,g}=ctx,{ml,r6}=mods;
   const d=e.localizations[l];ml.validateLocaleDescriptor(l,d);
   let doc=ml.validateLocalization(descriptor(d,'lang'),bundle,{reviewed:false});need(doc.locale===l,'Sidecar language mismatch');
   const add=index.members[r.id]?.lexical?.[l];
   if(add){
     const a=descriptor(add,'final-lexical');need(a.format==='light.final-lexical/1'&&a.publication_authorized===false&&bound(r,a)&&a.pack_sha256===r.pack_sha256&&a.locale===l&&a.base_sidecar_sha256===d.sha256,'Additive locale scope mismatch');
     const merge=(before,after,key)=>{const ids=new Set(before.map(x=>x[key]));for(const x of after){need(!ids.has(x[key])&&x.provenance?.provider==='dik'&&x.provenance?.review_status==='candidate','Additive override');ids.add(x[key]);}return [...before,...after];};
     doc=ml.validateLocalization({...doc,entries:merge(doc.entries,a.entries,'node_id'),relations:merge(doc.relations||[],a.relations,'relation_id')},bundle,{reviewed:false});
   }
   const pd=e.r6_proofs[l],raw=descriptor(pd,'r6-proof'),proof=r6.validateProof(raw,bundle,l,pd);
   need(proof.graph_sha256===r.artifacts[0].sha256&&raw.namespace_id===g.namespace_id,'R6 graph binding mismatch');
   const v={nodes:ml.localizationMap(doc),relations:ml.relationLocalizationMap(doc),proof};ctx.langs.set(l,v);return v;
 }
 function items(l){need(C1_LOCALES.includes(l),'Unknown interface locale');return [...rows.values()].map(r=>({id:r.id,label:title(r,l),available:true,kind:r.kind})).sort((a,b)=>a.label.localeCompare(b.label,l)||a.id.localeCompare(b.id));}
 function native(id,l){const c=base(id,l),r=c.r;return {kind:r.kind,mode:c.obs?.mode||'kristal_semantic_graph',coverage:c.obs?.coverage||null,revision:r.revision,state_ref:r.state_ref,items:r.artifacts.map(({oid,...a},i)=>({...a,index:i})),documents:(c.bundle.reading?.documents||[]).map(d=>({title:d.title,path:d.path,excerpt:d.excerpt})),assertions_total:c.obs?.assertions_total??r.assertions??0,observedAssertions:c.obs?.assertions||[],unrecognized:c.obs?.unrecognized??0};}
 function artifact(id,l,i,offset){
   const r=row(id,l);need(Number.isSafeInteger(i)&&i>=0&&i<r.artifacts.length&&Number.isSafeInteger(offset)&&offset>=0,'Invalid artifact page');
   const d=r.artifacts[i],raw=readBlob(m.clones,r,d),s=new TextDecoder('utf-8',{fatal:true}).decode(raw);
   need(offset<=s.length&&!(offset>0&&/^[\uDC00-\uDFFF]/.test(s[offset]||'')),'Invalid text offset');
   let end=Math.min(s.length,offset+48000);if(end<s.length&&/[\uD800-\uDBFF]/.test(s[end-1]))end--;
   return {path:d.path,sha256:d.sha256,revision:r.revision,offset,next:end<s.length?end:null,text:s.slice(offset,end),total:s.length,publication_authorized:false};
 }
 function graphPack(id,l){const c=base(id,l);need(c.r.kind==='graph','Native contract is not a graph');const local=language(c,l),en=language(c,'en');const display=mods.r6.composeLocale({requested:l,...local,englishNodes:en.nodes,englishRelations:en.relations,englishProof:en.proof});return projectCurrentGraph(c.g,c.bundle,c.r,l,display,mods,title(c.r,l));}
 return {manifest:m,items,row,native,artifact,graphPack,digest:expected};
}
