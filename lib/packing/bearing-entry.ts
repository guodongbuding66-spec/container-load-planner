import type {ProductInput} from "./types";

export const ratingColumns=["total","height","width","length"] as const;
export type BearingDraft=Record<string,Partial<Record<typeof ratingColumns[number]|"allowed",string>>>;
type Issue="columns"|"duplicate"|"sku"|"number"|"empty";
type RatingBatch={ok:false;issue:Issue;row:number}|{ok:true;values:BearingDraft;count:number};

export function validRating(value:string){
  const s=value.trim();
  if(!s)return true;
  return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)&&Number.isFinite(Number(s))&&
    (Number(s)>0||!/[1-9]/.test(s));
}

// Tab-separated cells retain blanks. Never infer missing values, silently
// clear an existing rating, or match more than one line by SKU.
export function parseRatingBatch(text:string,products:readonly ProductInput[]):RatingBatch{
  const bySku=new Map<string,string|null>();
  for(const p of products){
    const sku=p.sku.trim();
    bySku.set(sku,bySku.has(sku)?null:p.id);
  }
  const rows=text.split(/\r\n?|\n/);
  const values:BearingDraft=Object.create(null);
  let count=0;
  for(const [i,line] of rows.entries()){
    if(!line.trim())continue;
    const [sku,...cells]=line.split("\t").map(s=>s.trim());
    const row=i+1;
    if(cells.length!==1&&cells.length!==4)return {ok:false,row,issue:"columns"};
    const id=bySku.get(sku);
    if(!sku||!id)return {ok:false,row,issue:"sku"};
    if(Object.hasOwn(values,id))return {ok:false,row,issue:"duplicate"};
    if(!cells.some(Boolean))return {ok:false,row,issue:"empty"};
    if(!cells.every(validRating))return {ok:false,row,issue:"number"};
    values[id]=Object.fromEntries(cells.flatMap((c,j)=>c?[[ratingColumns[j],c]]:[]));
    count++;
  }
  return count?{ok:true,values,count}:{ok:false,issue:"empty",row:1};
}

export function applyRatingDraft(products:readonly ProductInput[],draft:BearingDraft){
  return products.map(p=>{
    if(!Object.hasOwn(draft,p.id))return p;
    const d=draft[p.id],next={...p};
    for(const key of ratingColumns){
      const cell=d[key];
      if(cell===undefined)continue;
      if(!validRating(cell))throw Error("Invalid rating");
      const n=cell.trim()?Number(cell):undefined;
      if(key==="total")next.maxTopLoadKg=n;
      else{
        const ratings={...next.topLoadByVerticalAxis};
        if(n===undefined)delete ratings[key];else ratings[key]=n;
        next.topLoadByVerticalAxis=Object.keys(ratings).length?ratings:undefined;
      }
    }
    if(d.allowed!==undefined)next.allowedAboveSkus=d.allowed.trim()?d.allowed.split(/[,，]/).map(x=>x.trim()).filter(Boolean):undefined;
    return next;
  });
}
