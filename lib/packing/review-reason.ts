import type {ReviewCheck} from "./plan-review";
import type {UiLanguage} from "./ui-registry";

export const REVIEW_TITLES:Record<ReviewCheck["id"],[string,string]>={
  data:["数据一致性","Data consistency"], geometry:["几何与放置约束","Geometry and placement rules"],
  bearing:["承重资料与静态上压","Bearing data and static top load"], path:["装卸路径","Loading and unloading access"],
  securing:["运输固定","Transport securing"],
};

// Keep IDs in the machine report. Translate only the recognized status
// sentences so an order line, user note or file name is never rewritten.
const messages:Record<UiLanguage,readonly [string,string]>={
  zh:["待核验 {0} 项（{1}）。可导出或分享标记为草稿的方案，完成复核后再正式签发。","复核未通过 {0} 项。可导出或分享标记为草稿的方案，处理失败项后再正式签发。"],
  "zh-TW":["待核驗 {0} 項（{1}）。可匯出或分享標記為草稿的方案，完成複核後再正式簽發。","複核未通過 {0} 項。可匯出或分享標記為草稿的方案，處理未通過的項目後再正式簽發。"],
  en:["Checks pending review — {0} ({1}). You can export or share a marked draft. Complete the review before formal release.","Failed checks — {0}. You can export or share a marked draft. Resolve the issues before formal release."],
  de:["Offene Prüfungen – {0} ({1}). Ein gekennzeichneter Entwurf kann exportiert oder geteilt werden. Vor der Freigabe alle Prüfungen abschließen.","Fehlgeschlagene Prüfungen – {0}. Ein gekennzeichneter Entwurf kann exportiert oder geteilt werden. Vor der Freigabe alle Fehler beheben."],
  fr:["Contrôles en attente – {0} ({1}). Vous pouvez exporter ou partager un brouillon identifié comme tel. Terminez les contrôles avant la validation officielle.","Contrôles non validés – {0}. Vous pouvez exporter ou partager un brouillon identifié comme tel. Corrigez les problèmes avant la validation officielle."],
  es:["Controles pendientes – {0} ({1}). Puede exportar o compartir un borrador marcado como tal. Complete la revisión antes de la aprobación oficial.","Controles fallidos – {0}. Puede exportar o compartir un borrador marcado como tal. Resuelva los problemas antes de la aprobación oficial."],
  pt:["Verificações pendentes – {0} ({1}). Pode exportar ou partilhar um rascunho identificado como tal. Conclua a revisão antes da aprovação formal.","Verificações com falha – {0}. Pode exportar ou partilhar um rascunho identificado como tal. Corrija os problemas antes da aprovação formal."],
  ja:["未確認の項目が {0} 件あります（{1}）。下書きと明記した案を出力または共有できます。正式発行の前に確認を完了してください。","不合格の項目が {0} 件あります。下書きと明記した案を出力または共有できます。正式発行の前に問題を解消してください。"],
  ko:["미확인 항목 {0}건({1}). 초안으로 표시된 계획을 내보내거나 공유할 수 있습니다. 정식 발행 전에 검토를 완료하세요.","검토 미통과 항목 {0}건. 초안으로 표시된 계획을 내보내거나 공유할 수 있습니다. 정식 발행 전에 문제를 해결하세요."],
  ar:["عدد الفحوصات المعلّقة {0} ({1}). يمكن تصدير الخطة أو مشاركتها مع تمييزها كمسودة. أكمل المراجعة قبل الإصدار الرسمي.","عدد الفحوصات غير المجتازة {0}. يمكن تصدير الخطة أو مشاركتها مع تمييزها كمسودة. عالج المشكلات قبل الإصدار الرسمي."],
  ru:["Ожидают проверки — {0} ({1}). Можно экспортировать черновик или поделиться им с пометкой о статусе. Перед официальным выпуском завершите проверку.","Не пройдено проверок — {0}. Можно экспортировать черновик или поделиться им с пометкой о статусе. Перед официальным выпуском устраните замечания."],
  it:["Verifiche in sospeso – {0} ({1}). Puoi esportare o condividere una bozza contrassegnata come tale. Completa le verifiche prima dell’approvazione ufficiale.","Verifiche non superate – {0}. Puoi esportare o condividere una bozza contrassegnata come tale. Risolvi i problemi prima dell’approvazione ufficiale."],
  pl:["Oczekujące kontrole – {0} ({1}). Możesz wyeksportować lub udostępnić oznaczoną wersję roboczą. Zakończ kontrole przed oficjalnym zatwierdzeniem.","Nieudane kontrole – {0}. Możesz wyeksportować lub udostępnić oznaczoną wersję roboczą. Usuń problemy przed oficjalnym zatwierdzeniem."],
  nl:["Openstaande controles – {0} ({1}). U kunt een gemarkeerd concept exporteren of delen. Rond de controles af vóór de officiële vrijgave.","Mislukte controles – {0}. U kunt een gemarkeerd concept exporteren of delen. Los de problemen op vóór de officiële vrijgave."],
};

export function localizedReviewReason(value:string,language:UiLanguage,translate:(zh:string,language:UiLanguage,en:string)=>string){
  const pending=/^工程复核存在 (\d+) 项未核验（([a-z /]+)），可导出或分享带标记的草案。完成复核后再正式签发。$/.exec(value)
    ?? /^Engineering review has (\d+) unverified check\(s\) \(([a-z /]+)\)\. Export or share a marked draft\. Complete review before formal release\.$/.exec(value);
  if(pending){
    const ids=pending[2].split(" / ");
    if(ids.some(key=>!Object.hasOwn(REVIEW_TITLES,key)))return;
    const names=ids.map(key=>{
      const [zh,en]=REVIEW_TITLES[key as ReviewCheck["id"]];
      return translate(zh,language,en);
    });
    return messages[language][0].replace("{0}",pending[1]).replace("{1}",names.join(" / "));
  }
  const failed=/^工程复核存在 (\d+) 项失败，可导出或分享带标记的草案。处理失败项后再正式签发。$/.exec(value)
    ?? /^Engineering review has (\d+) failed check\(s\)\. Export or share a marked draft\. Resolve failed checks before formal release\.$/.exec(value);
  if(failed)return messages[language][1].replace("{0}",failed[1]);
}
