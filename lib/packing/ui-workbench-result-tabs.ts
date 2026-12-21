import {translateWorkbenchExportAction} from "./ui-workbench-export-actions.ts";
import type {UiLanguage} from "./ui-locales";
const keys=["Loading results","Pallet preview","Load preview","Breakdown & review","Optimization","Manifests & exports","Measured base and pallet load data","Packaging specifications and stock","Capacity breakdown"] as const;
type Key=typeof keys[number];
type Row=Readonly<Record<Key,string>>;
type Words<T extends readonly string[]>={ [Index in keyof T]: string };
const row=(...words:Words<typeof keys>):Row=>Object.fromEntries(keys.map((key,i)=>[key,words[i]])) as Row;
const dictionary={
 "zh-TW":row("裝櫃結果","打托預覽","裝櫃預覽","裝載明細與複核","優化試算","清單與匯出","底座實測與托盤載荷資料","包裝規格與庫存","容量計算明細"),
 de:row("Beladeergebnisse","Palettenvorschau","Beladevorschau","Aufschlüsselung und Prüfung","Optimierung","Ladelisten und Exporte","Gemessene Unterbaudaten und Palettenlast","Verpackungsspezifikationen und Bestand","Aufschlüsselung der Kapazität"),
 fr:row("Résultats de chargement","Aperçu de la palette","Aperçu du chargement","Détail et vérification","Optimisation","Manifestes et exportations","Mesures du socle et données de charge de la palette","Spécifications et stock des emballages","Détail du calcul de capacité"),
 es:row("Resultados de carga","Vista previa del palé","Vista previa de la carga","Desglose y revisión","Optimización","Manifiestos y exportaciones","Medidas de la base y carga del palé","Especificaciones y existencias de embalajes","Desglose de capacidad"),
 pt:row("Resultados do carregamento","Prévia do palete","Prévia do carregamento","Detalhes e revisão","Otimização","Manifestos e exportações","Medições da base e carga do palete","Especificações e estoque de embalagens","Detalhamento da capacidade"),
 ja:row("積載結果","パレットのプレビュー","積載プレビュー","内訳と確認","最適化","明細とエクスポート","底台の実測値とパレット荷重データ","梱包仕様と在庫","容量の計算内訳"),
 ko:row("적재 결과","팔레트 미리보기","적재 미리보기","상세 및 검토","최적화","적하 목록 및 내보내기","받침대 실측값 및 팔레트 하중 자료","포장 사양 및 재고","용량 계산 상세"),
 ar:row("نتائج التحميل","معاينة المنصة","معاينة التحميل","التفاصيل والمراجعة","التحسين","قوائم الشحن والتصدير","قياسات القاعدة وبيانات حمولة المنصة","مواصفات مواد التعبئة ومخزونها","تفاصيل حساب السعة"),
 ru:row("Результаты загрузки","Предпросмотр поддона","Предпросмотр загрузки","Сведения и проверка","Оптимизация","Грузовые ведомости и экспорт","Замеры основания и данные о нагрузке на поддон","Спецификации и запасы упаковки","Расчёт вместимости"),
 it:row("Risultati di carico","Anteprima del pallet","Anteprima di carico","Dettagli e verifica","Ottimizzazione","Manifesti di carico ed esportazioni","Misure della base e dati di carico del pallet","Specifiche e scorte degli imballaggi","Dettaglio del calcolo della capacità"),
 pl:row("Wyniki załadunku","Podgląd palety","Podgląd załadunku","Szczegóły i weryfikacja","Optymalizacja","Listy ładunkowe i eksport","Pomiary podstawy i dane o obciążeniu palety","Specyfikacje i zapasy opakowań","Szczegóły obliczenia pojemności"),
 nl:row("Laadresultaten","Palletvoorbeeld","Laadvoorbeeld","Details en controle","Optimalisatie","Vrachtlijsten en exports","Gemeten onderstel- en palletbelastingsgegevens","Verpakkingsspecificaties en voorraad","Uitsplitsing van de capaciteitsberekening"),
} satisfies Record<Exclude<UiLanguage,"zh"|"en">,Row>;

export function translateWorkbenchResultTab(text:string,locale:Exclude<UiLanguage,"zh"|"en">) {
 return Object.hasOwn(dictionary[locale],text)?dictionary[locale][text as Key]:translateWorkbenchExportAction(text,locale);
}
