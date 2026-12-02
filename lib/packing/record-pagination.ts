/** UI-only paging: never changes original records or export scope. */
export type SearchRecord = { search: string; searchMembers?: readonly string[] };
export const normalizeRecordText=(value:string)=>value.normalize('NFKC').trim().toLowerCase();
export function indexRecordSearch<T extends SearchRecord>(records:readonly T[]) {
 return records.map(record=>({record,texts:(record.searchMembers??[record.search]).map(normalizeRecordText)}));
}
export function searchRecordIndex<T>(index:readonly {record:T;texts:readonly string[]}[],query:string):T[] {
 const words=normalizeRecordText(query).split(/\s+/).filter(Boolean);
 return index.filter(({texts})=>!words.length||texts.some(text=>words.every(word=>text.includes(word)))).map(({record})=>record);
}
export function recordPageWindow(count:number,requestedPage:number,requestedSize:number){
 const safeCount=Number.isSafeInteger(count)&&count>=0?count:0;
 const size=Number.isSafeInteger(requestedSize)&&requestedSize>0?requestedSize:12;
 const pageCount=Math.max(1,Math.ceil(safeCount/size));
 const page=Math.min(pageCount-1,Math.max(0,Number.isFinite(requestedPage)?Math.trunc(requestedPage):0));
 const start=page*size;
 return {page,pageCount,start,end:Math.min(start+size,safeCount),size};
}
export function parsePageJump(value:string,pageCount:number):number|null{
 const normalized=normalizeRecordText(value);
 if(!/^\d+$/.test(normalized))return null;
 const page=Number(normalized);
 return Number.isSafeInteger(page)&&page>=1&&page<=pageCount?page-1:null;
}
