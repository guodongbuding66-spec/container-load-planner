/** Static inventory, not a claim of complete runtime localization. */
import { createRequire } from 'node:module';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { prepareUiLanguage } from '../lib/packing/ui-supplement.ts';
import { ENGLISH } from '../lib/packing/ui-language.ts';
import { SUPPORTED_LANGUAGES, translateLocaleFromEnglish } from '../lib/packing/ui-locales.ts';
const require = createRequire(import.meta.url);
const ts = require(process.env.CARGOFIT_TYPESCRIPT_PATH || 'typescript');
const locales = SUPPORTED_LANGUAGES.map(l=>l.code).filter(l=>l!=='zh'&&l!=='en');
const cjk = /[\u3400-\u9fff]/u;
const slots = s => [...s.matchAll(/\{\d+\}/g)].map(m=>m[0]).sort().join('|');
const literal = n => n && (ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : undefined;
export function extractLabels(source,file='fixture.tsx') {
 const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 const entries=[],dynamic=[],raw=[];
 const loc=n=>({file,line:ast.getLineAndCharacterOfPosition(n.getStart(ast)).line+1});
 function visit(n){
  if(ts.isCallExpression(n)&&ts.isIdentifier(n.expression)&&n.expression.text==='tr'){
   const zh=literal(n.arguments[0]),en=literal(n.arguments[1]);
   if(zh===undefined||(n.arguments.length>1&&en===undefined))dynamic.push({...loc(n),kind:'tr'});
   else entries.push({...loc(n),source:zh,explicit:en,kind:'tr'});
  }
  if(ts.isTaggedTemplateExpression(n)&&ts.isIdentifier(n.tag)&&n.tag.text==='tt'){
   const t=n.template;
   const text=ts.isNoSubstitutionTemplateLiteral(t)?t.text:t.head.text+t.templateSpans.map((p,i)=>`{${i}}${p.literal.text}`).join('');
   entries.push({...loc(n),source:text,kind:'tt'});
  }
  // Candidate-only: raw text may be a brand, unit, data, or intentional English.
  if(ts.isJsxText(n)&&/[\p{L}]/u.test(n.getText(ast).trim()))raw.push({...loc(n),text:n.getText(ast).trim()});
  if(ts.isJsxAttribute(n)&&['title','aria-label','placeholder','alt'].includes(n.name.getText(ast))&&literal(n.initializer)!==undefined&&/[\p{L}]/u.test(literal(n.initializer)))raw.push({...loc(n),text:literal(n.initializer)});
  ts.forEachChild(n,visit);
 }
 visit(ast); return {entries,dynamic,raw};
}
export function auditEntries(entries){
 const keys=new Map(),missingEnglish=[],placeholderIssues=[];
 for(const e of entries){
  const src=e.source.trim(), en=(e.explicit??(Object.hasOwn(ENGLISH,src)?ENGLISH[src]:src)).trim();
  if(cjk.test(en)){missingEnglish.push(e);continue;}
  if(slots(src)!==slots(en))placeholderIssues.push({...e,locale:'en',translation:en});
  if(!keys.has(en))keys.set(en,[]); keys.get(en).push({file:e.file,line:e.line});
 }
 const byLocale=Object.fromEntries(locales.map(l=>[l,{translated:0,missing:0,sameAsEnglish:0,missingKeys:[],placeholderIssues:[]} ]));
 for(const [key,locations] of [...keys].sort(([a],[b])=>a.localeCompare(b,'en'))){
  for(const l of locales){const row=byLocale[l],v=translateLocaleFromEnglish(key,l);if(typeof v!=='string'||!v.trim()){row.missing++;row.missingKeys.push({key,locations});}else{row.translated++;if(v===key)row.sameAsEnglish++;if(slots(v)!==slots(key))row.placeholderIssues.push({key,translation:v,locations});}}
 }
 return {literalOccurrences:entries.length,distinctEnglishKeys:keys.size,missingEnglish,placeholderIssues,byLocale};
}
export function runAudit(root){
 const all={entries:[],dynamic:[],raw:[]};let scannedFiles=0;
 function scan(dir){for(const f of readdirSync(dir,{withFileTypes:true})){const p=join(dir,f.name);if(f.isDirectory())scan(p);else if(/\.tsx?$/.test(f.name)&&! /\.(test|spec|d)\.tsx?$/.test(f.name)){scannedFiles++;const a=extractLabels(readFileSync(p,'utf8'),relative(root,p));for(const k of Object.keys(all))all[k].push(...a[k]);}}}
 for(const dir of ['app','components'])scan(join(root,dir));
 return {scope:'app and components .ts/.tsx; literal tr(), tt templates; dynamic calls and raw JSX candidates reported separately; not runtime coverage',scannedFiles,...auditEntries(all.entries),dynamicCalls:all.dynamic,rawJsxCandidates:all.raw};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){await Promise.all(locales.map(prepareUiLanguage));const report=runAudit(resolve(process.cwd()));if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,2)+'\n'); console.log(JSON.stringify({scannedFiles:report.scannedFiles,literalOccurrences:report.literalOccurrences,distinctEnglishKeys:report.distinctEnglishKeys,missingEnglish:report.missingEnglish.length,placeholderIssues:report.placeholderIssues.length,dynamicCalls:report.dynamicCalls.length,rawJsxCandidates:report.rawJsxCandidates.length,locales:Object.fromEntries(Object.entries(report.byLocale).map(([k,v])=>[k,{translated:v.translated,missing:v.missing,sameAsEnglish:v.sameAsEnglish,placeholderIssues:v.placeholderIssues.length}]))},null,2));}
