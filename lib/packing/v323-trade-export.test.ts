import {it,expect} from 'vitest';
import ExcelJS from 'exceljs';
import {packLoadingWorkflow} from './pack-loading';
import {CONTAINER_PRESETS,SAMPLE_PRODUCTS} from './presets';
import {DEFAULT_PALLET_BUILD} from './loading-workflow';
import {buildPackingListLines,createPackingListWorkbook,createTradeDocBundleWorkbook} from './packing-list-export';
const products=[{...SAMPLE_PRODUCTS[0],length:600,width:400,height:300,weight:10,quantity:6}];
const plan=packLoadingWorkflow({container:CONTAINER_PRESETS[2],clearance:10,mode:'mixed',workflow:'palletized',strategy:'maximum',products,palletBuild:{...DEFAULT_PALLET_BUILD,config:{...DEFAULT_PALLET_BUILD.config,length:1200,width:800,weight:37,maxCargoHeight:1200}}});
it('leaves unrecorded net weight blank instead of inventing 92 percent',()=>{
 for(const line of buildPackingListLines(plan,products)){expect(line.unitNetWeightKg).toBeNull();expect(line.totalNetWeightKg).toBeNull();}
});
for(const [name,create] of [['PL',createPackingListWorkbook],['bundle',createTradeDocBundleWorkbook]] as const)it(`${name} includes actual shipment mass and cached totals with blank net`,async()=>{
 const wb=new ExcelJS.Workbook();await wb.xlsx.load(await create(plan,products) as never);
 const mass=wb.getWorksheet('SHIPMENT MASS')!;
 expect(mass.getCell('B3').value).toBe(60);expect(mass.getCell('B5').value).toBe(plan.pallets!.reduce((n,p)=>n+p.weight,0));
 expect(mass.getCell('B7').value).toBe(plan.metrics.grossWeight);
 const sheet=wb.getWorksheet('PACKING LIST')!;
 const row=sheet.getRow(6);
 expect(sheet.getCell(name==='PL'?'F5':'F5').value).toBeNull();
 expect(row.getCell(name==='PL'?9:7).value).toEqual(expect.objectContaining({result:60}));
});
