import {it,expect} from 'vitest';
import ExcelJS from 'exceljs';
import {createOrderSpreadsheet,parseSpreadsheet} from './spreadsheet';
import {DEMO_PRODUCTS} from './demo-order';
import {withSetCode} from './set-utils';
it('imports its own exported Excel with exact mm/kg precision, order IDs, kit ratios and rules',async()=>{
 const rows=structuredClone(DEMO_PRODUCTS).map((p,i)=>({...withSetCode(p,'QA-KIT'),unitsPerSet:i+1,length:p.length+.123456,weight:p.weight+.123456,maxTopLoadKg:i===0?0:undefined}));
 const bytes=await createOrderSpreadsheet(rows),book=new ExcelJS.Workbook();await book.xlsx.load(bytes as never);
 expect(book.getWorksheet('Products')).toBeDefined();expect(book.getWorksheet('Products')!.getCell('D2').value).toBe(rows[0].length);
 const restored=await parseSpreadsheet(bytes,['#000000']);
 expect(restored).toHaveLength(3);
 for(let i=0;i<rows.length;i++)expect(restored[i]).toMatchObject({id:rows[i].id,sku:rows[i].sku,length:rows[i].length,width:rows[i].width,height:rows[i].height,weight:rows[i].weight,quantity:rows[i].quantity,priority:rows[i].priority,setCode:'QA-KIT',unitsPerSet:i+1,rotationPolicy:rows[i].rotationPolicy,stackable:rows[i].stackable,orderLine:rows[i].orderLine});
 expect(restored[0].maxTopLoadKg).toBe(0);expect(restored[1].maxTopLoadKg).toBeUndefined();
});
it('preserves duplicate SKU order rows by stable identity through the actual XLSX parser',async()=>{
 const rows=structuredClone(DEMO_PRODUCTS.slice(0,2));rows[1].sku=rows[0].sku;
 const restored=await parseSpreadsheet(await createOrderSpreadsheet(rows),['#000000']);
 expect(restored.map(p=>p.id)).toEqual(rows.map(p=>p.id));expect(restored.map(p=>p.quantity)).toEqual([30,66]);
});
