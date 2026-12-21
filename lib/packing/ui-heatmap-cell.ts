import type {HeatmapCell, HeatmapCellStatus} from "./engineering-heatmaps";
import type {UiLanguage} from "./ui-locales";

type StatusCopy=Readonly<Record<HeatmapCellStatus,string>>;
const row=(empty:string,safe:string,caution:string,high:string,unverified:string):StatusCopy=>({empty,safe,caution,high,unverified});
const status={
 "zh":row("空位","在模型阈值内","需注意","高风险","缺抗压资料，未核验"),
 "zh-TW":row("空位","在模型閾值內","需注意","高風險","缺抗壓資料，未核驗"),
 en:row("Empty","Within modeled threshold","Caution","High risk","No compression data; unverified"),
 de:row("Leer","Innerhalb des Modellgrenzwerts","Vorsicht","Hohes Risiko","Keine Druckfestigkeitsdaten; nicht geprüft"),
 fr:row("Vide","Dans la limite du modèle","Attention","Risque élevé","Résistance à la compression non renseignée ; non vérifié"),
 es:row("Vacío","Dentro del umbral del modelo","Precaución","Riesgo alto","Sin datos de resistencia a compresión; sin verificar"),
 pt:row("Vazio","Dentro do limite do modelo","Atenção","Alto risco","Sem dados de resistência à compressão; não verificado"),
 ja:row("空き","モデルの基準値内","注意","高リスク","圧縮強度データなし、未確認"),
 ko:row("빈 공간","모델 기준값 이내","주의","고위험","압축 강도 자료 없음, 미검증"),
 ar:row("فارغ","ضمن الحد في النموذج","تنبيه","مخاطر مرتفعة","لا توجد بيانات مقاومة الضغط؛ لم يُتحقق"),
 ru:row("Пусто","В пределах порога модели","Внимание","Высокий риск","Нет данных о прочности на сжатие; не проверено"),
 it:row("Vuoto","Entro la soglia del modello","Attenzione","Rischio elevato","Dati di resistenza a compressione mancanti; non verificato"),
 pl:row("Puste","W granicach progu modelu","Uwaga","Wysokie ryzyko","Brak danych o wytrzymałości na ściskanie; niezweryfikowane"),
 nl:row("Leeg","Binnen de modelgrens","Let op","Hoog risico","Geen gegevens over druksterkte; niet geverifieerd"),
} satisfies Record<UiLanguage,StatusCopy>;

/** Display only. Leave solver fields, metric values, and persisted data untouched. */
export function heatmapCellDisplay(cell:HeatmapCell,locale:UiLanguage):string {
 const state=status[locale][cell.status];
 const metric=/^\d/.test(cell.label)?cell.label:"";
 return `[${cell.col+1}, ${cell.row+1}] ${metric?metric+" · ":""}${state}`;
}
