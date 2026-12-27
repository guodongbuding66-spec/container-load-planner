import {translateUi,type UiLanguage} from "./translate-ui";
import type {OperationEvent,OperationState,OperationTask} from "./operations";
import type {FieldAction} from "./field-journal";

type Message=[string,string];
export const operationLabels:Record<OperationState["status"],Message>={pending:["未核对","Pending"],confirmed:["已人工确认","Manually confirmed"],exception:["存在异常","Exception"],reopened:["已撤回，待重查","Reopened"],conflict:["并行记录冲突","Concurrent conflict"],stale:["前置已变，需复核","Prerequisite changed; review needed"]};
export const operationActions:Record<OperationEvent["action"],Message>={confirm:["确认","Confirm"],exception:["异常","Exception"],reopen:["撤回重查","Reopen"]};
export const fieldActions={
 load:["确认已装","Confirm loaded"], unload:["撤回已装","Reverse loaded"],
 missing:["登记缺箱","Record missing"], damage:["登记损伤","Record damage"],
 clear:["清除异常","Clear exception"], resolve:["记录冲突处理","Record conflict resolution"],
} as const satisfies Record<FieldAction,readonly [string,string]>;

type Copy = readonly [
  plan:string, revision:string, record:string, event:string, time:string, inspector:string, note:string, device:string, scanned:string, unit:string, condition:string, photos:string, handover:string, sourceRevision:string, weighing:string, scope:string, complete:string, measured:string, tareSource:string, planned:string, difference:string, overload:string, reserved:string, install:string, release:string, remove:string, action:string, witnesses:string
];
const lexicon = {
  "zh":["计划", "版本", "记录", "事件", "时间", "核对人", "备注", "设备", "扫描单元", "关联单元", "状态", "照片", "交接", "来源版本", "称重", "范围", "整柜装载", "实测", "自重来源", "计划", "差额", "超载", "核对区域预留", "安装附件", "核对区域释放", "拆除附件", "操作", "前置依据"],
  "zh-TW":["計畫", "版本", "紀錄", "事件", "時間", "核對人", "備註", "裝置", "掃描單元", "關聯單元", "狀態", "照片", "交接", "來源版本", "稱重", "範圍", "整櫃裝載", "實測", "自重來源", "計畫", "差額", "超載", "核對預留區域", "安裝附件", "核對區域釋放", "拆除附件", "操作", "前置依據"],
  "en":["Plan", "Revision", "Record", "Event", "Time", "Inspector", "Note", "Device", "Scanned unit", "Affected unit", "Condition", "Photos", "Handover", "Source revision", "Weighing", "Scope", "Complete load", "Measured", "Tare source", "Planned", "Difference", "Overload", "Check reserved region", "Install material", "Check reserved region release", "Remove material", "Action", "Prerequisite evidence"],
  "de":["Plan", "Version", "Eintrag", "Ereignis", "Zeitpunkt", "Prüfer", "Anmerkung", "Gerät", "Gescannte Einheit", "Betroffene Einheit", "Zustand", "Fotos", "Übergabe", "Quellversion", "Wägung", "Umfang", "Gesamte Ladung", "Gemessen", "Quelle der Tara", "Geplant", "Abweichung", "Überlast", "Freihaltebereich prüfen", "Material anbringen", "Freigabe des Bereichs prüfen", "Material entfernen", "Aktion", "Nachweis der Vorprüfung"],
  "fr":["Plan", "Version", "Enregistrement", "Événement", "Heure", "Contrôleur", "Remarque", "Appareil", "Unité scannée", "Unité concernée", "État", "Photos", "Remise", "Version source", "Pesée", "Portée", "Chargement complet", "Mesuré", "Source de la tare", "Prévu", "Écart", "Surcharge", "Vérifier la zone réservée", "Installer le matériel", "Vérifier la libération de la zone", "Retirer le matériel", "Action", "Justificatifs préalables"],
  "es":["Plan", "Versión", "Registro", "Evento", "Hora", "Inspector", "Nota", "Dispositivo", "Unidad escaneada", "Unidad afectada", "Estado", "Fotos", "Entrega", "Versión de origen", "Pesaje", "Alcance", "Carga completa", "Medido", "Fuente de la tara", "Previsto", "Diferencia", "Sobrecarga", "Verificar la zona reservada", "Instalar material", "Verificar que la zona esté libre", "Retirar material", "Acción", "Pruebas previas"],
  "pt":["Plano", "Versão", "Registro", "Evento", "Horário", "Inspetor", "Observação", "Dispositivo", "Unidade lida", "Unidade afetada", "Estado", "Fotos", "Entrega", "Versão de origem", "Pesagem", "Escopo", "Carga completa", "Medido", "Origem da tara", "Planejado", "Diferença", "Sobrecarga", "Verificar área reservada", "Instalar material", "Verificar liberação da área", "Remover material", "Ação", "Comprovação dos pré-requisitos"],
  "ja":["計画", "版", "記録", "イベント", "時刻", "確認者", "備考", "端末", "読み取り単位", "対象単位", "状態", "写真", "引き継ぎ", "移行元の版", "計量", "対象範囲", "積載物全体", "実測", "風袋重量の出典", "計画", "差分", "過積載", "確保領域を確認", "付属品を取り付け", "領域の解放を確認", "付属品を取り外し", "操作", "前提条件の確認記録"],
  "ko":["계획", "버전", "기록", "이벤트", "시간", "확인자", "비고", "장치", "스캔 단위", "대상 단위", "상태", "사진", "인계", "원본 버전", "계량", "범위", "전체 적재물", "실측", "용기 중량 출처", "계획", "차이", "초과 중량", "예약 구역 확인", "부속품 설치", "구역 해제 확인", "부속품 제거", "작업", "선행 확인 근거"],
  "ar":["الخطة", "الإصدار", "السجل", "الحدث", "الوقت", "المراجع", "ملاحظة", "الجهاز", "الوحدة الممسوحة", "الوحدة المعنية", "الحالة", "الصور", "التسليم", "إصدار المصدر", "الوزن", "النطاق", "الحمولة الكاملة", "المقاس", "مصدر الوزن الفارغ", "المخطط", "الفرق", "الوزن الزائد", "فحص المنطقة المحجوزة", "تركيب المواد", "التحقق من إخلاء المنطقة", "إزالة المواد", "الإجراء", "أدلة الفحوص السابقة"],
  "ru":["План", "Версия", "Запись", "Событие", "Время", "Проверяющий", "Примечание", "Устройство", "Отсканированная единица", "Затронутая единица", "Состояние", "Фотографии", "Передача", "Исходная версия", "Взвешивание", "Охват", "Весь груз", "Измерено", "Источник массы тары", "По плану", "Отклонение", "Перегруз", "Проверить резервную зону", "Установить материалы", "Проверить освобождение зоны", "Снять материалы", "Действие", "Основания предыдущей проверки"],
  "it":["Piano", "Versione", "Registrazione", "Evento", "Ora", "Ispettore", "Nota", "Dispositivo", "Unità scansionata", "Unità interessata", "Stato", "Foto", "Consegna", "Versione di origine", "Pesatura", "Ambito", "Carico completo", "Misurato", "Fonte della tara", "Previsto", "Differenza", "Sovraccarico", "Verificare la zona riservata", "Installare il materiale", "Verificare lo sgombero della zona", "Rimuovere il materiale", "Azione", "Prove delle verifiche preliminari"],
  "pl":["Plan", "Wersja", "Wpis", "Zdarzenie", "Czas", "Kontroler", "Uwaga", "Urządzenie", "Zeskanowana jednostka", "Jednostka objęta zmianą", "Stan", "Zdjęcia", "Przekazanie", "Wersja źródłowa", "Ważenie", "Zakres", "Cały ładunek", "Pomiar", "Źródło tary", "Plan", "Różnica", "Przeciążenie", "Sprawdź strefę rezerwową", "Zamontuj materiał", "Sprawdź zwolnienie strefy", "Usuń materiał", "Działanie", "Dowody kontroli wstępnej"],
  "nl":["Plan", "Versie", "Registratie", "Gebeurtenis", "Tijdstip", "Controleur", "Opmerking", "Apparaat", "Gescande eenheid", "Betrokken eenheid", "Toestand", "Foto’s", "Overdracht", "Bronversie", "Weging", "Bereik", "Volledige lading", "Gemeten", "Bron van tarra", "Gepland", "Verschil", "Overbelasting", "Gereserveerde ruimte controleren", "Materiaal plaatsen", "Vrijgave van ruimte controleren", "Materiaal verwijderen", "Handeling", "Bewijs van eerdere controles"],
} as const satisfies Record<UiLanguage,Copy>;

