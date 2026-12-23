import type {UiLanguage} from "./ui-locales";
import type {FleetResult} from "./fleet";
import {parseCsvRecords,toCsvCell} from "./csv";
import {buildReadablePlacementCsv} from "./readable-placement-csv";
import {displayContainer} from "./display-examples";
import {manifestCopy} from "./manifest-copy";
import {draftStampLabel} from "./export-locales";

const terms:Record<UiLanguage,string>={
 zh:"多柜方案|多柜坐标|库存与费用|类别|需求或库存|已用|剩余|运费|包装费|已知小计|合计|币种|包装库存|散装预留|汇率|费用|材料|人工|返工|其他|拆托|重打托",
 "zh-TW":"多櫃方案|多櫃座標|庫存與費用|類別|需求或庫存|已用|剩餘|運費|包裝費|已知小計|合計|幣別|包裝庫存|散裝預留|匯率|費用|材料|人工|返工|其他|拆板|重新組板",
 en:"Fleet plan|Fleet coordinates|Inventory and costs|Type|Demand or stock|Used|Remaining|Freight|Packaging|Known subtotal|Total|Currency|Package stock|Loose reserve|Exchange rate|Charge|Materials|Labor|Rework|Other|Dismantling|Rebuilding",
 de:"Ladeplan|Ladekoordinaten|Bestand und Kosten|Art|Bedarf oder Bestand|Verwendet|Übrig|Fracht|Verpackung|Bekannte Kosten|Gesamt|Währung|Verpackungsbestand|Lose Reserve|Wechselkurs|Gebühr|Material|Arbeit|Nacharbeit|Sonstiges|Abbau|Neuaufbau",
 fr:"Plan de chargement|Coordonnées de chargement|Stock et coûts|Type|Demande ou stock|Utilisé|Restant|Fret|Emballage|Sous-total connu|Total|Devise|Stock d’emballages|Réserve en vrac|Taux de change|Frais|Matériaux|Main-d’œuvre|Reprise|Autres|Démontage|Remontage",
 es:"Plan de carga|Coordenadas de carga|Inventario y costes|Tipo|Demanda o existencias|Usado|Restante|Flete|Embalaje|Subtotal conocido|Total|Moneda|Existencias de embalaje|Reserva suelta|Tipo de cambio|Cargo|Materiales|Mano de obra|Retrabajo|Otros|Desmontaje|Reconstrucción",
 pt:"Plano de carga|Coordenadas da carga|Estoque e custos|Tipo|Demanda ou estoque|Usado|Restante|Frete|Embalagem|Subtotal conhecido|Total|Moeda|Estoque de embalagens|Reserva avulsa|Taxa de câmbio|Encargo|Materiais|Mão de obra|Retrabalho|Outros|Desmontagem|Remontagem",
 ja:"複数コンテナ計画|複数コンテナ座標|在庫と費用|区分|需要または在庫|使用済み|残数|運賃|包装費|判明分小計|合計|通貨|包装在庫|バラ積み予約|為替レート|費用|資材|人件費|手直し|その他|解体|再積載",
 ko:"다중 컨테이너 계획|적재 좌표|재고 및 비용|유형|수요 또는 재고|사용량|잔량|운임|포장비|확인된 소계|합계|통화|포장 재고|낱개 예약|환율|비용|자재|인건비|재작업|기타|해체|재적재",
 ar:"خطة الحاويات|إحداثيات التحميل|المخزون والتكاليف|النوع|الطلب أو المخزون|المستخدم|المتبقي|الشحن|التعبئة|المجموع الفرعي المعروف|المجموع|العملة|مخزون العبوات|احتياطي مفرد|سعر الصرف|رسوم|مواد|عمالة|إعادة العمل|أخرى|تفكيك|إعادة التجميع",
 ru:"План контейнеров|Координаты погрузки|Запасы и расходы|Тип|Спрос или запас|Использовано|Остаток|Фрахт|Упаковка|Известные затраты|Итого|Валюта|Запас упаковки|Резерв россыпью|Курс обмена|Расход|Материалы|Работа|Переделка|Прочее|Разборка|Повторная сборка",
 it:"Piano di carico|Coordinate di carico|Scorte e costi|Tipo|Domanda o scorte|Usato|Residuo|Trasporto|Imballaggio|Subtotale noto|Totale|Valuta|Scorte di imballaggi|Riserva sfusa|Tasso di cambio|Spesa|Materiali|Manodopera|Rilavorazione|Altro|Smontaggio|Rimontaggio",
 pl:"Plan załadunku|Współrzędne załadunku|Zapasy i koszty|Typ|Popyt lub zapas|Wykorzystano|Pozostało|Fracht|Pakowanie|Znane koszty|Razem|Waluta|Zapas opakowań|Rezerwa luzem|Kurs wymiany|Koszt|Materiały|Robocizna|Poprawki|Inne|Demontaż|Ponowny montaż",
 nl:"Laadplan|Laadcoördinaten|Voorraad en kosten|Type|Vraag of voorraad|Gebruikt|Resterend|Vracht|Verpakking|Bekend subtotaal|Totaal|Valuta|Verpakkingsvoorraad|Losse reserve|Wisselkoers|Kosten|Materiaal|Arbeid|Herstel|Overig|Demontage|Heropbouw"
};
export function fleetWords(locale:UiLanguage){return terms[locale].split("|");}
function csv(rows:(string|number|null|undefined)[][]){
 return "\uFEFF"+rows.map(row=>row.map(toCsvCell).join(",")).join("\r\n");
}

