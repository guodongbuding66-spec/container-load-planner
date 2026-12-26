import {poseColumns} from "./pose-export";
import {operationsCopy} from "./operations-copy";
import {detailHeaders} from "./placement-detail-headers";
import {displayPallet,displayDemoField,displayExample,displayZone} from "./display-examples";
import {readablePlacementScope} from "./readable-placement-scope";
import {buildPlacementCsv,parseCsvRecords,toCsvCell} from "./csv";
import {draftStampLabel} from "./export-locales";
import type {DraftStamp} from "./release-policy";
import type {PackingResult} from "./types";
import type {UiLanguage} from "./ui-locales";

const fields=["序号","SKU","品名","记录类型","套装编码","套号","套内序号","X(mm)","Y(mm)","Z(mm)","长(mm)","宽(mm)","高(mm)","方向","层级","重量(kg)","托盘关联","客户","目的地","卸货站次","装载方式","坐标用途","签发状态","订单行ID","批次"] as const;
const display={
 zh:["下载本地语言坐标表 CSV","固定字段 CSV（兼容旧系统）","序号","品名","记录类型","套装编码","套号","套内序号","长 (mm)","宽 (mm)","高 (mm)","方向","层级","重量 (kg)","托盘关联","客户","目的地","卸货站次","装载方式","坐标用途","签发状态","货物","托盘","柜内区域"],
 "zh-TW":["下載本地語言座標表 CSV","固定欄位 CSV（相容舊系統）","序號","品名","記錄類型","套裝編碼","套號","套內序號","長 (mm)","寬 (mm)","高 (mm)","方向","層級","重量 (kg)","棧板關聯","客戶","目的地","卸貨站次","裝載方式","座標用途","簽發狀態","貨物","棧板","櫃內區域"],
 en:["Download localized coordinates CSV","Fixed-schema CSV (legacy compatible)","No.","Product","Record type","Kit code","Kit no.","Item in kit","Length (mm)","Width (mm)","Height (mm)","Orientation","Layer","Weight (kg)","Pallet reference","Customer","Destination","Unloading stop","Loading workflow","Coordinate scope","Release status","Cargo","Pallet","Container region"],
 de:["Lokalisierte Koordinaten-CSV laden","CSV mit festem Schema (kompatibel)","Nr.","Produkt","Datensatztyp","Set-Code","Set-Nr.","Position im Set","Länge (mm)","Breite (mm)","Höhe (mm)","Ausrichtung","Lage","Gewicht (kg)","Palettenreferenz","Kunde","Ziel","Entladestopp","Beladeverfahren","Koordinatenbereich","Freigabestatus","Fracht","Palette","Containerbereich"],
 fr:["Télécharger le CSV de coordonnées localisé","CSV à schéma fixe (compatible)","N°","Produit","Type d’enregistrement","Code de l’ensemble","N° de l’ensemble","Position dans l’ensemble","Longueur (mm)","Largeur (mm)","Hauteur (mm)","Orientation","Couche","Poids (kg)","Référence palette","Client","Destination","Arrêt de déchargement","Mode de chargement","Portée des coordonnées","Statut de validation","Marchandise","Palette","Zone du conteneur"],
 es:["Descargar CSV de coordenadas localizado","CSV de esquema fijo (compatible)","N.º","Producto","Tipo de registro","Código del conjunto","N.º del conjunto","Posición en el conjunto","Largo (mm)","Ancho (mm)","Alto (mm)","Orientación","Capa","Peso (kg)","Referencia de palé","Cliente","Destino","Parada de descarga","Modo de carga","Ámbito de coordenadas","Estado de emisión","Mercancía","Palé","Zona del contenedor"],
 pt:["Baixar CSV de coordenadas localizado","CSV com esquema fixo (compatível)","Nº","Produto","Tipo de registro","Código do conjunto","Nº do conjunto","Posição no conjunto","Comprimento (mm)","Largura (mm)","Altura (mm)","Orientação","Camada","Peso (kg)","Referência do palete","Cliente","Destino","Parada de descarga","Modo de carregamento","Âmbito das coordenadas","Status de emissão","Carga","Palete","Área do contêiner"],
 ja:["表示言語の座標 CSV をダウンロード","固定形式 CSV（旧形式と互換）","番号","品名","レコード種別","セットコード","セット番号","セット内番号","長さ (mm)","幅 (mm)","高さ (mm)","向き","積載段","重量 (kg)","パレット参照","顧客","仕向地","荷降ろし先の順番","積載方式","座標の用途","発行状況","貨物","パレット","コンテナ内領域"],
 ko:["현재 언어로 좌표 CSV 다운로드","고정 스키마 CSV (기존 호환)","번호","품명","레코드 유형","세트 코드","세트 번호","세트 내 순번","길이 (mm)","너비 (mm)","높이 (mm)","방향","단","중량 (kg)","팔레트 참조","고객","목적지","하역 정차지","적재 방식","좌표 용도","발행 상태","화물","팔레트","컨테이너 영역"],
 ar:["تنزيل ملف CSV للإحداثيات باللغة الحالية","ملف CSV ببنية ثابتة (متوافق)","الرقم","المنتج","نوع السجل","رمز الطقم","رقم الطقم","ترتيب القطعة داخل الطقم","الطول (mm)","العرض (mm)","الارتفاع (mm)","الاتجاه","الطبقة","الوزن (kg)","مرجع المنصة","العميل","الوجهة","محطة التفريغ","طريقة التحميل","نطاق الإحداثيات","حالة الإصدار","بضاعة","منصة","منطقة في الحاوية"],
 ru:["Скачать локализованный CSV координат","CSV с фиксированной схемой (совместимый)","№","Товар","Тип записи","Код комплекта","№ комплекта","Позиция в комплекте","Длина (mm)","Ширина (mm)","Высота (mm)","Ориентация","Слой","Масса (kg)","Ссылка на поддон","Клиент","Пункт назначения","Остановка выгрузки","Способ загрузки","Назначение координат","Статус выпуска","Груз","Поддон","Зона контейнера"],
 it:["Scarica il CSV delle coordinate localizzato","CSV con schema fisso (compatibile)","N.","Prodotto","Tipo di record","Codice del kit","N. del kit","Posizione nel kit","Lunghezza (mm)","Larghezza (mm)","Altezza (mm)","Orientamento","Strato","Peso (kg)","Riferimento pallet","Cliente","Destinazione","Tappa di scarico","Metodo di carico","Ambito delle coordinate","Stato di emissione","Merce","Pallet","Zona del container"],
 pl:["Pobierz CSV współrzędnych w wybranym języku","CSV o stałym schemacie (zgodny)","Nr","Produkt","Typ rekordu","Kod zestawu","Nr zestawu","Pozycja w zestawie","Długość (mm)","Szerokość (mm)","Wysokość (mm)","Orientacja","Warstwa","Masa (kg)","Identyfikator palety","Klient","Miejsce docelowe","Punkt rozładunku","Tryb załadunku","Zakres współrzędnych","Stan wydania","Ładunek","Paleta","Strefa kontenera"],
 nl:["Gelokaliseerde coördinaten-CSV downloaden","CSV met vast schema (compatibel)","Nr.","Product","Recordtype","Setcode","Setnr.","Positie in set","Lengte (mm)","Breedte (mm)","Hoogte (mm)","Oriëntatie","Laag","Gewicht (kg)","Palletreferentie","Klant","Bestemming","Losstop","Laadmethode","Gebruik van coördinaten","Vrijgavestatus","Vracht","Pallet","Containerzone"],
} as const satisfies Record<UiLanguage,readonly [string,string,...string[]]>;
export function readablePlacementLabels(locale:UiLanguage){
 const [readable,fixed]=display[locale];
 return [readable,fixed] as const;
}

