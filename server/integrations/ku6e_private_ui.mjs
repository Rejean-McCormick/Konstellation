// Only fixed private assets; no corpus or filesystem browsing.
import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
const prefix='/api/knowledge/ui/';
const assets={'index.html':'text/html; charset=utf-8','app.mjs':'text/javascript; charset=utf-8','controller.mjs':'text/javascript; charset=utf-8','knowledge_presentation.mjs':'text/javascript; charset=utf-8','knowledge_presentation_model.mjs':'text/javascript; charset=utf-8','knowledge_source_presentation.mjs':'text/javascript; charset=utf-8','knowledge_localization.mjs':'text/javascript; charset=utf-8','style.css':'text/css; charset=utf-8','structure.json':'application/json; charset=utf-8'};
export const isKU6UI=p=>p.startsWith(prefix);
const loop=x=>['127.0.0.1','::1','::ffff:127.0.0.1'].includes(x);
const checked=(p,h)=>{if(!path.isAbsolute(p)||! /^[a-f0-9]{64}$/.test(h)||path.relative(fs.realpathSync(p),path.resolve(p))!=='')throw Error('pin');const b=fs.readFileSync(p);if(hash(b)!==h)throw Error('pin');return b;};
export function serveKU6UI(req,res,pathname,reader,ctx,env=process.env){
 const end=(status)=>res.writeHead(status,{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8','X-Content-Type-Options':'nosniff'}).end();
 if(env.KOA_KU6E_ENABLE!=='1'||env.KOA_KU5F_ENABLE!=='1')return end(404);
 const host=req.headers.host,port=req.socket.localPort;
 if(!loop(req.socket.remoteAddress)||!loop(req.socket.localAddress)||![`127.0.0.1:${port}`,`localhost:${port}`,`[::1]:${port}`].includes(host)||Object.keys(req.headers).some(k=>k==='forwarded'||k.startsWith('x-forwarded-')||k==='via')||(req.headers.origin!==undefined&&req.headers.origin!==`http://${host}`)||['cross-site','same-site'].includes(req.headers['sec-fetch-site']))return end(403);
 if(req.method!=='GET'&&req.method!=='HEAD')return end(405);
 if(reader==='kon'&&(ctx.config.deploymentProfile!=='local'||ctx.principal?.id!=='local-user'||!loop(ctx.config.host)&&ctx.config.host!=='localhost'))return end(403);
 let b,type;try{
 const m=JSON.parse(checked(env.KOA_KU6E_MANIFEST,env.KOA_KU6E_SHA256));if(m.format!=='koa.ku6e-private-ui/1'||m.publication_authorized!==false||m.ku5f.path!==env.KOA_KU5F_CONFIG||m.ku5f.sha256!==env.KOA_KU5F_SHA256)throw Error('config');
 const c=JSON.parse(checked(m.ku5f.path,m.ku5f.sha256));const r=c.readers[reader];if(!r)throw Error('reader');
 if(reader==='light'&&(path.relative(ctx.root,path.dirname(path.dirname(r.source.path)))!==''||!fs.existsSync(path.join(ctx.root,'PRIVATE-DO-NOT-PUBLISH.txt'))))return end(403);
 if(reader==='kon'&&(env.KONSTELLATION_V11_CONFIG!==r.source.path||!ctx.catalog||ctx.catalog.publication_authorized!==false||JSON.stringify(ctx.catalog.datasets.map(d=>d.id).sort())!==JSON.stringify([...r.notions].sort())))return end(403);
 const file=pathname.slice(prefix.length)||'index.html';if(!Object.hasOwn(assets,file))return end(404);type=assets[file];b=checked(path.join(path.dirname(env.KOA_KU6E_MANIFEST),file),m.assets[file]);
 }catch{return end(503);}
 res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"});return res.end(req.method==='HEAD'?undefined:b);
}
