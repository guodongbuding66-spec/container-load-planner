import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {stat,realpath} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.woff':'font/woff','.wasm':'application/wasm','.webmanifest':'application/manifest+json'};
/** Serve the actual Next static export, not a mock or SPA catch-all. */
export async function startStaticRelease(root,port=0){
 const base=await realpath(root);
 const server=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
   const raw=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
   const path=resolve(base,'.'+raw);
   if(path!==base&&!path.startsWith(base+sep)){res.writeHead(403);res.end();return;}
   const candidates=[path,resolve(path,'index.html'),path+'.html'];
   for(const candidate of candidates){
    if(candidate!==base&&!candidate.startsWith(base+sep))continue;
    try{const file=await realpath(candidate);if(!file.startsWith(base+sep))continue;const info=await stat(file);if(!info.isFile())continue;
     res.writeHead(200,{'Content-Type':types[extname(file)]??'application/octet-stream','Content-Length':info.size,'Cache-Control':'no-store'});
     if(req.method==='HEAD')res.end();else createReadStream(file).on('error',()=>res.destroy()).pipe(res);return;
    }catch{/* Try the next exported route form. */}
   }
   res.writeHead(404,{'Content-Type':'text/plain'});res.end('Not found');
  }catch{res.writeHead(400);res.end('Invalid request');}
 });
 await new Promise((yes,no)=>{server.once('error',no);server.listen(port,'127.0.0.1',yes);});
 return {server,url:`http://127.0.0.1:${server.address().port}`,close:()=>new Promise((yes,no)=>server.close(e=>e?no(e):yes()))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const release=await startStaticRelease(process.argv[2]??'out',Number(process.argv[3]??4173));console.log(release.url);}
