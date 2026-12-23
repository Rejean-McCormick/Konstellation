import {loadCurrentReader} from './integrations/current-native.mjs';
import {currentUI} from '../src/lib/current-ui.mjs';
import {cardFor,readSettings} from './integrations/c1-knowledge-v2.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadIntegration, loadIntegrationKristal, listIntegrationKristals } from './integrations/kristal.mjs';
import { SemantikAdapter } from './integrations/semantik.mjs';
import { KompilerBridge } from './integrations/kompiler-bridge.mjs';
import { Engine } from './engine.mjs';
import { loadPack, readJson } from './pack.mjs';
import { ROOT, AppError, fail, validate } from './contracts.mjs';
import { loadConfig, cspFor } from './config.mjs';
import { authenticate, requireScope, issueSessionCookie, expireSessionCookie } from './auth.mjs';
import {readerRoute,isKnowledgeRoute} from './integrations/ku5_private_route.mjs';
import {serveKU6UI,isKU6UI} from './integrations/ku6e_private_ui.mjs';
import { requestId, increment, observe, gauge, metricsSnapshot, log } from './observability.mjs';
import { versionInfo } from './version.mjs';
import { fleetForPrincipal, readFleetExport, readDiscoveryCatalog } from './integrations/fleet.mjs';
import { c1UI, lightOrigin } from '../src/lib/c1-ui.mjs';
import { loadV11Config, v11Catalog, v11View, v11Neighborhood, v11MeshPage, v11MeshNeighborhood, v11MeshExplorerView, c1ExplorerFingerprint, v11ReferenceTargets } from './integrations/kristal-v11.mjs';
import { publicKristalsProvider } from './public-kristals.mjs';
import { projectC1Explorer, C1_LOCALES } from './integrations/c1-explorer-projection.mjs';
import {referenceOf} from './integrations/c1-inter-kristal.mjs';
import { meshContext, requireMeshContext, meshSearch, meshEntry, meshWindow, meshTotals, MESH_WINDOW } from './integrations/c1-mesh-explorer.mjs';

export function loadLenses(engine, dir) {
  const configured = [];
  dir = dir === false ? null : (dir || process.env.KONSTELLATION_LENSES || null);
  if (dir) {
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) fail('INVALID_CONFIG', 'Répertoire de Lens introuvable.', 500);
    for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) configured.push(readJson(path.join(dir, name)));
  }
  const validateLens = (lens) => {
    validate('lens', lens);
    if (!engine.pack.registry.entityTypes.includes(lens.rootType)) fail('INVALID_PACK', 'Lens root is unknown');
    const constellationRelations = (lens.constellation?.groups || []).filter((g) => g.source.kind === 'relations').flatMap((g) => g.source.ids);
    for (const id of [...lens.facets.map((f) => f.relation), ...lens.pivots, ...constellationRelations])
      if (!engine.relations.get(id)?.domain.includes(lens.rootType)) fail('INVALID_PACK', 'Lens relation mismatch');
    return lens;
  };
  configured.forEach(validateLens);
  const covered = new Set(configured.map((lens) => lens.rootType));
  const generic = engine.pack.registry.entityTypes.filter((type) => !covered.has(type)).map((type) => {
    const relations = engine.pack.registry.relations.filter((relation) => relation.domain.includes(type));
    const facets = relations.slice(0, 24).map((relation) => ({
      relation: relation.id,
      widget: relation.valueKind === 'interval' ? 'year-range' : relation.valueKind === 'entity' ? 'entity-picker' : 'presence',
    }));
    const pivots = relations.filter((relation) => relation.valueKind === 'entity').slice(0, 16).map((relation) => relation.id);
    const label = engine.pack.integration?.presentation?.typeLabels?.[type] || engine.profiler.entityTypeLabels[type] || type.replace(/[_:.-]+/g,' ').split(/\s+/).filter(Boolean).map((word)=>word.charAt(0).toLocaleUpperCase('fr')+word.slice(1)).join(' ');
    return validateLens({
      schemaVersion:'0.2', id:`type:${type}`, label:{fr:label,en:label}, rootType:type, facets, pivots,
      constellation:{defaultSatelliteCount:8,groups:[]},
    });
  });
  return [...configured, ...generic];
}

