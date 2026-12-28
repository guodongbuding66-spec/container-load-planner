import {build} from "esbuild";
import ts from "typescript";
import {readdir, readFile, writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {splitWorkbenchSteps} from "./compile-workbench-steps.mjs";

// Only move a string behind a panel that actually waits for its dictionary.
// If another module or route can use it earlier, keep it in the initial pack.
// The fallback for new keys, computed labels and unrecognized imports is eager.
function boundaries(tree) {
  const imports = new Map();
  function visit(node) {
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        ts.isStringLiteral(node.arguments[0])) {
      const specifier = node.arguments[0].text;
      let scope;
      for (let parent = node.parent; parent; parent = parent.parent) {
        if (!ts.isCallExpression(parent) || !ts.isIdentifier(parent.expression) ||
            parent.expression.text !== "deferredPanel") continue;
        const options = parent.arguments[1];
        const key = options && ts.isObjectLiteralExpression(options) && options.properties
          .find(p => ts.isPropertyAssignment(p) && p.name.text === "localeStep")?.initializer;
        if (key && ts.isStringLiteral(key)) scope = key.text;
        break;
      }
      if (imports.has(specifier) && imports.get(specifier) !== scope) scope = undefined;
      imports.set(specifier,scope);
    }
    ts.forEachChild(node,visit);
  }
  visit(tree);
  return imports;
}

function assign(map, key, group) {
  if (!map.has(key)) map.set(key, group);
  else if (map.get(key) !== group) map.set(key, null);
}

export async function localeSteps(english) {
  const entries=(await readdir("app",{recursive:true}))
    .filter(f=>/(^|[\\/])(page|layout|error|not-found|loading|template)\.tsx$/.test(f))
    .map(f=>"app/"+f.replaceAll("\\","/"));
  // Analyze the exact Pages boundaries, including the generated views. Hook
  // bodies and other callbacks retained by the controller stay eager. Treat
  // each ?step module as TSX so its labels belong to its own guarded import.
  const app="components/packing-app.tsx";
  const {entry,pages}=splitWorkbenchSteps(await readFile(app,"utf8"));
  const views=new Map([[app,entry],...[...pages].map(([id,text])=>[app+"?step="+id,text])]);
  // Trace actual browser resolution (including package.json's browser aliases)
  // and the transitive imports of each panel, not just the panel source text.
  const {metafile:{inputs}}=await build({
    entryPoints:entries, platform:"browser", bundle:true, packages:"external",
    outdir:"locale-analysis", write:false, format:"esm", metafile:true,
    loader:{".css":"empty"}, define:{"process.env.NEXT_PUBLIC_PACKED_LOCALES":'"1"'},
    plugins:[{name:"workbench-views",setup(api) {
      api.onLoad({filter:/[\\/]packing-app\.tsx$/},({path,suffix})=>{
        if(path!==resolve(app)) return;
        const contents=views.get(app+suffix);
        if(!contents)throw Error("Unknown workbench language boundary "+suffix);
        return {contents,loader:"tsx"};
      });
    }}],
  });
  // Do not retain the whole application's TypeScript trees while generating
  // the locale packs. Only keep the small edge map and the literal strings.
  const scopes=new Map(),literals=new Map(),notices=new Set();
  for (const file of Object.keys(inputs)) {
    if ((!views.has(file) && !/\.[jt]sx?$/.test(file)) || file.startsWith("lib/packing/ui-supplement/") ||
        file==="lib/packing/ui-language.ts" || file==="lib/packing/ui-locales.ts") continue;
    const text=views.get(file)??await readFile(file,"utf8");
    const tree=ts.createSourceFile(views.has(file)?app:file,text,ts.ScriptTarget.Latest,true);
    if (text.includes("localeStep")) scopes.set(file,boundaries(tree));
    const keys=new Set();
    function visit(node,persistent=false) {
      // The status strip lives outside the current view and survives a
      // language switch after navigation. Keep those messages available.
      if(views.has(file)&&ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&
        ["setMessage","submitPacking","setWorkspaceConfirmation"].includes(node.expression.text)) persistent=true;
      const target=persistent?notices:keys;
      if (ts.isStringLiteralLike(node) || ts.isJsxText(node)) target.add(node.text.trim());
      if (ts.isTemplateExpression(node)) target.add((node.head.text+node.templateSpans
        .map((s,i)=>"{"+i+"}"+s.literal.text).join("")).trim());
      ts.forEachChild(node,child=>visit(child,persistent));
    }
    visit(tree);
    literals.set(file,keys);
  }
  const modules=new Map();
  function mark(file, group) {
    if (!literals.has(file)) return;
    if (modules.has(file) && (!modules.get(file) || modules.get(file)===group)) return;
    assign(modules,file,group);
    for (const edge of inputs[file].imports) {
      if (edge.external) continue;
      const section = edge.kind==="dynamic-import" && scopes.get(file)?.get(edge.original);
      mark(edge.path,section || modules.get(file));
    }
  }
  // The root shell, including the language switch, is shared. All pages
  // other than /app wait for the site dictionary in SiteLanguage. The
  // tutorial inside /app uses the same scope as the public help pages.
  for (const entry of entries) mark(entry,
    entry==="app/layout.tsx" || entry.startsWith("app/app/") ||
    !entry.endsWith("/page.tsx") ? null : "site");
  const labels = new Map();
  for(const key of notices) {
    assign(labels,key,null);
    if(Object.hasOwn(english,key))assign(labels,english[key].trim(),null);
  }
  for (const [file,group] of modules) {
    for (const key of literals.get(file)) {
      assign(labels,key,group);
      if (Object.hasOwn(english,key)) assign(labels,english[key].trim(),group);
    }
  }
  return {labels,modules};
}

export async function emitSteps(directory,code,dictionary,tables,tableSources,scopes) {
  const chunks=new Map();
  function chunk(name) {
    if (!/^[a-z]+$/.test(name)) throw Error("Unexpected dictionary section "+name);
    if (!chunks.has(name)) chunks.set(name,{keys:[],values:[],tables:[]});
    return chunks.get(name);
  }
  for (const [key,value] of Object.entries(dictionary)) {
    const scope=scopes.labels.get(key);
    if (!scope) continue;
    const part=chunk(scope);
    part.keys.push(key);
    part.values.push(value);
    delete dictionary[key];
  }
  const initial=tables.map((table,index)=>{
    const scope=scopes.modules.get(tableSources[index]);
    if (!scope) return table;
    chunk(scope).tables.push([index,table]);
    return null;
  });
  const loaders=[];
  for (const [name,part] of chunks) {
    const file=code+"-"+name+".mjs";
    await writeFile(join(directory,file),"export const packed=JSON.parse("+JSON.stringify(JSON.stringify(part))+");\n");
    loaders.push(name+':()=>import(/* webpackChunkName: "dict-'+name+'-'+code+'" */ "./'+file+'")');
  }
  if (!["cargo","review","mix","account","planning","tools","site"].every(step=>chunks.has(step)))
    throw Error("Missing step translation boundaries for "+code);
  return {initial, loaders:"export const sections={"+loaders.join(",")+"};\n"};
}
