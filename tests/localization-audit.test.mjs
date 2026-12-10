import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {fileURLToPath} from 'node:url';
import {translateUi,interpolateUi,translateDiagnostic} from '../lib/packing/translate-ui.ts';
import {ENGLISH} from '../lib/packing/ui-language.ts';
import {SUPPORTED_LANGUAGES,translateLocaleFromEnglish} from '../lib/packing/ui-locales.ts';
import {extractLabels,auditEntries,runAudit} from '../scripts/audit-localization.mjs';
const langs=SUPPORTED_LANGUAGES.map(l=>l.code).filter(l=>!['zh','en'].includes(l));
const root=fileURLToPath(new URL('..',import.meta.url));
test('unknown prototype properties are ordinary data, never inherited translations',()=>{for(const k of ['__proto__','constructor','toString','hasOwnProperty','valueOf'])for(const {code} of SUPPORTED_LANGUAGES){assert.equal(translateUi(k,code),k);assert.equal(translateLocaleFromEnglish(k,code),undefined);}});
test('dollar replacement tokens in explicit English fallback are literal',()=>{assert.equal(translateUi(' 原文 ','en','$& $$ $` $\''),'$& $$ $` $\'');assert.equal(translateUi(' 原文 ','de','$& $$'),'$& $$'); const key='测试美元替换'; ENGLISH[key]='$& $$ $`'; try{assert.equal(translateUi(' '+key+' ','en'),' $& $$ $` ');assert.equal(translateUi(' '+key+' ','de'),' $& $$ $` ');}finally{delete ENGLISH[key];}});
test('dictionary whitespace and user data remain intact',()=>{assert.equal(translateUi(' 横向占用 ','en'),' Horizontal extent ');assert.equal(translateUi('客户自定义 SKU','de'),'客户自定义 SKU');assert.equal(interpolateUi(['删除 ',''],['SKU $& {0}'],'en'),'Delete SKU $& {0}');});
test('all pallet playback templates resolve with exact values and order in English',()=>{const cases=[[['',' 托'],[4],'4 pallets'],[['整托 ',' / ',' 托'],[2,5],'Full pallets 2 / 5'],[['逐托装柜 · 含 ',' / ',' 箱 · ','% · 柜内 → 箱门'],[10,20,50],'Pallet loading · 10 / 20 cartons · 50% · interior → door'],[['当前第 ',' / ',' 托'],[2,5],'Current pallet 2 / 5'],[['本托 ',' 箱'],[8],'8 cartons on this pallet'],[['托盘坐标 ',' / ',' / ',' mm · 累计 ',' 箱'],[0,100,200,12],'Pallet coordinates 0 / 100 / 200 mm · 12 cartons total'],[['散箱补装 · 第 ',' 箱'],[13],'Loose carton loading · carton 13'],[['坐标 ',' / ',' / ',' mm'],[0,100,200],'Coordinates 0 / 100 / 200 mm']];for(const [parts,values,out] of cases){assert.equal(interpolateUi(parts,values,'en'),out);for(const l of langs){const key=parts.map((part,i)=>part+(i<values.length?`{${i}}`:'' )).join('');const canonical=ENGLISH[key];const localized=translateLocaleFromEnglish(canonical,l);assert.ok(localized,`${l}: ${canonical}`);assert.equal(interpolateUi(parts,values,l),localized.replace(/\{(\d+)\}/g,(_,i)=>String(values[Number(i)])));}}});
test('pallet diagnostic template localizes without mutating source values',()=>{assert.equal(translateDiagnostic('本托 8 箱','en'),'8 cartons on this pallet');assert.equal(translateDiagnostic('本托 8 箱','zh'),'本托 8 箱');assert.equal(translateDiagnostic('底层托盘 25 个，自重 625 kg；货物 Z 坐标已包含托盘高度 144 mm，托盘单独记录，不计入货物箱数。','en'),'25 floor pallets, 625 kg tare. Cargo Z already includes 144 mm pallet height. Pallets are separate records and are excluded from cargo counts.');});
test('AST distinguishes direct literal, template, dynamic and raw markup',()=>{const sample='const x=<div title="Raw label">Raw text{tr("中文", "English")}{tt`第 ${n} 箱`}{tr(name)}{tr("A", fallback)}</div>';const r=extractLabels(sample);assert.deepEqual(r.entries.map(x=>x.source),['中文','第 {0} 箱']);assert.equal(r.dynamic.length,2);assert.equal(r.raw.length,2);assert.ok(r.entries.every(x=>x.line===1));});
test('AST ignores comments and ordinary strings and accepts literal backticks',()=>{const r=extractLabels('// tr("skip")\nconst x="tr(\\"skip\\")";\ntr(`Visible`);');assert.deepEqual(r.entries.map(x=>[x.source,x.line]),[['Visible',3]]);});
test('audit counts unique canonical keys rather than call occurrences and reports missing Chinese fallback',()=>{const r=auditEntries(extractLabels('tr("甲","Workbench");tr("乙","Workbench");tr("没有英文译文的测试内容");').entries);assert.equal(r.literalOccurrences,3);assert.equal(r.distinctEnglishKeys,1);assert.equal(r.missingEnglish.length,1);assert.equal(r.byLocale.de.translated,1);});
test('audit identifies placeholder mismatch and missing locale entries',()=>{const r=auditEntries(extractLabels('tr("测试 {0}","New audit fixture without token");').entries);assert.equal(r.placeholderIssues.length,1);for(const l of langs)assert.equal(r.byLocale[l].missing,1);});
test('retained workbench commands and their variants are translated in all 12 additional locales',()=>{
  const s=readFileSync(new URL('../components/packing-app.tsx',import.meta.url),'utf8');
  const start=s.indexOf('<CommandPalette open=');
  const end=s.indexOf('] as CommandItem[]}',start);
  assert.ok(start>=0 && end>start);
  const palette=s.slice(start,end);
  // Developer documentation is a link to Enterprise Integrations, not a workbench role.
  const required=[
    'role-quick','role-pro','role-packaging','role-field','role-enterprise',
    'demo','step1','step2','step3','step7','space','tools','theme','simple','mm','cm','in','export',
  ].map(id=>'cmd-'+id);
  const commands=[...palette.matchAll(/^\s*\{\s*id:\s*"(cmd-[^"]+)"\s*,[^\n]*/gm)];
  const ids=commands.map(row=>row[1]);
  assert.equal(new Set(ids).size,ids.length,'command IDs are unique');
  assert.ok(!ids.includes('cmd-role-developer'),'developer docs must not be shown as a workbench role');
  for(const id of required)assert.ok(ids.includes(id),`missing command: ${id}`);
  const r=auditEntries(extractLabels('const jsx = '+palette+'] as CommandItem[]}/>','palette.tsx').entries);
  assert.equal(r.missingEnglish.length,0);
  assert.equal(r.placeholderIssues.length,0);
  for(const l of langs){
    assert.deepEqual(r.byLocale[l].missingKeys,[],l);
    assert.deepEqual(r.byLocale[l].placeholderIssues,[],l);
  }
  // Check each group and label separately, including both conditional variants.
  for(const [command,id] of commands){
    const fields=command.match(/group:\s*(.*?),\s*label:\s*(.*?),\s*keywords:/);
    assert.ok(fields,`missing group or label: ${id}`);
    for(const [kind,expression] of [['group',fields[1]],['label',fields[2]]]){
      const a=extractLabels('const value = '+expression+';','palette.tsx');
      const variants=kind==='label' && ['cmd-theme','cmd-simple'].includes(id)?2:1;
      assert.equal(a.dynamic.length,0,`${id} ${kind} must use literals`);
      assert.equal(a.entries.length,variants,`${id} ${kind} needs ${variants} translation(s)`);
      assert.ok(a.entries.every(entry=>entry.source.trim() && entry.explicit?.trim()),`${id} ${kind} needs Chinese and English`);
    }
  }
});
test('static application inventory has no missing English literal or slot mismatch; report remaining locales honestly',()=>{const r=runAudit(root);assert.ok(r.scannedFiles>100);assert.ok(r.distinctEnglishKeys>4000);assert.equal(r.missingEnglish.length,0,JSON.stringify(r.missingEnglish));assert.equal(r.placeholderIssues.length,0);assert.ok(r.dynamicCalls.length>0);for(const l of langs){assert.ok(r.byLocale[l].translated>=58);assert.equal(r.byLocale[l].translated+r.byLocale[l].missing,r.distinctEnglishKeys);assert.equal(r.byLocale[l].placeholderIssues.length,0);}});

const workflowKeys = ["Container", "Packaging", "Cargo", "Layout", "Rules", "Review", "Results", "Floor options", "Loose layout", "Workflow", "Step {0} / {1}", "Loading workflow", "Switch to full 7-step Expert Mode", "Switch to 3-step Simple Mode", "Back", "Next", "Cancel", "Next · Cargo", "Next · Calculate", "Next · Packaging", "Next · Floor options", "Next · Layout", "Next · Loose layout", "Next · Rules", "Next · Review", "Inner length", "Inner width", "Inner height", "Door width", "Door height", "Maximum payload", "Rear door clearance", "Buffer for lashing & doors", "Payload covers cargo, packaging and accessories in the container. Verify the equipment plate and route limits for the shipment.", "When disabled, other cargo cannot be stacked on this product.", "When enabled, this product must stay on the vehicle floor.", "Maximum layers", "0 = automatic by vehicle height", "Loading rules", "Projects and records", "Save local plans, packaging revisions and field records", "Loading optimization", "Set bearing limits, adjust positions and compare containers", "Delivery and warehouse", "Generate customer reports and warehouse instructions", "Plan management and advanced loading tools", "Plan tool categories", "Vehicle inner length", "Vehicle inner width", "Vehicle inner height", "Door opening width", "Door opening height", "Vehicle maximum payload", "Clearance", "Deducted from the usable interior space", "Calculate loading", "Calculate pallets", "Interior, door and payload", "Can support cargo", "0 removes the manual layer cap. Vehicle height, door height, support and payload limits still apply."];
test('curated workflow terminology resolves all 60 keys in every additional language with preserved placeholders',()=>{for(const key of workflowKeys)for(const lang of langs){const v=translateLocaleFromEnglish(key,lang);assert.ok(v?.trim(),`${lang}: ${key}`);assert.deepEqual([...v.matchAll(/\{\d+\}/g)].map(m=>m[0]).sort(),[...key.matchAll(/\{\d+\}/g)].map(m=>m[0]).sort(),`${lang}: ${key}`);assert.equal(translateUi(key,lang),v);}});
test('mobile step counter uses the locale sentence template rather than a dynamically concatenated English fallback',()=>{for(const {code} of SUPPORTED_LANGUAGES){const expected=code==='zh'?'步骤 2 / 7':code==='en'?'Step 2 / 7':translateLocaleFromEnglish('Step {0} / {1}',code).replace('{0}','2').replace('{1}','7');assert.equal(interpolateUi(['步骤 ',' / ',''],[2,7],code),expected);}assert.equal(interpolateUi(['步骤 ',' / ',''],[2,7],'ar'),'الخطوة 2 من 7');});
test('navigation now exposes literal audit keys and all 14 languages have localized steps',()=>{const s=readFileSync(new URL('../components/workflow-steps.tsx',import.meta.url),'utf8');const r=auditEntries(extractLabels(s,'workflow-steps.tsx').entries);assert.equal(r.distinctEnglishKeys,16);for(const lang of langs)assert.equal(r.byLocale[lang].missing,0,lang);assert.equal(extractLabels(s).dynamic.length,0);});
test('workflow tool group names and descriptions have explicit translations, not concatenated fragments',()=>{const s=readFileSync(new URL('../components/workflow-tools.tsx',import.meta.url),'utf8');const r=auditEntries(extractLabels(s,'workflow-tools.tsx').entries);assert.equal(r.distinctEnglishKeys,9);for(const lang of langs)assert.equal(r.byLocale[lang].missing,0,lang);});
test('packaging terminology distinguishes packaging from pallets; dimensions and safety controls preserve meaning',()=>{assert.equal(translateUi('选包装','de','Packaging'),'Verpackung');assert.equal(translateUi('选包装','fr','Packaging'),'Emballage');assert.equal(translateUi('选包装','ja','Packaging'),'梱包');assert.equal(translateUi('柜门宽度','de'),'Breite der Türöffnung');assert.equal(translateUi('最大净载重','zh-TW','Maximum payload'),'最大淨載重');assert.equal(translateUi('关闭后，其他箱体不能放在此产品上方','de'),'Wenn deaktiviert, darf keine andere Fracht auf diesem Produkt gestapelt werden.');});
test('workflow copy coverage cannot silently regress below v4.1.19 baseline',()=>{const r=runAudit(root);for(const lang of langs){const floor=['de','fr','es','pt','ja','ko'].includes(lang)?213:126;assert.ok(r.byLocale[lang].translated>=floor,lang);for(const key of workflowKeys)assert.ok(!r.byLocale[lang].missingKeys.some(x=>x.key===key),`${lang}: ${key}`);}});
