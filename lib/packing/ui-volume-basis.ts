import type {UiLanguage} from "./ui-locales";
export const volumeBasisLabels={
 zh:["有效容积利用率","柜内毛容积率"],
 "zh-TW":["有效容積利用率","櫃內毛容積率"],
 en:["Net usable volume utilization","Gross interior volume utilization"],
 de:["Auslastung des nutzbaren Nettovolumens","Auslastung des Bruttoinnenvolumens"],
 fr:["Utilisation du volume utile net","Utilisation du volume intérieur brut"],
 es:["Uso del volumen útil neto","Uso del volumen interior bruto"],
 pt:["Uso do volume útil líquido","Uso do volume interno bruto"],
 ja:["有効容積の利用率","内寸総容積の利用率"],
 ko:["순 가용 용적 활용률","내부 총용적 활용률"],
 ar:["استخدام الحجم الصافي المتاح","استخدام الحجم الداخلي الإجمالي"],
 ru:["Использование полезного объёма","Использование полного внутреннего объёма"],
 it:["Utilizzo del volume utile netto","Utilizzo del volume interno lordo"],
 pl:["Wykorzystanie pojemności użytkowej netto","Wykorzystanie całkowitej pojemności wnętrza"],
 nl:["Benutting van netto bruikbaar volume","Benutting van bruto binnenvolume"],
} as const satisfies Record<UiLanguage,readonly [string,string]>;