// Export a human-readable view. Protocol IDs, event times, user notes and
// attachment names are retained verbatim. JSON remains the round-trip format.
export function fieldCsvCopy(language:UiLanguage){
  const [plan,revision,record,,time,inspector,note,device,scanned,unit,condition,photos,handover,sourceRevision,weighing,scope,complete,measured,tareSource,planned,difference,overload,reserved,install,release,remove,action,witnesses]=lexicon[language];
  const t=(zh:string,en:string)=>translateUi(zh,language,en);
  const prefix=[plan+" ID",revision,revision+" ID"];
  const eventId=t("事件编号","Event ID"),parents=t("承接事件","Parent events");
  const item=t("核对项目","Check item");
  const weight=(label:string)=>label+" (kg)";
  return {
    prefix,
    operations:[...prefix,eventId,item+" ID",t("核对阶段","Check phase"),item,t("当前状态","Current status"),action,time,inspector,note,parents,witnesses],
    events:[...prefix,eventId,time,device+" ID",scanned+" ID",action,unit+" ID",t("已确认装载","Loading confirmed"),condition,parents,note,photos],
    origins:[handover+" ID",sourceRevision+" ID",t("分支末端事件 ID","Event heads")],
    weighing:[...prefix,weighing+" ID",t("称重方式","Weighing method"),scope,t("实称时间","Measurement time"),record+" · "+time,t("称重来源／设备","Weighing source / equipment"),t("磅单／记录编号","Scale ticket / record reference"),
      weight(measured),weight(t("自重","Tare")),tareSource,weight(t("实称净载荷","Measured payload")),
      ...[t("货物","Cargo"),t("包装","Packaging"),t("附件","Accessories"),t("额定载重","Payload")].map(label=>weight(planned+" · "+label)),
      weight(difference),difference+" (%)",weight(overload),note],
    complete,
    method:{"gross-minus-tare":t("整柜总重减柜体皮重","Loaded gross minus container tare"),payload:t("已直接称得装载净重","Directly measured payload")},
    phase:{loading:t("装货与封柜","Loading and closure"),unloading:t("到货与卸货","Arrival and unloading")},
    status:(value:OperationState["status"])=>t(...operationLabels[value]),
    operation:(value:OperationEvent["action"])=>t(...operationActions[value]),
    field:(value:FieldAction)=>{const [z,e]=fieldActions[value];return t(z,e);},
    condition:{none:t("无异常","No exception"),damaged:t("损伤","Damaged"),missing:t("缺件","Missing unit")},
    task:(value:OperationTask)=>{
      if(!value.accessoryId)return t(...value.label);
      // Split only the fixed application prefix. An accessory name can itself
      // contain colons, technical terms or mixed-language source text.
      const [raw]=value.label,split=raw.indexOf("：");
      const tag=raw.slice(0,split);
      const label=tag==="核对预留区域"?reserved:tag==="安装附件"?install:tag==="核对区域释放"?release:remove;
      return label+" · "+raw.slice(split+1);
    },
  };
}
export type FieldCsvCopy=ReturnType<typeof fieldCsvCopy>;
