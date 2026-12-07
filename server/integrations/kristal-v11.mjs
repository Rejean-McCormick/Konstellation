/**
 * Konstellation v11 opt-in local reader.
 * Canonical validation and lexical lookups are owned by the pinned Framework
 * through the trusted Integration Pack. No conversion to a legacy pack.
 * The v11 derived view has NO per-assertion authorization facts. Consequently
 * we only expose an explicitly selected, principal-allowlisted LOCAL dataset.
 * Public/shared/lan deployments refuse the reader until a separate C1/C2
 * publication/ACL pipeline exists.
 */
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {meshPage,meshNeighborhood} from './c1-mesh-pages.mjs';
const execFileAsync=promisify(execFile);
import {fail} from '../errors.mjs';
import {requireKristalV11ReadView} from './kristal-v11-envelope.mjs';
import {attachPrivateExternal} from './c1-private-external.mjs';
import {matchingDeclarations,sharedReferenceResult} from './c1-inter-kristal.mjs';

const PINNED_SCRIPT_SHA256='6c94ffd8f8f9619d17afcd0548037d95fda40e93b6ade6bc43e36d1edd27bba1';
const PINNED_FRAMEWORK_PIN_SHA256='cdb7df8e63ea609c3cda368de012e210f7a07e0d4d86c315ac0059ae996a030e';
const OBJECT=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const ID=/^[a-z][a-z0-9_-]{0,63}$/;
const LOCALE=/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/;
const sha=b=>createHash('sha256').update(b).digest('hex');
function need(v,msg){if(!v)fail('V11_CONFIG_INVALID',msg,500);}
function checkedFile(value,maxBytes=16_000_000){
  need(typeof value==='string'&&path.isAbsolute(value),'Chemin absolu v11 requis.');
  const target=path.resolve(value);
  let cur=path.parse(target).root;
  for(const item of target.slice(cur.length).split(path.sep).filter(Boolean)){
    cur=path.join(cur,item);
    need(!fs.lstatSync(cur).isSymbolicLink(),'Liens symboliques interdits pour les entrées v11.');
  }
  const stat=fs.statSync(target);
  need(stat.isFile()&&stat.size<=maxBytes,'Document v11 absent ou hors budget.');
  return target;
}
function checkedRoot(value){
  need(typeof value==='string'&&path.isAbsolute(value),'Répertoire v11 absolu requis.');
  const root=path.resolve(value);
  need(fs.statSync(root).isDirectory(),'Répertoire v11 absent.');
  return root;
}
function exactSha(file,expected,maxBytes=16_000_000){need(sha(fs.readFileSync(checkedFile(file,maxBytes)))===expected,'Empreinte du composant v11 non conforme.');}
export function loadV11Config(file, deploymentProfile='local'){
  if(!file)return null;
  need(deploymentProfile==='local','Lecteur v11 désactivé hors profil local.');
  const config=JSON.parse(fs.readFileSync(checkedFile(file,256_000),'utf8'));
  need(OBJECT(config)&&config.profile==='konstellation.v11-local-reader/0.1'&&config.mode==='local-only','Profil du lecteur v11 invalide.');
  need(Array.isArray(config.principals)&&config.principals.length>0&&config.principals.every(x=>typeof x==='string'&&x.length<=128),'Allowlist de principaux v11 requise.');
  need(Array.isArray(config.datasets)&&config.datasets.length>0&&config.datasets.length<=20,'Liste v11 de jeux de données invalide.');
  const packRoot=checkedRoot(config.integration_pack_root),framework=checkedRoot(config.framework_root);
  const script=path.join(packRoot,'tools','v11_integration.py');
  exactSha(script,PINNED_SCRIPT_SHA256);
  exactSha(path.join(packRoot,'contracts','v11-framework-pin.json'),PINNED_FRAMEWORK_PIN_SHA256);
  const pin=JSON.parse(fs.readFileSync(path.join(packRoot,'contracts','v11-framework-pin.json'),'utf8'));
  need(pin.version==='11.0.0-draft.4','Version de référence Framework invalide.');
  for(const [rel,digest] of Object.entries(pin.files)){
    need(!path.isAbsolute(rel)&&!rel.split('/').includes('..'),'Chemin épinglé invalide.');
    exactSha(path.join(framework,rel),digest);
  }
  const seen=new Set();
  const datasets=config.datasets.map(d=>{
    need(OBJECT(d)&&ID.test(d.id)&&!seen.has(d.id),'Identifiant v11 manquant ou dupliqué.');seen.add(d.id);
    need(typeof d.title==='string'&&d.title.length>0&&d.title.length<=140,'Titre v11 invalide.');
    need(Array.isArray(d.locales)&&d.locales.length>0&&d.locales.length<=40&&d.locales.every(l=>typeof l==='string'&&LOCALE.test(l))&&new Set(d.locales).size===d.locales.length,'Locales v11 invalides.');
    const large=d.access_mode==='mesh-paged/1';
    need(d.access_mode===undefined||(large&&d.id==='mesh-mesh-001'&&d.external_observations!==undefined),'Mode de lecture v11 invalide.');
    const inputs=Object.fromEntries(['registry','graph','crosswalk','catalog'].map(k=>[k,checkedFile(d[k],large?64_000_000:16_000_000)]));
    let external=null,nativeLocales=null;
    if(d.external_observations!==undefined){
      need(OBJECT(d.native_locale_by_requested)&&d.locales.every(l=>LOCALE.test(d.native_locale_by_requested[l]||'')),'Locales natives v11 invalides.');
      need(typeof d.external_observations_sha256==='string'&&/^[0-9a-f]{64}$/.test(d.external_observations_sha256),'Empreinte externe requise.');
      external={file:checkedFile(d.external_observations,large?32_000_000:16_000_000),sha:d.external_observations_sha256};
      exactSha(external.file,external.sha,large?32_000_000:16_000_000);nativeLocales=d.native_locale_by_requested;
    }
    return {id:d.id,title:d.title,locales:d.locales,inputs,external,nativeLocales,large};
  });
  return {framework,script,python:config.python||'python',principals:new Set(config.principals),datasets};
}
function requireLocalAccess(reader,principal,deploymentProfile){
  if(!reader)fail('NOT_FOUND','Lecteur v11 non configuré.',404);
  if(deploymentProfile!=='local')fail('NOT_FOUND','Lecteur v11 indisponible.',404);
  if(!principal||!reader.principals.has(principal.id))fail('ACCESS_DENIED','Accès v11 non autorisé.',403);
}
export function v11Catalog(reader,principal,deploymentProfile){
  requireLocalAccess(reader,principal,deploymentProfile);
  return {profile:'konstellation.v11-local-catalog/0.1',mode:'local-only',publication_authorized:false,canonical:false,
    datasets:reader.datasets.map(({id,title,locales,large})=>({id,title,locales,...(large?{access_mode:'mesh-paged/1'}:{})}))};
}
export function v11View(reader,principal,deploymentProfile,id,locale){
  requireLocalAccess(reader,principal,deploymentProfile);
  const ds=reader.datasets.find(x=>x.id===id);
  if(!ds||!ds.locales.includes(locale))fail('NOT_FOUND','Lecture v11 indisponible.',404);
  if(ds.large)fail('V11_PAGED_REQUIRED','MESH : utiliser la lecture paginée.',422);
  // Do not accept client-supplied paths, flags, or Python source. No shell/network.
  const args=[reader.script,'view','--framework',reader.framework,...['registry','graph','crosswalk','catalog'].flatMap(k=>['--'+k,ds.inputs[k]]),'--locale',ds.nativeLocales?.[locale]||locale];
  const result=spawnSync(reader.python,args,{shell:false,encoding:'utf8',timeout:45000,maxBuffer:8_000_000,env:{...process.env,PYTHONUTF8:'1'}});
  if(result.error||result.status!==0)fail('V11_VALIDATION_FAILED','Validation v11 indisponible ou refusée.',422);
  let view;
  try{view=requireKristalV11ReadView(JSON.parse(result.stdout));}
  catch{fail('V11_VALIDATION_FAILED','Sortie de lecture v11 invalide.',422);}
  if(view.presentation.length>50_000||view.assertions.length>100_000)fail('V11_BUDGET_EXCEEDED','Vue v11 au-delà du budget.',422);
  if(ds.external){
    const bytes=fs.readFileSync(checkedFile(ds.external.file));
    if(sha(bytes)!==ds.external.sha)fail('V11_VALIDATION_FAILED','Observations externes modifiées.',422);
    const cw=fs.readFileSync(checkedFile(ds.inputs.crosswalk));
    if(sha(cw)!==view.source.crosswalk_sha256)fail('V11_VALIDATION_FAILED','Crosswalk modifié.',422);
    view=attachPrivateExternal(view,JSON.parse(bytes),JSON.parse(cw),locale);
  }
  return {dataset:id,read_only:true,publication_authorized:false,access_profile:'local-explicit-only',...view};
}
/** Return a scoped, human-readable neighborhood from a fully verified view. */
export function v11Neighborhood(view,semanticId){
  if(!/^KQ[1-9][0-9]*$/.test(semanticId||''))fail('NOT_FOUND','Entité v11 indisponible.',404);
  const entry=view.presentation.find(p=>p.kind==='entity'&&p.semantic_id===semanticId);
  if(!entry)fail('NOT_FOUND','Entité v11 indisponible.',404);
  const label=new Map(view.presentation.map(p=>[p.semantic_id,p]));
  const assertions=view.assertions.filter(a=>a.subject===semanticId||(a.object.kind==='entity'&&a.object.id===semanticId));
  return {profile:'konstellation.v11-neighborhood/0.1',namespace_id:view.source.namespace_id,graph_id:view.source.graph_id,
    framework_version:view.source.framework_version,requested_locale:view.requested_locale,derived_only:true,
    entity:entry,assertions:assertions.map(a=>({ ...a, predicate_presentation:label.get(a.predicate),
      subject_presentation:label.get(a.subject),object_presentation:a.object.kind==='entity'?label.get(a.object.id):null })),
    lexical_status:view.coverage_counts,limits:view.limits};
}

