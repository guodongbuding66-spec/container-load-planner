"use client";
import {useState} from "react";
import {Check} from "lucide-react";
import type {MixLine} from "../lib/packing/consolidation";
import {mixWords} from "../lib/packing/mix-copy";
import type {UiLanguage} from "../lib/packing/ui-registry";
import css from "./mix-draft-tools.module.css";

const bulk:Record<UiLanguage,[string,string,string]>={
  zh:["批量设置","新增货物","应用到所选范围的全部行，包含其他页。原订单不变。"],
  "zh-TW":["批次設定","新增貨物","套用至所選範圍的所有列，含其他頁。原訂單不變。"],
  en:["Bulk edit","Added goods","Applies to all rows in this group across pages. The original order stays unchanged."],
  de:["Mehrere bearbeiten","Zusatzware","Gilt für alle Zeilen der Gruppe auf allen Seiten. Der Auftrag bleibt unverändert."],
  es:["Edición en bloque","Carga añadida","Se aplica a todas las filas del grupo en todas las páginas. Se conserva el pedido original."],
  fr:["Modification groupée","Ajouts","Toutes les lignes du groupe sont concernées, toutes pages confondues. La commande reste inchangée."],
  pt:["Editar em lote","Carga adicionada","Aplica-se a todas as linhas do grupo em todas as páginas. O pedido original será mantido."],
  ja:["一括設定","追加貨物","全ページの対象行に適用します。元の注文は変わりません。"],
  ko:["일괄 설정","추가 화물","모든 페이지의 대상 행에 적용합니다. 원본 주문은 유지됩니다."],
  ar:["تعديل جماعي","البضائع المضافة","يسري على كل صفوف المجموعة في جميع الصفحات. لن يتغير الطلب الأصلي."],
  ru:["Изменить группу","Добавленный груз","Применяется ко всем строкам группы на всех страницах. Заказ не меняется."],
  it:["Modifica in blocco","Merce aggiunta","Si applica a tutte le righe del gruppo su tutte le pagine. L’ordine resta invariato."],
  pl:["Edycja zbiorcza","Dodany ładunek","Obejmuje wszystkie wiersze grupy na każdej stronie. Zamówienie pozostaje bez zmian."],
  nl:["In één keer wijzigen","Extra goederen","Geldt voor alle rijen van deze groep op alle pagina’s. De bestelling blijft ongewijzigd."],
};

type Props={lang:UiLanguage;rows:MixLine[];floor:boolean;disabled:boolean;onApply:(ids:string[],handling:MixLine["handling"])=>void};
export function MixBulk({lang,rows,floor,disabled,onApply}:Props){
  const [title,added,note]=bulk[lang], t=mixWords(lang);
  const [extra,setExtra]=useState(false);
  const [action,setAction]=useState<MixLine["handling"]>();
  const n=rows.filter(l=>!l.extra).length;
  const isExtra=!n || extra && n!==rows.length;
  const target=rows.filter(l=>l.extra===isExtra);
  if (Math.max(n,rows.length-n)<2) return null;
  const actions:MixLine["handling"][]=isExtra?["loose","pallet"]:["inherit","loose","pallet"];
  const pending=action&&actions.includes(action)&&(!floor||action!=="pallet")?action:undefined;
  return <div className={css.batch} data-testid="mix-bulk">
    <strong>{title}</strong>
    <select aria-label={title} value={isExtra?"added":"base"} disabled={disabled} onChange={e=>{setExtra(e.target.value==="added");setAction(undefined);}}>
      {n>0&&<option value="base">{t.source} · {n}</option>}
      {n<rows.length&&<option value="added">{added} · {rows.length-n}</option>}
    </select>
    {actions.map(k=><button className="button small" type="button" key={k} data-testid={"mix-bulk-"+k} aria-pressed={k===pending}
      disabled={disabled || (k==="pallet"&&floor) || target.every(l=>l.handling===k)}
      onClick={()=>setAction(pending===k?undefined:k)}>{t[k]}</button>)}
    {pending&&<div className={css.tools}>
      <span>{note}</span>
      <button className="button small" type="button" onClick={()=>setAction(undefined)}>{t.cancel}</button>
      <button className="button primary small" data-testid="mix-bulk-apply" type="button" disabled={disabled}
        onClick={()=>{onApply(target.map(l=>l.product.id),pending);setAction(undefined);}}>
        <Check size={15}/>{t[pending]} × {target.length}
      </button>
    </div>}
  </div>;
}
