import type {UiLanguage} from "./ui-locales";

const confirmation: Record<UiLanguage, readonly [string,string]> = {
 zh:["导入 {0} 至 {1}？","确认将替换当前草稿；取消保留原稿。"],
 "zh-TW":["將 {0} 匯入 {1}？","確認將取代目前草稿；取消則保留原稿。"],
 en:["Import {0} into {1}?","Confirm to replace the current draft, or cancel to keep it."],
 de:["{0} in {1} importieren?","Bestätigen ersetzt den aktuellen Entwurf. Abbrechen behält ihn bei."],
 fr:["Importer {0} dans {1} ?","Confirmez pour remplacer le brouillon actuel, ou annulez pour le conserver."],
 es:["¿Importar {0} a {1}?","Confirme para reemplazar el borrador actual o cancele para conservarlo."],
 pt:["Importar {0} para {1}?","Confirme para substituir o rascunho atual ou cancele para mantê-lo."],
 ja:["{0} を {1} に取り込みますか？","確定すると現在の下書きが置き換わります。残すにはキャンセルしてください。"],
 ko:["{0}을(를) {1}에 가져올까요?","확인하면 현재 초안이 교체됩니다. 유지하려면 취소하세요."],
 ar:["هل تريد استيراد {0} إلى {1}؟","أكّد لاستبدال المسودة الحالية، أو ألغِ للاحتفاظ بها."],
 ru:["Импортировать {0} в {1}?","Подтвердите замену текущего черновика или отмените, чтобы сохранить его."],
 it:["Importare {0} in {1}?","Conferma per sostituire la bozza attuale o annulla per conservarla."],
 pl:["Zaimportować {0} do {1}?","Potwierdź zastąpienie bieżącego szkicu lub anuluj, aby go zachować."],
 nl:["{0} naar {1} importeren?","Bevestig om het huidige concept te vervangen of annuleer om het te behouden."]
};
export function quickTransferSummary(lang:UiLanguage, target:{id:string;name:string}, item:{sku:string;length:number;width:number;height:number;weight:number;quantity:number}){
 const [action,notice]=confirmation[lang];
 const standard=target.id.match(/^\d{2}(?:gp|hq|ot|fr|hc|rh|rf|ht)$/i)?.[0];
 const space=standard?.toUpperCase()??target.name;
 const number=new Intl.NumberFormat(lang,{maximumSignificantDigits:17});
 const dims=[item.length,item.width,item.height].map(v=>number.format(v)).join(" × ");
 return action.replace(/\{([01])\}/g,(_,slot)=>slot==="0"?item.sku:space)+" "+dims+" mm · "+number.format(item.weight)+" kg × "+number.format(item.quantity)+". "+notice;
}
