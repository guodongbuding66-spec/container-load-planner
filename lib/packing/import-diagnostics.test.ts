import assert from "node:assert/strict";
import { test } from "vitest";
import { parseProductsCsv } from "./csv";
import { translateDiagnostic } from "./translate-ui";
import { parseWorkspaceBackup } from "./workspace-file";

test('order CSV and workspace restore rejection localize while preserving input diagnostics',()=>{
  const messageFrom=(fn: () => unknown)=>{try{fn();}catch(error){assert.ok(error instanceof Error);return error.message;}assert.fail('Expected file parser to reject input');};
  const header='sku,name,length,width,height,weight,quantity';
  const checks=[
    [()=>parseProductsCsv('sku,sku,工作台,工作台,SKU $& {0},SKU $& {0}',[]),'Duplicate CSV column headers: sku、工作台、SKU $& {0}. Use each column header only once.'],
    [()=>parseProductsCsv(header+'\nQA,Test,not-a-dimension,10,10,2,3',[]),'Invalid length in CSV row 2. Check that field. No rows were imported.'],
    [()=>parseProductsCsv(header+'\nQA,Test,50,10,10,2,3,工作台',[]),'CSV row 2 has 8 fields, but the header has 7 (extra field: “工作台”). Check for shifted columns or extra commas. No rows were imported.'],
    [()=>parseWorkspaceBackup('{"format":"wrong"}'),'Choose a file created by Back up workspace. Plan result JSON and CSV files cannot restore a workspace.'],
  ] as const;
  for(const [parse,english] of checks){const zh=messageFrom(parse);assert.equal(translateDiagnostic(zh,'en'),english);assert.equal(translateDiagnostic(zh,'zh'),zh);}
});
