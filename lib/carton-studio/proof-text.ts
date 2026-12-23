import type { UiLanguage } from "../packing/translate-ui";
import { spreadsheetExportLabels } from "../packing/export-locales.ts";

const validation = {
  zh:["请检查刀模尺寸","开槽宽度","PDF 导出失败"],
  "zh-TW":["請檢查刀模尺寸","開槽寬度","PDF 匯出失敗"],
  en:["Check the dieline dimensions","Slot width","PDF export failed"],
  de:["Stanzmaße prüfen","Schlitzbreite","PDF-Export fehlgeschlagen"],
  fr:["Vérifiez les dimensions de découpe","Largeur de fente","Échec de l’export PDF"],
  es:["Revise las medidas del troquel","Ancho de ranura","Error al exportar el PDF"],
  pt:["Verifique as medidas da faca","Largura da ranhura","Falha ao exportar o PDF"],
  ja:["展開図の寸法を確認してください","溝幅","PDF の出力に失敗しました"],
  ko:["전개도 치수를 확인하세요","홈 너비","PDF 내보내기 실패"],
  ar:["تحقق من أبعاد مخطط القص","عرض الشق","تعذر تصدير PDF"],
  ru:["Проверьте размеры развёртки","Ширина паза","Ошибка экспорта PDF"],
  it:["Controlla le dimensioni della fustella","Larghezza della fessura","Esportazione PDF non riuscita"],
  pl:["Sprawdź wymiary wykrojnika","Szerokość szczeliny","Eksport PDF nie powiódł się"],
  nl:["Controleer de maten van de stansvorm","Sleufbreedte","PDF-export mislukt"],
} as const;

export function proofFailure(lang: UiLanguage, style?:string, l=0, w=0, h=0, board=0, slot=0) {
  const [check,width,exportError]=validation[lang];
  if (!style) return exportError;
  const caliper=labels[lang][4];
  const divisor=style==="0427"?4:3;
  const details=[check+" · FEFCO "+style];
  if (board*divisor>=Math.min(l,w,h)) details.push(caliper+" "+board+" mm · "+caliper+" × "+divisor+" < "+Math.min(l,w,h)+" mm");
  if (slot*2>=Math.min(l,w)) details.push(width+" "+slot+" mm · "+width+" × 2 < "+Math.min(l,w)+" mm");
  if (style==="0427"&&(l<50||w<50||h<25)) details.push("L ≥ 50 mm · W ≥ 50 mm · H ≥ 25 mm");
  if (details.length===1) details.push(l+" × "+w+" × "+h+" mm · "+caliper+" "+board+" mm · "+width+" "+slot+" mm");
  return details.join(" · ");
}

// Keep system fonts in the browser. Only glyphs become transparent 600 dpi masks.
// Cut and crease strokes, dimensions and barcodes stay in the original PDF coordinate system.
const labels = {
  zh: ["刀模","校样，请勿用于生产","内尺寸","外尺寸","纸厚","展开尺寸","裁切","压痕","合同号","原产地","中国","越南","第 {0} 箱，共 {1} 箱"],
  "zh-TW": ["刀模","校樣，請勿用於生產","內尺寸","外尺寸","紙厚","展開尺寸","裁切","壓痕","合約號","原產地","中國","越南","第 {0} 箱，共 {1} 箱"],
  en: ["Dieline","Proof only, not for production","Inner","Outer","Caliper","Blank","Cut","Crease","Contract No.","Origin","China","Vietnam","Package {0} of {1}"],
  de: ["Stanzform","Prüfmuster, nicht für die Produktion","Innen","Außen","Dicke","Zuschnitt","Schnitt","Rillung","Vertragsnr.","Ursprung","China","Vietnam","Paket {0} von {1}"],
  fr: ["Tracé de découpe","Épreuve, ne pas produire","Intérieur","Extérieur","Épaisseur","Flan","Découpe","Rainage","N° de contrat","Origine","Chine","Viêt Nam","Colis {0} sur {1}"],
  es: ["Troquel","Prueba, no usar en producción","Interior","Exterior","Espesor","Plancha","Corte","Hendido","N.º de contrato","Origen","China","Vietnam","Bulto {0} de {1}"],
  pt: ["Faca de corte","Prova, não usar na produção","Interno","Externo","Espessura","Chapa","Corte","Vinco","Nº do contrato","Origem","China","Vietnã","Volume {0} de {1}"],
  ja: ["展開図","校正用・生産使用禁止","内寸","外寸","厚さ","展開寸法","切断","折り","契約番号","原産国","中国","ベトナム","全 {1} 箱中 {0} 箱目"],
  ko: ["전개도","교정용, 생산에 사용 금지","내부","외부","두께","전개 치수","절단","접기","계약 번호","원산지","중국","베트남","총 {1}개 중 {0}번째 상자"],
  ar: ["مخطط القص","للمراجعة فقط، يُحظر الإنتاج","الداخل","الخارج","السماكة","اللوح","القص","الطي","رقم العقد","المنشأ","الصين","فيتنام","الطرد {0} من {1}"],
  ru: ["Развёртка","Пробный оттиск, не для производства","Внутри","Снаружи","Толщина","Заготовка","Рез","Биговка","№ договора","Происхождение","Китай","Вьетнам","Место {0} из {1}"],
  it: ["Fustella","Bozza, non usare in produzione","Interno","Esterno","Spessore","Foglio","Taglio","Piega","N. contratto","Origine","Cina","Vietnam","Collo {0} di {1}"],
  pl: ["Wykrojnik","Próba, nie do produkcji","Wewnątrz","Na zewnątrz","Grubość","Arkusz","Cięcie","Big","Nr umowy","Pochodzenie","Chiny","Wietnam","Paczka {0} z {1}"],
  nl: ["Stansvorm","Proef, niet voor productie","Binnen","Buiten","Dikte","Plaat","Snede","Ril","Contractnr.","Herkomst","China","Vietnam","Pakket {0} van {1}"],
} as const;