async function body(req, maxBytes = 65536) {
  let size = 0; const chunks = [];
  for await (const chunk of req) { size += chunk.length; if (size > maxBytes) fail('PAYLOAD_TOO_LARGE', 'Requête limitée à 64 Kio.', 413); chunks.push(chunk); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { fail('INVALID_QUERY', 'JSON invalide.'); }
}

const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json; charset=utf-8','.png':'image/png','.ico':'image/x-icon','.woff2':'font/woff2'};

function rateLimiter(limit) {
  const windows = new Map();
  return (key) => {
    const now=Date.now(), minute=Math.floor(now/60000), old=windows.get(key);
    const row=old?.minute===minute?old:{minute,count:0}; row.count++; windows.set(key,row);
    if (windows.size>10000) for(const [k,v] of windows) if(v.minute<minute-2) windows.delete(k);
    return row.count<=limit;
  };
}

export function createServer({
  engine = new Engine(loadPack(), { roles:(process.env.KONSTELLATION_ROLES||'public').split(','), ...(process.env.KONSTELLATION_CURSOR_SECRET?{secret:process.env.KONSTELLATION_CURSOR_SECRET}:{}) }),
  lenses,
  semantik = new SemantikAdapter(),
  kompiler = new KompilerBridge(),
  dist = path.join(ROOT,'dist'),
  config = loadConfig(),
  collection = null,
  v11Reader = null,
  c1Explorer = false,
  currentReader = null,
} = {}) {
  if(c1Explorer&&((!v11Reader&&!currentReader)||config.deploymentProfile!=='local'||config.anonymousReadonly||!['127.0.0.1','::1','localhost'].includes(config.host)))
    fail('INVALID_CONFIG','Explorateur C1 réservé à une session privée loopback avec lecteur V11 configuré.',500);
  if(currentReader&&(!c1Explorer||v11Reader||config.localPrincipal?.id!=='local-user'||config.devOrigin||config.allowedHosts.some(h=>!['localhost','127.0.0.1','[::1]'].includes(h))))fail('INVALID_CONFIG','Current federation requires an exclusive local owner session.',500);
  lenses ||= loadLenses(engine,c1Explorer?false:null);
  // Readiness means more than “the JSON parsed”: build the default policy scope
  // and its navigation profile before accepting traffic. Invalid policy/index
  // state therefore prevents startup instead of degrading silently later.
  const readinessContext = engine.context();
  engine.scope(readinessContext);
  engine.visibleProfiler(readinessContext);
  const allowRate = rateLimiter(config.rateLimitPerMinute);
  const runtimeCache = new Map();
  const packCache = new Map(collection?.defaultKristal ? [[collection.defaultKristal, Promise.resolve(engine.pack)]] : []);
  const collectionItems = new Map((collection?.items || []).map((item) => [item.id, item]));
  const packFor = async (kristal) => {
    if (!kristal) return engine.pack;
    if (!packCache.has(kristal)) {
      const promise = collection.loadPack(kristal);
      packCache.set(kristal, promise);
      promise.catch(() => packCache.delete(kristal));
    }
    return packCache.get(kristal);
  };
  const requestedKristal = (req) => {
    if (!collection?.selectable) return null;
    const raw = req.headers['x-konstellation-kristal'];
    const value = Array.isArray(raw) ? raw[0] : raw;
    const id = value ? String(value) : collection.defaultKristal;
    if (!id && collection.requiresSelection) return null;
    if (!id || id.length > 200 || !collectionItems.get(id)?.available)
      fail('KRISTAL_NOT_FOUND', 'Kristal sélectionné indisponible.', 422);
    return id;
  };
  const runtimeFor = async (principal, kristal = null) => {
    const roles = [...new Set(principal?.roles || ['public'])].sort();
    const corpusKey = kristal || '__default__';
    const key = `${corpusKey}|${roles.join(',')}`;
    if (!runtimeCache.has(key)) {
      const promise = (async () => {
        const pack = await packFor(kristal);
        const canReuseDefault = (!kristal || kristal === collection?.defaultKristal) && roles.join(',') === engine.roles.join(',');
        const selectedEngine = canReuseDefault
          ? engine
          : new Engine(pack, {
              roles,
              secret: engine.secret,
              maxOperations: engine.limits.maxOperations,
              deadlineMs: engine.limits.deadlineMs,
              cacheSize: engine.cacheSize,
            });
        const selectedLenses = selectedEngine === engine ? lenses : loadLenses(selectedEngine);
        return { engine: selectedEngine, lenses: selectedLenses };
      })();
      runtimeCache.set(key, promise);
      promise.catch(() => runtimeCache.delete(key));
    }
    return runtimeCache.get(key);
  };
  // Same historical engine and Explorer; opt-in private source selection.
  // No automatic fallback to the demo if a native dataset is refused.
  const c1Items = (principal) => v11Catalog(v11Reader,principal,config.deploymentProfile).datasets.map(d=>({
    id:d.id,label:d.title,available:Boolean(v11Reader.datasets.find(x=>x.id===d.id)?.external)&&(!d.access_mode||d.access_mode==='mesh-paged/1'),
    ...(d.access_mode?{access_mode:d.access_mode}:{}),
  }));
  const c1Default = items => items.find(x=>x.id==='agriculture'&&x.available)?.id || items.find(x=>x.available)?.id;
  function c1Selection(req,principal){
    const items=currentReader?currentReader.items('fr'):c1Items(principal), raw=req.headers['x-konstellation-kristal'];
    const value=raw||`${c1Default(items)}:fr`;
    const match=typeof value==='string'&&(currentReader?/^([a-z0-9][a-z0-9-]{0,99}):([a-z]{2})$/:/^([a-z][a-z0-9_-]{0,63}):([a-z]{2})$/).exec(value);
    if(!match||!items.some(x=>x.available&&x.id===match[1])||!C1_LOCALES.includes(match[2]))
      fail('KRISTAL_NOT_FOUND','Kristal ou langue C1 indisponible.',422);
    return {id:match[1],locale:match[2]};
  }
  // One bounded in-memory runtime; exact source/pin/lexical fingerprints checked
  // on every access. Never persist or send the normalized projection as a pack.
  let c1Cache=null;
  function c1Runtime(principal,selection){
    const {id,locale}=selection;
    if(currentReader){
      const roles=[...new Set(principal.roles||[])].sort(),key=JSON.stringify([currentReader.digest,id,locale,principal.id,roles]);
      if(c1Cache?.key===key)return c1Cache.runtime;
      c1Cache=null;
      const selectedEngine=new Engine(currentReader.graphPack(id,locale),{roles,secret:engine.secret,maxOperations:engine.limits.maxOperations,deadlineMs:engine.limits.deadlineMs,cacheSize:16});
      const selectedLenses=loadLenses(selectedEngine,false),context=selectedEngine.context();
      selectedEngine.scope(context);selectedEngine.visibleProfiler(context);
      const runtime={engine:selectedEngine,lenses:selectedLenses};c1Cache={key,runtime};return runtime;
    }
    const snap=c1ExplorerFingerprint(v11Reader,principal,config.deploymentProfile,id,locale);
    const roles=[...new Set(principal.roles||[])].sort(), key=JSON.stringify([snap.key,principal.id,roles]);
    if(c1Cache?.key===key)return c1Cache.runtime;
    c1Cache=null;
    const view=v11View(v11Reader,principal,config.deploymentProfile,id,locale);
    if(Object.entries(snap.hashes).some(([k,v])=>view.source[k+'_sha256']!==v)||c1ExplorerFingerprint(v11Reader,principal,config.deploymentProfile,id,locale).key!==snap.key)
      fail('V11_VALIDATION_FAILED','Sources V11 modifiées pendant la validation.',422);
    const pack=projectC1Explorer(view,locale,snap.ds.title);
    const selectedEngine=new Engine(pack,{roles,secret:engine.secret,maxOperations:engine.limits.maxOperations,deadlineMs:engine.limits.deadlineMs,cacheSize:16});
    const selectedLenses=loadLenses(selectedEngine,false);
    const context=selectedEngine.context();selectedEngine.scope(context);selectedEngine.visibleProfiler(context);
    const runtime={engine:selectedEngine,lenses:selectedLenses};c1Cache={key,runtime};return runtime;
  }
  const ku5fRoute=readerRoute('kon'); // KU5-F explicit opt-in
  const server = http.createServer(async (req,res) => {
    const started=performance.now(); const rid=requestId(req.headers['x-request-id']);
    res.setHeader('X-Request-ID',rid); res.setHeader('X-Content-Type-Options','nosniff'); res.setHeader('Referrer-Policy','no-referrer'); res.setHeader('X-Frame-Options','DENY'); res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=(), usb=()'); res.setHeader('Cross-Origin-Opener-Policy','same-origin'); res.setHeader('Cross-Origin-Resource-Policy','same-origin'); res.setHeader('X-Permitted-Cross-Domain-Policies','none'); res.setHeader('Content-Security-Policy',cspFor(config));
    let endpoint='static', status=200, principal=null;
    const send=(data,code=200)=>{status=code; res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Request-ID':rid}); res.end(JSON.stringify(data));};
    try {
      const url=new URL(req.url,'http://localhost'); endpoint=url.pathname;
      const hostHeader=req.headers.host || ''; let hostname=''; try{hostname=new URL('http://'+hostHeader).hostname;}catch{fail('ACCESS_DENIED','Hôte invalide.',403);}
      if (!config.allowedHosts.includes(hostname) && !config.allowedHosts.includes('*')) fail('ACCESS_DENIED','Hôte non autorisé.',403);
      if (url.pathname.startsWith('/api/')) {
        const origin=req.headers.origin;
        if(origin){
          let originHost=''; try{originHost=new URL(origin).host;}catch{fail('ACCESS_DENIED','Origine invalide.',403);}
          if(originHost!==hostHeader && origin!==config.devOrigin) fail('ACCESS_DENIED','Origine non autorisée.',403);
        }
        if(req.headers['sec-fetch-site']==='cross-site') fail('ACCESS_DENIED','Requête intersite refusée.',403);
        const remote=req.socket.remoteAddress || 'unknown';
        if(req.method==='GET' && url.pathname==='/api/health') return send({status:'ok',version:versionInfo().version,requestId:rid});
        if(req.method==='GET' && url.pathname==='/api/ready') return send({status:'ready',version:versionInfo().version,corpusLoaded:Boolean(engine?.pack),registryLoaded:Boolean(engine?.relations?.size),policyLoaded:Boolean(engine?.policies?.size),lensesLoaded:Array.isArray(lenses),scopeIndexReady:Boolean(engine?.scopeCache?.size),navigationProfileReady:Boolean(engine?.policyProfilerCache?.size),requestId:rid});
        if(req.method==='GET' && url.pathname==='/api/version') return send({...versionInfo(engine,{exposeCorpusIdentity:config.exposeCorpusIdentity}),requestId:rid});
        if(!allowRate(`${remote}|preauth`)) fail('RATE_LIMITED','Trop de requêtes.',429);
        // Browser-only login: HttpOnly session cookie, never a persisted JS bearer token.
        // Strict SameSite and existing Origin / Sec-Fetch-Site checks protect this route.
        if (url.pathname === '/api/session' && req.method === 'POST') {
          if (!req.headers['content-type']?.startsWith('application/json'))
            fail('INVALID_QUERY', 'Content-Type application/json requis.', 415);
          const credentials = await body(req, 4096);
          if (!credentials || typeof credentials.token !== 'string')
            fail('INVALID_QUERY', 'Jeton requis.', 400);
          const session = issueSessionCookie(credentials.token, config);
          res.setHeader('Set-Cookie', session.header);
          return send({ authenticated: true, principal: { id: session.principal.id } });
        }
        if (url.pathname === '/api/session' && req.method === 'DELETE') {
          res.setHeader('Set-Cookie', expireSessionCookie(config));
          return send({ authenticated: false });
        }
        principal = authenticate(req, config);
        if(!allowRate(`${remote}|${principal.id}`)) fail('RATE_LIMITED','Trop de requêtes.',429);
        if(currentReader){
          requireScope(principal,'read');
          if(principal.id!=='local-user'||!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(remote))fail('ACCESS_DENIED','Private current reader.',403);
          if(!['/api/kristals','/api/bootstrap','/api/capabilities','/api/query','/api/facets','/api/entity','/api/constellation','/api/navigation/plan','/api/navigation/project','/api/evidence','/api/validate-state','/api/current/artifact'].includes(url.pathname))fail('NOT_FOUND','Endpoint unavailable in current native mode.',404);
        }
        if(isKU6UI(url.pathname)) {
          if(process.env.KOA_KU6E_ENABLE!=='1'||process.env.KOA_KU5F_ENABLE!=='1') return send({error:{code:'KNOWLEDGE_DISABLED'}},404);
          requireScope(principal,'read');
          if(config.deploymentProfile!=='local'||principal.id!=='local-user') return send({error:{code:'KNOWLEDGE_ACCESS_DENIED'}},403);
          const catalog=v11Catalog(v11Reader,principal,config.deploymentProfile);
          serveKU6UI(req,res,url.pathname,'kon',{config,principal,catalog});status=res.statusCode;return;
        }
        if(isKnowledgeRoute(url.pathname)) {
          if(process.env.KOA_KU5F_ENABLE!=='1'||config.deploymentProfile!=='local') fail('NOT_FOUND','Consultation locale indisponible.',404);
          requireScope(principal,'read');
          const catalog=v11Catalog(v11Reader,principal,config.deploymentProfile);
          try {return send(await ku5fRoute.handle(req,url.pathname,{config,principal,catalog,v11Reader}));}
          catch(e){return send({error:{code:e.code||'KNOWLEDGE_UNAVAILABLE'}},e.status||503);}
        }
        if(req.method==='GET' && url.pathname==='/api/metrics') { requireScope(principal,'metrics'); return send(metricsSnapshot()); }
        if(req.method==='GET' && url.pathname==='/api/fleet') {
          requireScope(principal,'read');
          if(c1Explorer || !config.fleetEnabled || config.deploymentProfile !== 'local' || principal.id === 'anonymous')
            fail('NOT_FOUND','Fleet navigation is unavailable.',404);
          // ACL filtering occurs on the server, before search, counts or client-side facets.
          return send(fleetForPrincipal(principal, readFleetExport(config.fleetExportFile, config.fleetPolicyFile), collection, readDiscoveryCatalog(config.fleetDiscoveryFile)));
        }
        // Isolated Framework v11 read surface: never routed through v6/v10 Engine.
        // The Pack validates the exact Framework pins on every requested view.
        if(req.method==='GET' && url.pathname==='/api/v11/catalog') {
          requireScope(principal,'read');
          return send(v11Catalog(v11Reader,principal,config.deploymentProfile));
        }
        if(req.method==='GET' && url.pathname==='/api/v11/view') {
          requireScope(principal,'read');
          return send(v11View(v11Reader,principal,config.deploymentProfile,url.searchParams.get('dataset'),url.searchParams.get('locale')));
        }
        if(req.method==='GET' && url.pathname==='/api/v11/page') {
          requireScope(principal,'read');
          return send(await v11MeshPage(v11Reader,principal,config.deploymentProfile,url.searchParams.get('dataset'),url.searchParams.get('locale'),url.searchParams.get('q'),url.searchParams.get('offset')));
        }
        if(req.method==='GET' && url.pathname==='/api/v11/mesh-neighborhood') {
          requireScope(principal,'read');
          return send(await v11MeshNeighborhood(v11Reader,principal,config.deploymentProfile,url.searchParams.get('dataset'),url.searchParams.get('locale'),url.searchParams.get('id'),url.searchParams.get('offset')));
        }
        if(req.method==='GET' && url.pathname==='/api/v11/neighborhood') {
          requireScope(principal,'read');
          const view=v11View(v11Reader,principal,config.deploymentProfile,url.searchParams.get('dataset'),url.searchParams.get('locale'));
          return send(v11Neighborhood(view,url.searchParams.get('id')));
        }
        if(req.method==='GET' && url.pathname==='/api/kristals') {
          requireScope(principal,'read');
          if(currentReader){const locale=url.searchParams.get('ui')||'fr',items=currentReader.items(locale),current=c1Default(items);return send({selectable:true,requiresSelection:false,current,defaultKristal:current,items,c1Private:true,currentFederation:true,publication_authorized:false});}
          if(c1Explorer){const items=c1Items(principal),current=c1Default(items);return send({selectable:true,requiresSelection:false,current,defaultKristal:current,items,c1Private:true,publication_authorized:false,...(config.deploymentProfile==='local'&&principal.id==='local-user'&&lightOrigin(process.env.KONSTELLATION_CURRENT_LIGHT)?{currentLight:lightOrigin(process.env.KONSTELLATION_CURRENT_LIGHT)}:{})});}
          const current = requestedKristal(req);
          return send({
            selectable: Boolean(collection?.selectable),
            requiresSelection: Boolean(collection?.requiresSelection),
            current,
            defaultKristal: collection?.defaultKristal || null,
            items: collection?.items || [],
          });
        }
        if(c1Explorer){
          requireScope(principal,'read');
          if(url.pathname.startsWith('/api/sa')||url.pathname.startsWith('/api/kompiler/'))
            fail('ACCESS_DENIED','Communication et export externes désactivés pour les candidats privés.',403);
        }
        const c1Selected=c1Explorer?c1Selection(req,principal):null;
        const selectedKristal = c1Selected?c1Selected.id:requestedKristal(req);
        if(currentReader){
          const {id,locale}=c1Selected, r=currentReader.row(id,locale);
          if(url.pathname==='/api/current/artifact'&&req.method==='GET'){
            const ix=url.searchParams.get('index'),off=url.searchParams.get('offset')||'0';
            if(!/^\d+$/.test(ix||'')||!/^\d+$/.test(off))fail('INVALID_QUERY','Invalid artifact page.',400);
            return send(currentReader.artifact(id,locale,Number(ix),Number(off)));
          }
          if(r.kind==='native'){
            if(req.method!=='GET'||url.pathname!=='/api/bootstrap')fail('NOT_FOUND','Native contract: no graph projection.',404);
            return send({title:currentReader.items(locale).find(x=>x.id===id).label,kristal:id,c1Private:true,currentFederation:true,currentNative:currentReader.native(id,locale),publication_authorized:false,principal:{id:principal.id}});
          }
        }
        if(c1Selected && !currentReader && req.method==='POST' && ['/api/c1/reference','/api/c1/reference-targets','/api/c1/knowledge'].includes(url.pathname)){
          if(!req.headers['content-type']?.startsWith('application/json'))fail('INVALID_QUERY','Content-Type application/json requis.',415);
          const b=await body(req,8192);
          if(!b||typeof b!=='object'||Array.isArray(b)||!/^KQ[1-9][0-9]*$/.test(b.id||'')||typeof b.id!=='string')fail('INVALID_QUERY','Identité native requise.',400);
          const ds=v11Reader.datasets.find(d=>d.id===selectedKristal),{locale}=c1Selected;
          let entity,source;
          if(ds.large){
            const mesh=await v11MeshExplorerView(v11Reader,principal,config.deploymentProfile,selectedKristal,locale);
            requireMeshContext(b.context,meshContext(mesh,ds.external.sha,[principal.id,[...new Set(principal.roles||[])].sort()]));
            entity=meshSearch(mesh,b.id,0).entities.find(e=>e.id===b.id);source=mesh.source;
          }else{
            const e=c1Runtime(principal,c1Selected).engine;
            if(!e.scope(b.context).entityIds.has(b.id))fail('NOT_FOUND','Entité indisponible.',404);
            entity=e.entities.get(b.id);source=e.pack.integration.c1.source;
          }
          const ref=referenceOf(entity,source,selectedKristal);
          if(url.pathname==='/api/c1/knowledge'){
            if(config.deploymentProfile!=='local'||principal.id!=='local-user'||!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(remote))fail('ACCESS_DENIED','Local knowledge only.',403);
            const settings=readSettings();if(!settings)fail('NOT_FOUND','Knowledge projection not configured.',404);
            return send(cardFor(settings,selectedKristal,entity,source,ref,locale));
          }
          return send(url.pathname==='/api/c1/reference'?{reference:ref,publication_authorized:false}:v11ReferenceTargets(v11Reader,principal,config.deploymentProfile,ref,locale));
        }
        if(c1Selected && !currentReader && v11Reader.datasets.find(d=>d.id===selectedKristal)?.large){
          // Same Explorer / ConstellationView. No global historical pack or implicit fallback.
          if(!(req.method==='GET'&&url.pathname==='/api/bootstrap')&&!(req.method==='POST'&&['/api/c1/mesh/search','/api/constellation','/api/entity'].includes(url.pathname)))fail('NOT_FOUND','MESH : fonctionnalité non disponible en lecture paginée.',404);
          const ds=v11Reader.datasets.find(d=>d.id===selectedKristal), {locale}=c1Selected;
          const mesh=await v11MeshExplorerView(v11Reader,principal,config.deploymentProfile,selectedKristal,locale);
          const context=meshContext(mesh,ds.external.sha,[principal.id,[...new Set(principal.roles||[])].sort()]);
          const totals=meshTotals(mesh);
          const names={fr:'Entités',en:'Entities',es:'Entidades',it:'Entità',fi:'Entiteetit',de:'Entitäten'};
          const lensRef='type:kristal_entity',label=names[locale];
          if(req.method==='GET'&&url.pathname==='/api/bootstrap'){
            if(url.searchParams.has('readerPolicyRef')&&url.searchParams.get('readerPolicyRef')!==context.readerPolicyRef)fail('CONTEXT_UNAVAILABLE','Politique MESH inconnue.',409);
            const entry=meshEntry(mesh,ds.title),sample=meshSearch(mesh,'',0).entities;
            const entities=[...new Map([...(entry?[entry]:[]),...sample].map(e=>[e.id,e])).values()];
            return send({version:versionInfo().version,title:ds.title,description:c1UI(locale).mesh,synthetic:false,context,kristal:selectedKristal,
              registry:{entityTypes:['kristal_entity'],relations:[]},lenses:[{id:lensRef,rootType:'kristal_entity',label:{fr:label,en:label},facets:[],pivots:[]}],entities,
              presentation:{typeLabels:{kristal_entity:label},featuredTypes:[]},policies:[{ref:context.readerPolicyRef,id:'c1:private',label:c1UI(locale).policy,available:true,defaultPageSize:MESH_WINDOW}],
              capabilities:{filters:false,pivots:false,evidence:true,adaptiveNavigation:false,packAdapter:'c1-v11-mesh-window',relations:{}},communication:{available:false,reason:c1UI(locale).disabled},
              readingNotice:{heading:c1UI(locale).heading,text:c1UI(locale).text},
              c1Private:true,c1:{paged:true,identity_count:totals.identities,entity_count:totals.entities,assertion_count:totals.assertions,entrypoint:entry?{id:entry.id}:null,publication_authorized:false,canonical_admission:false},
              v11Available:true,koreographAvailable:false,principal:{id:principal.id,roles:principal.roles,scopes:principal.scopes}});
          }
          if(req.method==='POST'&&['/api/c1/mesh/search','/api/constellation','/api/entity'].includes(url.pathname)){
            if(!req.headers['content-type']?.startsWith('application/json'))fail('INVALID_QUERY','Content-Type application/json requis.',415);
            const b=await body(req);if(!b||typeof b!=='object'||Array.isArray(b))fail('INVALID_QUERY','Objet JSON requis.');
            requireMeshContext(b.context,context);
            if(url.pathname==='/api/c1/mesh/search')return send({...meshSearch(mesh,b.q??'',b.offset),context,publication_authorized:false});
            const graph=url.pathname==='/api/constellation',id=graph?b.focus?.id:b.id;
            if(graph&&(b.focus?.kind!=='entity'||b.groupId||b.lensRef!==lensRef||b.c1Neighbors!==true))fail('INVALID_QUERY','MESH : exploration des concepts directs uniquement.',400);
            const limit=graph?(b.limit??24):24;
            if(graph&&(!Number.isInteger(limit)||limit<3||limit>25))fail('INVALID_QUERY','Nombre de satellites invalide.',400);
            const w=meshWindow(mesh,id,b.meshOffset,ds.title);
            let value;
            if(w.pack){
              const e=new Engine(w.pack,{roles:principal.roles||[],secret:engine.secret,maxOperations:engine.limits.maxOperations,deadlineMs:engine.limits.deadlineMs,cacheSize:4});
              const localContext=e.context();
              value=graph?e.constellation({context:localContext,focus:{kind:'entity',id},lensRef,groupId:null,limit,c1Neighbors:true},loadLenses(e,false)):e.entity(id,localContext);
              if(!graph){value.relationLabels=Object.fromEntries(w.pack.registry.relations.map(r=>[r.id,r.label.fr]));value.entityLabels=Object.fromEntries(w.pack.entities.map(e=>[e.id,e.label]));}
            }else{
              value=graph?{schemaVersion:'0.1',context,focus:{kind:'entity',id},groupId:null,center:{id:`entity:${id}`,kind:'entity',label:w.entity.label,description:w.entity.description},satellites:[],limit,totalCandidates:0,truncated:false}:{entity:w.entity,assertions:[],sources:[],relationLabels:{}};
            }
            value={...value,...(graph?{context}:{}),meshPage:w.page};
            if(graph)validate('constellation-response',value);
            if(Buffer.byteLength(JSON.stringify(value),'utf8')>4_000_000)fail('V11_BUDGET_EXCEEDED','Voisinage MESH trop volumineux.',422);
            return send(value);
          }
          fail('NOT_FOUND','MESH : fonctionnalité non disponible en lecture paginée.',404);
        }
        const runtime = c1Selected?c1Runtime(principal,c1Selected):await runtimeFor(principal, selectedKristal);
        const requestEngine = runtime.engine;
        const requestLenses = runtime.lenses;
        if(req.method==='GET' && url.pathname==='/api/kompiler/capabilities') {
          requireScope(principal,'read'); requireScope(principal,'kompiler');
          return send(await kompiler.capabilities());
        }
        if(req.method==='GET' && ['/api/bootstrap','/api/capabilities'].includes(url.pathname)) {
          requireScope(principal,'read');
          const requestedPolicyRef=url.searchParams.get('readerPolicyRef');
          const bootContext=requestedPolicyRef ? requestEngine.context(requestedPolicyRef) : requestEngine.context();
          // scope() validates the requested policy before any registry/Lens metadata is exposed.
          requestEngine.scope(bootContext);
          const communication=c1Explorer?{available:false,reason:c1UI(c1Selected?.locale).disabled}:await semantik.capabilities(); const bootStart=performance.now(); const boot=requestEngine.bootstrap(requestLenses,bootContext); observe('bootstrap_duration_ms',performance.now()-bootStart); boot.capabilities.sa=communication.available;
          if(currentReader){const copy=currentUI(c1Selected.locale);boot.readingNotice={heading:copy.policy,text:copy.description};boot.c1Private=true;boot.currentFederation=true;boot.c1=requestEngine.pack.integration.c1;boot.currentSources=currentReader.native(selectedKristal,c1Selected.locale);}
          else if(c1Explorer){boot.readingNotice={heading:c1UI(c1Selected?.locale).heading,text:c1UI(c1Selected?.locale).text};boot.c1Private=true;boot.c1=requestEngine.pack.integration.c1;}
          return send(url.pathname==='/api/bootstrap'?{...boot,communication,kristal:selectedKristal,v11Available:config.deploymentProfile==='local'&&Boolean(v11Reader?.principals?.has(principal.id)),koreographAvailable:!c1Explorer&&config.deploymentProfile==='local'&&principal.id!=='anonymous'&&process.env.KONSTELLATION_KOREOGRAPH!=='off',principal:{id:principal.id,roles:principal.roles,scopes:principal.scopes}}:{...boot.capabilities,communication});
        }
        if(req.method!=='POST') fail('NOT_FOUND','Endpoint introuvable.',404);
        if(url.pathname.startsWith('/api/sa')) requireScope(principal,'sa'); else requireScope(principal,'read');
        if(url.pathname.startsWith('/api/kompiler/')) requireScope(principal,'kompiler');
        if(!req.headers['content-type']?.startsWith('application/json')) fail('INVALID_QUERY','Content-Type application/json requis.',415);
        const b=await body(req, url.pathname==='/api/kompiler/projection'?1_500_000:65536); if(!b||typeof b!=='object'||Array.isArray(b)) fail('INVALID_QUERY','Objet JSON requis.');
        switch(url.pathname){
          case '/api/kompiler/validate': return send(await kompiler.validate(b));
          case '/api/kompiler/run': return send(await kompiler.run(b));
          case '/api/kompiler/projection': return send(await kompiler.projection(b.context_pack,b.surface_id));
          case '/api/query': {
            const t=performance.now(); const value=requestEngine.query(b.query,b.cursor); observe('query_evaluation_duration_ms',performance.now()-t); observe('result_set_size',value.total?.value||0); return send(value);
          }
          case '/api/facets': return send(requestEngine.facets(b.query,b.relations));
          case '/api/entity': return send(requestEngine.entity(b.id,b.context));
          case '/api/constellation': return send(requestEngine.constellation(b,requestLenses));
          case '/api/navigation/plan': {
            const t=performance.now(); const value=requestEngine.navigationPlan(b,requestLenses); observe('navigation_planning_duration_ms',performance.now()-t); increment('navigation_recipe_selected_total',{recipe:value.primaryRecipeId}); return send(value);
          }
          case '/api/navigation/project': {
            const t=performance.now(); const value=requestEngine.navigationProjection(b,requestLenses); observe('navigation_projection_duration_ms',performance.now()-t,{renderer:value.rendererId}); increment('navigation_projection_total',{recipe:value.recipeId,renderer:value.rendererId,truncated:Boolean(value.truncated)}); return send(value);
          }
          case '/api/evidence': return send(requestEngine.evidence(b.ids,b.context));
          case '/api/validate-state': {
            const migrated=requestEngine.migrateExplorationState(b,requestLenses); requestEngine.check(migrated.state.query); requestEngine.scope(migrated.state.query.context);
            return send({valid:true,...migrated});
          }
          case '/api/sa/request': return send(semantik.request(requestEngine,b));
          case '/api/sa': return send(await semantik.render(requestEngine,b));
          default: fail('NOT_FOUND','Endpoint introuvable.',404);
        }
      }
      if(!['GET','HEAD'].includes(req.method)) fail('NOT_FOUND','Introuvable.',404);
      if(currentReader&&decodeURIComponent(url.pathname).startsWith('/kristals-publics'))fail('NOT_FOUND','Unavailable in current private mode.',404);
      if(url.pathname==='/kristals-publics'||url.pathname==='/kristals-publics/') {
        status=302;res.writeHead(302,{'Location':'/kristals-publics/index.html','Cache-Control':'no-store'});return res.end();
      }
      if(url.pathname==='/kristals-publics/data/catalog.json'||
        /^\/kristals-publics\/data\/pack-[a-f0-9]{64}\.json$/.test(url.pathname)) {
        let bytes;
        try {bytes=await publicKristalsProvider.serve(url.pathname);}
        catch(error) {log('warn','public_catalog_read_error',{reason:String(error?.message||error).slice(0,180)});
          fail('PUBLIC_CATALOG_UNAVAILABLE','Lecture du catalogue public temporairement indisponible ou non conforme.',502);}
        status=200;res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Request-ID':rid});
        if(req.method==='HEAD')return res.end();return res.end(bytes);
      }
      const pathname=decodeURIComponent(url.pathname);
      // Astro builds /v11 into dist/v11/index.html. Guard the resolved file,
      // not only the literal URL: encoded paths or doubled slashes cannot
      // bypass the v11 local-only boundary.
      const isV11Entry=pathname==='/v11'||pathname==='/v11/';
      const staticPath=isV11Entry?'/v11/index.html':pathname;
      const file=path.resolve(dist,'.'+(staticPath==='/'?'/index.html':staticPath));
      if(!file.startsWith(path.resolve(dist)+path.sep)) fail('NOT_FOUND','Introuvable.',404);
      const localV11Dir=path.resolve(dist,'v11');
      const isV11File=file===localV11Dir||file.startsWith(localV11Dir+path.sep);
      if(isV11File&&(config.deploymentProfile!=='local'||!v11Reader?.principals?.has(config.localPrincipal?.id)))
        fail('NOT_FOUND','Lecteur v11 disponible uniquement sur une instance locale configurée.',404);
      if(!fs.existsSync(file)||!fs.statSync(file).isFile()) fail('NOT_FOUND','Page introuvable. Exécutez npm run build.',404);
      res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':pathname.startsWith('/_astro/')?'public, max-age=31536000, immutable':'no-cache','X-Request-ID':rid});
      if(req.method==='HEAD') return res.end(); fs.createReadStream(file).pipe(res);
    } catch(error) {
      if(res.headersSent){res.destroy();return;} const known=error instanceof AppError; status=known?error.status:500;
      increment('http_errors_total',{endpoint,code:known?error.code:'INTERNAL_ERROR'});
      log(known&&status<500?'warn':'error','request_error',{requestId:rid,principalId:principal?.id||null,endpoint,status,code:known?error.code:'INTERNAL_ERROR',message:known?error.message:String(error?.message||error)});
      send({error:{code:known?error.code:'INTERNAL_ERROR',message:known?error.message:'Erreur interne.',requestId:rid,...(known&&error.details?{details:error.details}:{})}},status);
    } finally {
      const duration=performance.now()-started; increment('http_requests_total',{endpoint,status}); observe('http_request_duration_ms',duration,{endpoint,status}); gauge('process_heap_used_bytes',process.memoryUsage().heapUsed);
      log('info','request_complete',{requestId:rid,principalId:principal?.id||null,endpoint,status,durationMs:Math.round(duration*100)/100});
    }
  });
  server.requestTimeout=10000; server.headersTimeout=12000;
  server.on('close',()=>log('info','server_closed'));
  server.on('close',()=>ku5fRoute.close()); // KU5-F lifecycle
  return server;
}

if(process.argv[1]&&import.meta.url.startsWith('file:')&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  const config=loadConfig();
  const currentConfig=process.env.KONSTELLATION_CURRENT_CONFIG;
  if(currentConfig&&process.env.KONSTELLATION_V11_CONFIG)fail('INVALID_CONFIG','Select either current or historical reader, not both.',500);
  const currentReader=currentConfig?await loadCurrentReader(currentConfig,process.env.KONSTELLATION_CURRENT_SHA):null;
  const c1Explorer=Boolean(currentReader)||process.env.KONSTELLATION_C1_EXPLORER==='true';
  const backendConfig=c1Explorer?null:(process.env.KONSTELLATION_BACKEND_CONFIG || null);
  const pack=c1Explorer?readJson(path.join(ROOT,'data/neutral.pack.json')):backendConfig?await loadIntegration(backendConfig):loadPack();
  const selection=backendConfig?listIntegrationKristals(backendConfig):{selectable:false,defaultKristal:null,items:[]};
  const collection=selection.selectable?{
    ...selection, source:readJson(backendConfig).adapter,
    loadPack:(kristal)=>loadIntegrationKristal(backendConfig,kristal),
  }:null;
  const engine=new Engine(pack,{roles:(process.env.KONSTELLATION_ROLES||'public').split(','),...(process.env.KONSTELLATION_CURSOR_SECRET?{secret:process.env.KONSTELLATION_CURSOR_SECRET}:{})});
  const semantik=new SemantikAdapter(!c1Explorer&&process.env.KONSTELLATION_SA_CONFIG?readJson(process.env.KONSTELLATION_SA_CONFIG):null);
  if(process.env.KONSTELLATION_V11_CONFIG && !['127.0.0.1','::1','localhost'].includes(config.host)) fail('INVALID_CONFIG','Le lecteur V11 privé exige une adresse loopback.',500);
  const v11Reader=loadV11Config(process.env.KONSTELLATION_V11_CONFIG||null,config.deploymentProfile);
  const server=createServer({engine,semantik,config,collection,v11Reader,c1Explorer,currentReader});
  const shutdown=(signal)=>{log('info','shutdown_requested',{signal}); server.close(()=>process.exit(0)); setTimeout(()=>process.exit(1),5000).unref();};
  process.on('SIGTERM',()=>shutdown('SIGTERM')); process.on('SIGINT',()=>shutdown('SIGINT'));
  server.listen(config.port,config.host,()=>log('info','server_started',{host:config.host,port:config.port,profile:config.deploymentProfile}));
}