// A bounded, memory-only cache of one fully validated native MESH view and one
// external display locale. No persisted view is trusted instead of Framework.
// MESH's empty native lexical layers are an explicit cache precondition.
function meshSnapshot(ds){
  const hashes={};
  for(const [k,file] of Object.entries(ds.inputs))hashes[k]=sha(fs.readFileSync(checkedFile(file,64_000_000)));
  const external=fs.readFileSync(checkedFile(ds.external.file,32_000_000));
  if(sha(external)!==ds.external.sha)fail('V11_VALIDATION_FAILED','Observations externes modifiées.',422);
  const cat=JSON.parse(fs.readFileSync(ds.inputs.catalog,'utf8'));
  if(!Array.isArray(cat.languages)||!cat.languages.every(l=>Array.isArray(l.layers)&&l.layers.length===0))fail('V11_VALIDATION_FAILED','Cache MESH réservé au catalogue natif sans couches.',422);
  return {hashes,key:JSON.stringify(hashes),external};
}
async function largeView(reader,principal,profile,id,locale){
  requireLocalAccess(reader,principal,profile);
  const ds=reader.datasets.find(x=>x.id===id);
  if(!ds?.large||!ds.locales.includes(locale))fail('NOT_FOUND','Lecture paginée indisponible.',404);
  const snapshot=meshSnapshot(ds), native=ds.nativeLocales[locale], key=snapshot.key+'|'+native;
  // Only one validation at a time; callers requesting the same native view share it.
  if(ds.pending&&ds.pending.key!==key)fail('V11_BUSY','Validation MESH en cours ; réessayer.',409);
  if(ds.cache?.key!==key){
    if(!ds.pending){
      ds.cache=null;
      const promise=(async()=>{
        const args=[reader.script,'view','--framework',reader.framework,...['registry','graph','crosswalk','catalog'].flatMap(k=>['--'+k,ds.inputs[k]]),'--locale',native];
        let view;
        try{
          const result=await execFileAsync(reader.python,args,{shell:false,encoding:'utf8',timeout:360000,maxBuffer:80_000_000,windowsHide:true,env:{...process.env,PYTHONUTF8:'1'}});
          view=requireKristalV11ReadView(JSON.parse(result.stdout));
        }catch{fail('V11_VALIDATION_FAILED','Validation MESH indisponible ou refusée.',422);}
        if(view.presentation.length>50_000||view.assertions.length>120_000)fail('V11_BUDGET_EXCEEDED','Vue MESH au-delà du budget.',422);
        if(view.requested_locale!==native||Object.keys(snapshot.hashes).some(k=>view.source[k+'_sha256']!==snapshot.hashes[k])||meshSnapshot(ds).key!==snapshot.key)fail('V11_VALIDATION_FAILED','Sources MESH modifiées.',422);
        ds.cache={key,view,display:null,locale:null};
      })();
      ds.pending={key,promise};
      promise.finally(()=>{if(ds.pending?.promise===promise)ds.pending=null;}).catch(()=>{});
    }
    await ds.pending.promise;
  }
  if(ds.cache?.key!==key||meshSnapshot(ds).key!==snapshot.key)fail('V11_VALIDATION_FAILED','Sources MESH modifiées.',422);
  if(ds.cache.locale!==locale){
    const cw=fs.readFileSync(checkedFile(ds.inputs.crosswalk,64_000_000));
    if(sha(cw)!==ds.cache.view.source.crosswalk_sha256)fail('V11_VALIDATION_FAILED','Crosswalk modifié.',422);
    ds.cache.display=attachPrivateExternal(ds.cache.view,JSON.parse(snapshot.external),JSON.parse(cw),locale);
    ds.cache.locale=locale;
  }
  return ds.cache.display;
}
// Internal only: never send this complete display through HTTP.
export async function v11MeshExplorerView(reader,principal,profile,id,locale){
  return largeView(reader,principal,profile,id,locale);
}
export async function v11MeshPage(reader,principal,profile,id,locale,query,offset){
  return meshPage(await largeView(reader,principal,profile,id,locale),id,query,offset);
}
export async function v11MeshNeighborhood(reader,principal,profile,id,locale,entity,offset){
  return meshNeighborhood(await largeView(reader,principal,profile,id,locale),id,entity,offset);
}