function coordinateLabels(locale:UiLanguage) {
 const [, ,no, name, type, kit, kitNo, kitItem, l,w,h,rotation,layer,mass,pallet,customer,dest,stop,workflow,frame,release]=display[locale];
 const scope=readablePlacementScope[locale];
 return [no,"SKU",name,type,kit,kitNo,kitItem,"X (mm)","Y (mm)","Z (mm)",l,w,h,rotation,layer,mass,pallet,customer,dest,stop,workflow,frame,release,scope.line,scope.batch];
}

export function placementHeaders(locale:UiLanguage) {
 const labels=coordinateLabels(locale);
 const names=new Map<string,string>(fields.map((key,i)=>[key,locale==="zh"?key:labels[i]]));
 for(const [key,translations] of Object.entries(detailHeaders)) names.set(key,translations[locale]);
 return names;
}

// The engine and readers retain their canonical schema. Only the downloaded copy
// receives translated headings and built-in display names. Do not re-sanitize
// canonical values here: they may be signed decimals or already escaped text.
export function localizePlacementCsv(csv:string,plan:PackingResult,locale:UiLanguage,demo=false){
 const [header,...rows]=parseCsvRecords(csv);
 const names=placementHeaders(locale);
 const pallets=new Map(plan.pallets?.map(p=>[p.id,p]));
 const spec=header.indexOf("包装规格名称");
 const zones=new Map(plan.container?.exclusions?.map(z=>[`site-exclusion/${z.id}`,z]));
 const zoneData=header.indexOf("柜内区域JSON");
 const product=header.indexOf("订单行ID");
 const basis=header.indexOf("尺寸口径");
 const kind=plan.dimensionScenario?.kind;
 const label=kind?operationsCopy(locale)[kind]:undefined;
 const encode=(cell:string)=>/[",\r\n]/.test(cell)?'"'+cell.replaceAll('"','""')+'"':cell;
 const records=rows.map(row=>{
  const pallet=pallets.get(row[15]==="pallet"?row[1]:row[16]);
  if(pallet){
   const name=displayPallet(pallet,locale);
   if(row[15]==="pallet"&&row[2]===pallet.name)row[2]=name;
   if(spec>=0&&row[spec]===pallet.name)row[spec]=name;
  }
  if(row[15]==="site-exclusion"){
   const zone=zones.get(row[1]);
   if(zone&&row[2]===zone.name){
    const name=displayZone(zone,locale);
    if(name!==zone.name){
     row[2]=name;
     // Preserve every machine field and any customer-edited JSON verbatim.
     if(zoneData>=0&&row[zoneData]===JSON.stringify(zone))row[zoneData]=JSON.stringify({...zone,name});
    }
   }
  }
  if(row[15]==="cargo"){
   const id=row[product]||plan.placements[Number(row[0])-1]?.productId;
   if(id){
    row[2]=displayExample(id,row[1],row[2],locale);
    if(demo)for(const i of [17,18])row[i]=displayDemoField(id,row[i],locale);
   }
  }
  if(basis>=0&&label&&row[basis]===kind)row[basis]=label;
  return row.map(encode).join(",");
 });
 return [header.map(key=>toCsvCell(names.get(key)??key)).join(","),...records].join("\r\n");
}

/** A human coordinate summary, including readable workflow and release labels. */
export function buildReadablePlacementCsv(plan:PackingResult, locale:UiLanguage, stamp?:DraftStamp, demo=false) {
 const labels=display[locale];
 const [cargo,palletRecord,region]=[labels[21],labels[22],labels[23]];
 const [header,...rows]=parseCsvRecords(buildPlacementCsv(plan,stamp));
 const angle=header.indexOf(poseColumns[0]);
 const extra=angle<0?[]:poseColumns;
 const indices=fields.map(field=>header.indexOf(field));
 const scope=readablePlacementScope[locale];
 const localized=coordinateLabels(locale);
 const shapes:Readonly<Record<string,string>>={cargo,pallet:palletRecord,"site-exclusion":region};

 const palletNames=new Map(plan.pallets?.map(p=>[p.id,displayPallet(p,locale)]));
 const zoneNames=new Map(plan.container?.exclusions?.map(z=>[`site-exclusion/${z.id}`,displayZone(z,locale)]));
 const select=(row:string[],index:number)=>{
  const v=row[indices[index]]??"";
  if(index===2&&row[indices[3]]==="site-exclusion")return zoneNames.get(row[indices[1]])??v;
  if(index===2&&row[indices[3]]==="pallet")return palletNames.get(row[indices[1]])??v;
  if(index===2)return displayExample(row[indices[23]],row[indices[1]],v,locale);
  if(demo&&(index===17||index===18))return displayDemoField(row[indices[23]],v,locale);
  if(fields[index]==="记录类型"&&Object.hasOwn(shapes,v))return shapes[v];
  if(fields[index]==="装载方式"&&Object.hasOwn(scope.workflow,v))return scope.workflow[v as keyof typeof scope.workflow];
  if(fields[index]==="坐标用途"&&Object.hasOwn(scope.frame,v))return scope.frame[v as keyof typeof scope.frame];
  if(fields[index]==="签发状态"&&["FORMAL_VALIDATED","DRAFT_REVIEW_FAILED","DRAFT_UNVERIFIED"].includes(v))return draftStampLabel(v as DraftStamp,locale);
  return v;
 };
 const numeric = new Set<number>([0,5,6,7,8,9,10,11,12,14,15,19]);
 const decimal = /^-?(?:\d+|\d*\.\d+)(?:e[+-]?\d+)?$/i;
 // Preserve canonical numeric spelling (including small exponents and signed values),
 // but continue guarding all user text and machine tokens against spreadsheet formulas.
 const records = rows.map(row=>fields.map((_,i)=>{
  const value=select(row,i);
  const number=value.startsWith("'-")?value.slice(1):value;
  return numeric.has(i)&&decimal.test(number)?number:toCsvCell(value);
 }).concat(extra.map((_,i)=>toCsvCell(row[angle+i]))).join(","));
 return [[...localized,...extra].map(toCsvCell).join(","),...records].join("\r\n");
}
