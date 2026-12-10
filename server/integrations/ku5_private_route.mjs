// Reader-local adapter. All private paths are supplied by the trusted parent environment.
import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';
const digest=b=>createHash('sha256').update(b).digest('hex');
function checked(p,h){if(!path.isAbsolute(p)||!/^[a-f0-9]{64}$/.test(h)||path.relative(fs.realpathSync(p),path.resolve(p))!=='')throw Error('pin');const b=fs.readFileSync(p);if(digest(b)!==h)throw Error('pin');return b;}
const deny=(status=403,code='KNOWLEDGE_ACCESS_DENIED')=>Object.assign(Error(code),{status,code});
export const isKnowledgeRoute=p=>p.startsWith('/api/knowledge/v1/');
export function readerRoute(reader,env=process.env){
  const file=env.KOA_KU5F_CONFIG,sha=env.KOA_KU5F_SHA256,enabled=env.KOA_KU5F_ENABLE==='1';let route=null,opening=null,closed=false;
  const authorize=(r,ctx)=>{
    if(reader==='kon'){
      if(ctx.config.deploymentProfile!=='local'||!['127.0.0.1','::1','localhost'].includes(ctx.config.host)||ctx.principal?.id!=='local-user'||!ctx.catalog||ctx.catalog.publication_authorized!==false)throw deny();
      if(!env.KONSTELLATION_V11_CONFIG||path.relative(path.resolve(env.KONSTELLATION_V11_CONFIG),r.source.path)!=='')throw deny();
      if(JSON.stringify(ctx.catalog.datasets.map(x=>x.id).sort())!==JSON.stringify([...r.notions].sort())||r.documents.length)throw deny();
      const expected=JSON.parse(checked(r.source.path,r.source.sha256));
      if(!Array.isArray(ctx.v11Reader?.datasets)||!ctx.v11Reader.principals?.has(ctx.principal.id)||ctx.v11Reader.datasets.length!==expected.datasets.length)throw deny();
      for(const d of expected.datasets){const loaded=ctx.v11Reader.datasets.find(x=>x.id===d.id);if(!loaded||!loaded.inputs||['graph','registry','catalog','crosswalk'].some(k=>typeof loaded.inputs[k]!=='string'||path.relative(path.resolve(loaded.inputs[k]),path.resolve(d[k]))!==''))throw deny();}
    }else{
      if(path.relative(ctx.root,path.dirname(path.dirname(r.source.path)))!==''||!fs.existsSync(path.join(ctx.root,'PRIVATE-DO-NOT-PUBLISH.txt')))throw deny();
    }
  };
  return {async handle(req,pathname,ctx){
    if(!enabled||closed||!file||!sha)throw deny(404,'KNOWLEDGE_DISABLED');
    if(!opening)opening=(async()=>{const c=JSON.parse(checked(file,sha));checked(c.client.path,c.client.sha256);const m=await import(pathToFileURL(c.client.path).href);if(closed)throw deny(503,'KNOWLEDGE_CLOSED');route=m.createRoute({reader,configFile:file,configSha:sha,authorize});return route;})();
    try{return await (await opening).handle(req,pathname,ctx);}catch(e){if(Number.isInteger(e.status)&&[400,403,404,405,413,415,429,503,504].includes(e.status)&&/^KNOWLEDGE_[A-Z_]+$/.test(e.code))throw e;throw deny(503,'KNOWLEDGE_UNAVAILABLE');}
  },close(){closed=true;route?.close();}};
}
