import {fitsWorkspaceLine} from "./order-quantity-limit";
import type {PalletBuildOptions} from "./types";
import type {UiLanguage} from "./ui-locales";
export type OnePalletSpec={length:number;width:number;height:number;taresKg:number;netLimitKg:number;totalHeight:number};
export const onePalletLabel:Record<UiLanguage,string>={
 "zh":"在工作台复核一托","zh-TW":"在工作台複核一托","en":"Review one pallet in the workbench","de":"Eine Palette im Arbeitsbereich prüfen","es":"Revisar un palé en el área de trabajo","fr":"Vérifier une palette dans l’espace de travail","pt":"Revisar um palete na área de trabalho","ja":"ワークスペースでパレット1枚分を確認","ko":"작업 공간에서 팔레트 1개 검토","ar":"مراجعة منصة واحدة في مساحة العمل","ru":"Проверить одну палету в рабочей области","it":"Verifica un pallet nell’area di lavoro","pl":"Sprawdź jedną paletę w obszarze roboczym","nl":"Controleer één pallet in de werkruimte"
};
// An unavailable handoff must not silently navigate or substitute sample values.
export const onePalletProblem:Record<UiLanguage,string>={
 "zh":"不能转入单托方案。请检查纸箱能否装入，以及托盘尺寸、限高、净载重和箱数是否在工作台支持范围内。","zh-TW":"無法轉入單托方案。請檢查紙箱能否裝入，以及托盤尺寸、限高、淨載重與箱數是否在工作台支援範圍內。","en":"Cannot transfer one pallet. Check carton fit and the workbench limits for dimensions, height, payload and carton count.","de":"Diese Palette kann nicht übernommen werden. Prüfen Sie Passform, Maße, Höhe, Nutzlast und Kartonzahl.","fr":"Impossible de transférer cette palette. Vérifiez les dimensions, la hauteur, la charge utile et le nombre de cartons.","es":"No se puede transferir este palé. Compruebe las dimensiones, la altura, la carga útil y la cantidad de cajas.","pt":"Não foi possível transferir o palete. Verifique as dimensões, a altura, a carga útil e a quantidade de caixas.","ja":"パレットを転送できません。箱の収まり、寸法、高さ、積載重量、箱数を確認してください。","ko":"팔레트를 가져올 수 없습니다. 상자 적재 가능 여부, 치수, 높이, 하중 및 상자 수를 확인하세요.","ar":"يتعذر نقل المنصة. تحقّق من ملاءمة الصناديق والأبعاد والارتفاع والحمولة وعدد الصناديق.","ru":"Не удалось перенести палету. Проверьте размеры, высоту, грузоподъёмность и число коробок.","it":"Impossibile trasferire il pallet. Verifica dimensioni, altezza, portata e numero di colli.","pl":"Nie można przenieść palety. Sprawdź wymiary, wysokość, ładowność i liczbę kartonów.","nl":"Deze pallet kan niet worden overgenomen. Controleer de afmetingen, hoogte, het laadvermogen en het aantal dozen."
};
// Localized confirmation labels: tare, net payload, overall height, replace/cancel.
const confirmText:Record<UiLanguage,readonly [string,string,string,string]>={
 zh:["自重","净载上限","含托限高","确认将替换当前草稿；取消保留原草稿。"],
 "zh-TW":["自重","淨載上限","含托限高","確認將取代目前草稿；取消則保留原稿。"],
 en:["Tare","Payload limit","Overall height limit","Confirm to replace the current draft, or cancel to keep it."],
 de:["Eigengewicht","Nutzlastgrenze","Max. Gesamthöhe","Bestätigen ersetzt den aktuellen Entwurf; Abbrechen behält ihn bei."],
 fr:["Tare","Charge utile maximale","Hauteur totale maximale","Confirmez pour remplacer le brouillon actuel, ou annulez pour le conserver."],
 es:["Tara","Carga útil máxima","Altura total máxima","Confirme para reemplazar el borrador actual o cancele para conservarlo."],
 pt:["Tara","Carga útil máxima","Altura total máxima","Confirme para substituir o rascunho atual ou cancele para mantê-lo."],
 ja:["自重","積載重量上限","総高さの上限","確定すると現在の下書きが置き換わります。残すにはキャンセルしてください。"],
 ko:["자중","최대 적재 중량","최대 총높이","확인하면 현재 초안이 교체됩니다. 유지하려면 취소하세요."],
 ar:["الوزن الفارغ","حد الحمولة","أقصى ارتفاع إجمالي","أكّد لاستبدال المسودة الحالية، أو ألغِ للاحتفاظ بها."],
 ru:["Масса тары","Предельная нагрузка","Предельная общая высота","Подтвердите замену текущего черновика или отмените, чтобы сохранить его."],
 it:["Tara","Portata massima","Altezza totale massima","Conferma per sostituire la bozza attuale o annulla per conservarla."],
 pl:["Masa własna","Limit ładowności","Maks. wysokość całkowita","Potwierdź, aby zastąpić bieżący szkic, lub anuluj, aby go zachować."],
 nl:["Eigen gewicht","Maximaal laadvermogen","Maximale totale hoogte","Bevestig om het huidige concept te vervangen of annuleer om het te behouden."]
};
export function onePalletSummary(lang:UiLanguage,s:OnePalletSpec,sku:string,carton:string,kg:number,n:number){
 const [tare,load,height,notice]=confirmText[lang];
 return onePalletLabel[lang]+": 1 × "+s.length+" × "+s.width+" × "+s.height+" mm; "+tare+": "+s.taresKg+" kg; "+load+": "+s.netLimitKg+" kg; "+height+": "+s.totalHeight+" mm; "+sku+" ("+carton+" mm, "+kg+" kg) × "+n+". "+notice;
}
// Align the decimal operands before subtraction, just as the layer counter
// does. Binary subtraction could shave a sliver off a valid last layer.
function heightDifference(top:number,base:number){
 const d=(v:number)=>{const [m,e="0"]=String(v).split("e"),[a,b=""]=m.split(".");return {n:BigInt(a+b),e:Number(e)-b.length};};
 const a=d(top),b=d(base),e=Math.min(a.e,b.e);
 return Number((a.n*BigInt(10)**BigInt(a.e-e)-b.n*BigInt(10)**BigInt(b.e-e)).toString()+"e"+e);
}
const range=(x:unknown,min:number,max:number)=>typeof x==="number"&&Number.isFinite(x)&&x>=min&&x<=max;
/** The public estimate describes one upright pallet, not 100 loose cartons.
 * Never infer a material, enclosure, stacking rating, or transport layout. */
export function onePalletHandoff(spec:unknown,quantity:number):PalletBuildOptions | null{
 if(!spec||typeof spec!=="object"||Array.isArray(spec)||!fitsWorkspaceLine(quantity))return null;
 const s=spec as OnePalletSpec;
 if(![s.length,s.width,s.height].every(v=>range(v,1,100000))||!range(s.taresKg,0,10000)||!range(s.netLimitKg,Number.MIN_VALUE,100000)||!range(s.totalHeight,s.height,200000))return null;
 const usable=heightDifference(s.totalHeight,s.height);
 if(!(usable>0&&usable<=100000))return null;
 return {config:{presetId:"custom",name:s.length+" × "+s.width+" × "+s.height+" mm",length:s.length,width:s.width,height:s.height,weight:s.taresKg,maxLoad:s.netLimitKg,maxCargoHeight:usable,count:0,gap:0,layout:"auto",allowFloorCargo:false},maxPallets:1,mix:"single",stackLayers:1,maxTopLoadKg:0};
}