// PDF text strings must use UTF-16BE with a byte order mark to carry all 14 languages.
export function pdfUnicode(text: string) {
  let hex = "FEFF";
  for (let i = 0; i < text.length; i++) hex += text.charCodeAt(i).toString(16).padStart(4, "0");
  return "<" + hex + ">";
}

const hexBytes = Array.from({length:256}, (_, n) => n.toString(16).padStart(2, "0"));

function glyphMask(text: string, x: number, y: number, sizePt: number, limitPt: number, rtl: boolean, angle = 0) {
  if (!text) return "";
  const scale = 600 / 72;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D");
  const font = `500 ${sizePt * scale}px Arial, sans-serif`;
  ctx.font = font;
  const baseline = Math.ceil(sizePt * scale * 1.12);
  const width = Math.ceil(Math.min(8192, ctx.measureText(text).width + 8));
  const height = Math.ceil(sizePt * scale * 1.55);
  canvas.width = width;
  canvas.height = height;
  ctx.font = font;
  ctx.direction = rtl ? "rtl" : "ltr";
  ctx.textAlign = "left";
  ctx.fillText(text, 4, baseline, Math.max(1, width - 8));
  const pixels = ctx.getImageData(0, 0, width, height).data;
  let bitmap = "";
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col += 8) {
      let byte = 0;
      for (let i = 0; i < 8 && col + i < width; i++) {
        if (pixels[(row * width + col + i) * 4 + 3] >= 112) byte |= 128 >> i;
      }
      bitmap += hexBytes[byte];
    }
    bitmap += "\n";
  }
  const radians = angle * Math.PI / 180, c = Math.cos(radians), s = Math.sin(radians);
  const wPt = Math.min(Math.max(1,limitPt), width / scale);
  const hPt = height / scale;
  const offset = (baseline - height) / scale;
  const matrix = [c*wPt, s*wPt, -s*hPt, c*hPt, x-s*offset, y+c*offset].map(v => v.toFixed(4)).join(" ");
  return [
    "q", matrix + " cm", `/Span << /ActualText ${pdfUnicode(text)} >> BDC`,
    `BI /W ${width} /H ${height} /BPC 1 /IM true /D [1 0] /F /ASCIIHexDecode ID`,
    bitmap + ">", "EI", "EMC", "Q",
  ].join("\n");
}

export function proofText(language: UiLanguage) {
  const [dieline,warning,inner,outer,thickness,blank,cut,crease,contract,origin,china,vietnam,packageCount] = labels[language];
  const {net,gross,size} = spreadsheetExportLabels(language);
  const isolate = (v: string) => language === "ar" ? "\u2066" + v + "\u2069" : v;
  const render = (text: string,x: number,y: number,pt: number,maxPt: number,angle = 0) =>
    glyphMask(text,x,y,pt,maxPt,language === "ar",angle);
  return {dieline,warning,inner,outer,thickness,blank,cut,crease,contract,origin,china,vietnam,packageCount,net,gross,size,isolate,render};
}
export type ProofText = ReturnType<typeof proofText>;
