import { createHash } from "node:crypto";
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { join, extname, sep } from "node:path";
import { gzipSync } from "node:zlib";

const types = {
  ".js":"text/javascript; charset=utf-8", ".css":"text/css; charset=utf-8",
  ".woff2":"font/woff2", ".woff":"font/woff", ".wasm":"application/wasm",
  ".webp":"image/webp", ".svg":"image/svg+xml", ".png":"image/png",
  ".webmanifest":"application/manifest+json"
};

// Build exclusively from exported public assets. Never save responses from a user's session.
export async function packOffline(root) {
  const files = (await readdir(root, {recursive:true})).map(name => name.split(sep).join("/"))
    .filter(name => /^(?:_next\/static\/(?!offline\/)|workbench-pbr\/|landing-studio\/maps\/|model-codecs\/|pallet-specimen\/|favicon\.svg$|manifest\.webmanifest$)/.test(name) && Object.hasOwn(types,extname(name))).sort();
  const html = (await readFile(join(root,"app.html"),"utf8")).replace(/<meta name="cargofit-offline" content="[a-f0-9]{64}"\/>/g,"");
  if (!html.includes("<head>") || !files.some(name=>name.endsWith(".js"))) throw Error("Incomplete app export");
  const security = (await readFile(join(root,"_headers"),"utf8")).split(/\r?\n\r?\n/)[0];
  const headers = Object.fromEntries(security.split(/\r?\n/).slice(1).map(line => line.trim().split(/: (.*)/,2)));
  // The two hosts deliberately have different camera policies.
  if(process.env.VERCEL) headers["Permissions-Policy"]="camera=(), microphone=(), geolocation=()";
  if (!headers["Content-Security-Policy"]) throw Error("Missing security policy");
  const chunks = [Buffer.from(html)];
  const index = [["/app","text/html; charset=utf-8",chunks[0].length]];
  for (const name of files) {
    const bytes = await readFile(join(root,name));
    index.push(["/"+name,types[extname(name)],bytes.length]);
    chunks.push(bytes);
  }
  const archive = gzipSync(Buffer.concat([Buffer.from(JSON.stringify({headers,index})+"\n"),...chunks]));
  if(archive.length > 24*1024*1024) throw Error("Workbench archive exceeds size budget");
  const version = createHash("sha256").update(archive).digest("hex");
  const dir = join(root,"_next/static/offline");
  await mkdir(dir,{recursive:true});
  await writeFile(join(dir,version+".bin"),archive);
  await writeFile(join(root,"app.html"),html.replace("<head>",'<head><meta name="cargofit-offline" content="'+version+'"/>'));
  console.log("[offline]",version,index.length,archive.length);
  return version;
}
