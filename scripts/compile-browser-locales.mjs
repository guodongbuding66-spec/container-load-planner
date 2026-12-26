import {build} from "esbuild";
import ts from "typescript";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";

// Run the production lookup with its actual precedence, aliases and fallback.
// Domain keys are literal strings (in tables, tuple arrays and comparisons).
// The locale supplements already contain only one language each.
export async function compileBrowserLocales(directory) {
  const {outputFiles,metafile}=await build({
    stdin:{contents:'export * from "./ui-locales.ts";export * from "./ui-supplement.ts";',
      resolveDir:join(process.cwd(),"lib/packing"),loader:"ts"},
    metafile:true,bundle:true,platform:"node",format:"esm",write:false
  });
  const ui=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].contents).toString("base64"));
  const keys=new Set();
  for(const file of Object.keys(metafile.inputs)) {
    if(!file.endsWith(".ts")||file.includes("/ui-supplement/")) continue;
    const visit=node=>{
      if(ts.isStringLiteralLike(node)||ts.isIdentifier(node)&&ts.isPropertyAssignment(node.parent)&&node.parent.name===node) keys.add(node.text);
      ts.forEachChild(node,visit);
    };
    visit(ts.createSourceFile(file,await readFile(file,"utf8"),ts.ScriptTarget.Latest,true));
  }
  const files={};
  for(const {code} of ui.SUPPORTED_LANGUAGES) {
    if(code==="en"||code==="zh") continue;
    await ui.prepareUiLanguage(code);
    const supplement=await readFile("lib/packing/ui-supplement/"+code+".ts","utf8");
    const file=ts.createSourceFile("supplement.ts",supplement,ts.ScriptTarget.Latest);
    const labels=file.statements.find(ts.isVariableStatement)?.declarationList.declarations[0]?.initializer;
    if(!labels||!ts.isObjectLiteralExpression(labels)||!labels.properties.length) throw Error("Unexpected locale table "+code);
    const dictionary=Object.create(null);
    const candidates=new Set(keys);
    for(const property of labels.properties) {
      if(!ts.isPropertyAssignment(property)||!ts.isStringLiteralLike(property.name)) throw Error("Expected literal locale key in "+code);
      candidates.add(property.name.text);
    }
    for(const key of candidates) {
      const label=ui.translateLocaleFromEnglish(key,code);
      if(label!==undefined) dictionary[key]=label;
    }
    const packed=JSON.stringify(dictionary);
    const restored=JSON.parse(packed);
    for(const key of candidates) {
      const expected=ui.translateLocaleFromEnglish(key,code);
      if((Object.hasOwn(restored,key)?restored[key]:undefined)!==expected) throw Error("Locale round trip failed for "+code+" "+key);
    }
    const path=join(directory,code+".mjs");
    await writeFile(path,"export default JSON.parse("+JSON.stringify(packed)+");\n");
    files[code]=path;
    console.log("[language]",code,Object.keys(dictionary).length,"labels checked against",candidates.size,"literals");
  }
  return files;
}
