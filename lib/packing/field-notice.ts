/** UI copy stays neutral in memory. The raw error text and stored field data are separate. */
type FieldValue=string|number;
export type FieldCopy={kind:"copy";zh:string;en:string;values:readonly FieldValue[]};
export type FieldNotice=FieldCopy|{kind:"raw";text:string};
export const fieldCopy=(zh:string,en:string,values:readonly FieldValue[]=[]):FieldCopy=>({kind:"copy",zh,en,values});

export function fillFieldCopy(template:string,values:readonly FieldValue[]){
  return template.replace(/\{(\d+)\}/g,(placeholder,index:string)=>values[Number(index)]===undefined?placeholder:String(values[Number(index)]));
}

/** Preserve legacy expanded bilingual properties and exact Error.message for existing callers. */
export class FieldEventError extends Error {
  readonly zh:string;
  readonly en:string;
  readonly fieldCopy:FieldCopy;
  constructor(zh:string,en:string,values:readonly FieldValue[]=[]){
    const rawZh=fillFieldCopy(zh,values),rawEn=fillFieldCopy(en,values);
    super(`${rawZh} / ${rawEn}`);
    this.name="FieldEventError";
    this.zh=rawZh;
    this.en=rawEn;
    this.fieldCopy=fieldCopy(zh,en,[...values]);
  }
}

// At a known call site, attach UI copy without changing or replacing native error objects.
const knownNativeErrors=new WeakMap<Error,FieldCopy>();
export function withFieldErrorCopy<T extends Error>(error:T,copy:FieldCopy):T{
  knownNativeErrors.set(error,copy);
  return error;
}
export function describeFieldError(error:unknown):FieldNotice{
  if(error instanceof FieldEventError)return error.fieldCopy;
  if(error instanceof Error)return knownNativeErrors.get(error)??{kind:"raw",text:error.message};
  return {kind:"raw",text:String(error)};
}
export const rawFieldError=(error:unknown)=>error instanceof Error?error.message:String(error);

export function parseFieldJson(text:string,kind:"qr"|"records"):unknown{
  try{return JSON.parse(text);}catch(error){
    if(!(error instanceof SyntaxError))throw error;
    throw withFieldErrorCopy(error,kind==="qr"
      ?fieldCopy("二维码内容不是有效的 JSON 数据。","QR content is not valid JSON.")
      :fieldCopy("现场记录不是有效的 JSON 文件。","The field records file is not valid JSON."));
  }
}