export function fleetReport(result:FleetResult,locale:UiLanguage){
 const t=manifestCopy(locale),w=fleetWords(locale);
 const rows:(string|number|null|undefined)[][]=[[w[3],t.number,"ID",...w.slice(4,12)]];
 const currency=result.pricing?.currency;
 result.loads.forEach(({plan,cost},i)=>rows.push([t.type,i+1,displayContainer(plan.container,locale),"",plan.metrics.loadedCount,"",cost||null,"","","",currency]));
 for(const p of result.inventory?.packages??[])rows.push([w[12],"",p.id,p.available,p.used,p.remaining]);
 for(const p of result.inventory?.loose??[])if(p.reserved>0)rows.push([w[13],"",p.sku,p.reserved,p.used,p.remaining]);
 for(const p of result.remaining)rows.push([t.unallocated,"",p.sku,"","",p.quantity]);
 const categories={materials:w[16],labor:w[17],rework:w[18],other:w[19]};
 for(const c of result.costs?.lines??[]){
   const m=/^optimization-\d+-(dismantle|rebuild)$/.test(c.id)&&/^(Dismantling|Rebuilding) (\d+) units$/.exec(c.label);
   const label=m?w[m[1]==="Dismantling"?20:21]+" × "+m[2]:c.label;
   rows.push([w[15]+" · "+categories[c.category],"",[c.id,label,c.currency,c.amount??"—",w[14],c.exchangeRate??"—",c.source].join(" / "),c.quantity,"","","",c.subtotal,"","",currency]);
 }
 for(const r of result.pricing?.exchangeRates??[])rows.push([w[14],"",[r.currency,r.date,r.source].join(" / "),"","","",r.rate,"","","",currency]);
 const c=result.costs;
 if(c)rows.push([w[10],"","","","","",c.freight,c.packaging,c.knownSubtotal,c.total,c.currency]);
 return csv(rows);
}

export function fleetPositions(result:FleetResult,locale:UiLanguage){
 const t=manifestCopy(locale);
 const rows:string[][]=[];
 for(const [i,{plan}] of result.loads.entries()){
   const [headers,...records]=parseCsvRecords(buildReadablePlacementCsv(plan,locale,"DRAFT_UNVERIFIED"));
   if(!i)rows.push([t.number,t.type,"ID",...headers]);
   for(const record of records)rows.push([String(i+1),plan.container.id,plan.id,...record]);
 }
 return csv(rows.length?rows:[[draftStampLabel("DRAFT_UNVERIFIED",locale),t.unallocated]]);
}