// Exact dependency fingerprint for the opt-in historical Explorer adapter.
// Re-check the implementation pin and all declared dictionary layers before
// using an in-memory projection. No file paths are accepted from HTTP.
export function c1ExplorerFingerprint(reader,principal,profile,id,locale){
  requireLocalAccess(reader,principal,profile);
  const ds=reader.datasets.find(d=>d.id===id);
  if(!ds||ds.large||!ds.external||!ds.locales.includes(locale))fail('NOT_FOUND','Jeu V11 indisponible pour ce moteur.',404);
  exactSha(reader.script,PINNED_SCRIPT_SHA256);
  const pinFile=path.join(path.dirname(path.dirname(reader.script)),'contracts','v11-framework-pin.json');
  exactSha(pinFile,PINNED_FRAMEWORK_PIN_SHA256);
  const pin=JSON.parse(fs.readFileSync(pinFile,'utf8'));
  for(const [rel,digest] of Object.entries(pin.files))exactSha(path.join(reader.framework,rel),digest);
  const hashes=Object.fromEntries(Object.entries(ds.inputs).map(([k,f])=>[k,sha(fs.readFileSync(checkedFile(f)))]));
  exactSha(ds.external.file,ds.external.sha);
  const catalog=JSON.parse(fs.readFileSync(ds.inputs.catalog,'utf8'));
  const root=path.dirname(ds.inputs.catalog), layers=[];
  for(const lang of catalog.languages||[])for(const layer of lang.layers||[]){
    const rel=layer.path;
    need(typeof rel==='string'&&!path.isAbsolute(rel)&&!rel.split(/[\\/]/).includes('..'),'Chemin de couche lexical non autorisé.');
    const file=path.resolve(root,rel);
    need(file.startsWith(root+path.sep),'Couche lexicale hors catalogue.');
    layers.push([rel,sha(fs.readFileSync(checkedFile(file)))]);
  }
  return {key:JSON.stringify([id,locale,hashes,ds.external.sha,layers]),hashes,ds};
}

// On demand only. Hash-check the pinned declarations; do not load or project
// every target graph. The destination is still subject to full normal validation.
export function v11ReferenceTargets(reader,principal,profile,source,locale){
  requireLocalAccess(reader,principal,profile);
  if(!source)return sharedReferenceResult(null,[]);
  const targets=[];
  for(const ds of reader.datasets){
    if(ds.id===source.dataset||!ds.external||!ds.locales.includes(locale))continue;
    const max=ds.large?32_000_000:16_000_000;
    const sideBytes=fs.readFileSync(checkedFile(ds.external.file,max));
    if(sha(sideBytes)!==ds.external.sha)fail('V11_VALIDATION_FAILED','Observations externes modifiées.',422);
    const side=JSON.parse(sideBytes);
    const cwBytes=fs.readFileSync(checkedFile(ds.inputs.crosswalk,ds.large?64_000_000:16_000_000));
    if(sha(cwBytes)!==side.hashes?.crosswalk)fail('V11_VALIDATION_FAILED','Crosswalk modifié.',422);
    targets.push(...matchingDeclarations(source,ds,side,JSON.parse(cwBytes)));
  }
  return sharedReferenceResult(source,targets);
}
