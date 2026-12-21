import type { UiLanguage } from "./language";

const keys = [
  "header", "title", "intro", "passed", "volume", "defects", "timing", "stressTitle", "stressDescription",
  "caseCount", "run", "running", "export", "failure", "runs", "edgeTitle",
] as const;
type Key = typeof keys[number];
type Row<T extends readonly string[]> = { [I in keyof T]: string };
type Text = Readonly<Record<Key, string>>;
function copy(...words: Row<typeof keys>): Text {
  return Object.fromEntries(keys.map((key, i) => [key, words[i]])) as Text;
}

export const BENCHMARK_TOP_COPY = {
  zh: copy(
    "公开基准与压测中心", "CargoFit 算法基准中心",
    "核验求解结果的基础几何、支撑及数量。BR 风格样本是合成数据，并非原始 OR-Library 数据集。通过校验不代表运输安全认证。",
    "通过校验 / 总次数", "平均容积利用率", "碰撞 / 越界 / 悬空", "构建时耗时 P50 / P95",
    "随机订单压测与基础校验", "按固定随机种子生成多 SKU 订单，逐例检查碰撞、越界、悬空及数量守恒。",
    "样本数", "运行压测", "压测运行中…", "导出 JSON", "压测失败，未生成有效报告。请重试。", "总运行数", "BR 风格合成样本与极端边界用例"),
  "zh-TW": copy(
    "公開基準與壓力測試中心", "CargoFit 演算法基準中心",
    "核對結果的基本幾何、支撐及數量。BR 風格樣本為合成資料，並非原始 OR-Library 資料集。通過核對不代表取得運輸安全認證。",
    "通過檢查／測試總次數", "平均容積利用率", "碰撞／超界／懸空", "建置時耗時 P50／P95",
    "隨機訂單壓力測試與基本檢查", "以固定亂數種子產生多 SKU 訂單，逐例檢查碰撞、超界、懸空及數量守恆。",
    "樣本數量", "執行壓力測試", "壓力測試進行中…", "匯出 JSON", "壓力測試失敗，未產生有效報告。請重試。", "執行總次數", "BR 風格合成樣本與極端邊界案例"),
  en: copy(
    "Public Benchmark & Stress Center", "CargoFit Benchmark Center",
    "Solver results are checked for basic geometry, support and quantity. BR-style samples are synthetic, not the original OR-Library dataset. Passing these checks is not transport safety certification.",
    "Checks passed / total runs", "Mean volume utilization", "Collisions / out of bounds / floating", "Build-time latency P50 / P95",
    "Random-order stress testing and basic checks", "Generates multi-SKU orders from a fixed random seed and checks each run for collisions, out-of-bounds items, missing support and quantity conservation.",
    "Cases", "Run stress test", "Running stress test…", "Export JSON", "The stress test failed. No valid report was generated. Please retry.", "Total runs", "BR-style synthetic samples & extreme edge cases"),
  de: copy(
    "Öffentliche Vergleichs- und Belastungstests", "CargoFit-Vergleichstests",
    "Die Ergebnisse werden auf grundlegende Geometrie, Auflage und Stückzahlen geprüft. Die BR-ähnlichen Fälle sind synthetisch und stammen nicht aus dem Originaldatensatz der OR-Library. Das Bestehen dieser Prüfungen ist keine Transportsicherheitszertifizierung.",
    "Bestandene Prüfungen / Testläufe", "Mittlere Volumenauslastung", "Kollisionen / außerhalb / ohne Auflage", "Laufzeit beim Build P50 / P95",
    "Belastungstest mit Zufallsaufträgen und Grundprüfungen", "Erzeugt Aufträge mit mehreren Artikeln aus einem festen Zufallsstartwert und prüft jeden Lauf auf Kollisionen, Grenzüberschreitungen, fehlende Auflagen und Mengenerhaltung.",
    "Fälle", "Belastungstest starten", "Belastungstest läuft…", "JSON exportieren", "Der Belastungstest ist fehlgeschlagen. Es wurde kein gültiger Bericht erstellt. Bitte erneut versuchen.", "Testläufe insgesamt", "Synthetische Fälle im BR-Stil und extreme Grenzfälle"),
  fr: copy(
    "Centre de tests publics et de mise à l’épreuve", "Tests de référence CargoFit",
    "Les résultats sont vérifiés quant à la géométrie de base, aux appuis et aux quantités. Les cas de type BR sont synthétiques : ils ne proviennent pas du jeu de données original de l’OR-Library. Réussir ces vérifications ne constitue pas une certification de sécurité du transport.",
    "Tests réussis / nombre d’essais", "Utilisation moyenne du volume", "Collisions / hors limites / sans appui", "Temps mesuré à la compilation P50 / P95",
    "Tests de charge sur commandes aléatoires et vérifications de base", "Génère des commandes multi-références à partir d’une graine fixe et vérifie les collisions, les dépassements, les appuis manquants et la conservation des quantités à chaque essai.",
    "Cas", "Lancer le test de charge", "Test de charge en cours…", "Exporter en JSON", "Le test de charge a échoué. Aucun rapport valide n’a été produit. Réessayez.", "Nombre total d’essais", "Cas synthétiques de type BR et cas limites extrêmes"),
  es: copy(
    "Centro público de pruebas de referencia y de estrés", "Pruebas de referencia de CargoFit",
    "Se comprueban la geometría básica, los apoyos y las cantidades de los resultados. Las muestras de tipo BR son sintéticas, no el conjunto de datos original de OR-Library. Superar estas comprobaciones no certifica la seguridad del transporte.",
    "Pruebas superadas / ejecuciones", "Utilización media del volumen", "Colisiones / fuera de límites / sin apoyo", "Latencia en la compilación P50 / P95",
    "Prueba de estrés con pedidos aleatorios y comprobaciones básicas", "Genera pedidos con varios SKU a partir de una semilla fija y comprueba en cada ejecución las colisiones, los límites, los apoyos y la conservación de las cantidades.",
    "Casos", "Ejecutar prueba de estrés", "Ejecutando prueba de estrés…", "Exportar JSON", "La prueba de estrés falló. No se generó un informe válido. Vuelva a intentarlo.", "Ejecuciones totales", "Muestras sintéticas de tipo BR y casos límite extremos"),
  pt: copy(
    "Centro público de testes de referência e de estresse", "Testes de referência do CargoFit",
    "Os resultados são verificados quanto à geometria básica, ao apoio e às quantidades. As amostras do tipo BR são sintéticas e não pertencem ao conjunto de dados original da OR-Library. Passar nessas verificações não certifica a segurança do transporte.",
    "Testes aprovados / execuções", "Utilização média do volume", "Colisões / fora dos limites / sem apoio", "Latência na compilação P50 / P95",
    "Teste de estresse de pedidos aleatórios e verificações básicas", "Gera pedidos com vários SKUs usando uma semente fixa e verifica em cada execução colisões, limites, falta de apoio e conservação das quantidades.",
    "Casos", "Executar teste de estresse", "Teste de estresse em execução…", "Exportar JSON", "O teste de estresse falhou. Nenhum relatório válido foi gerado. Tente novamente.", "Total de execuções", "Amostras sintéticas do tipo BR e casos de limite extremo"),
  ja: copy(
    "公開ベンチマーク・負荷試験センター", "CargoFit ベンチマークセンター",
    "計算結果の基本的な形状、支持、数量を確認します。BR形式のサンプルは合成データであり、OR-Library の元データではありません。確認を通過しても輸送安全の認証にはなりません。",
    "確認合格数／総試行数", "平均容積利用率", "衝突／範囲外／支持なし", "ビルド時の処理時間 P50／P95",
    "ランダム注文の負荷試験と基本確認", "固定乱数シードから複数SKUの注文を生成し、衝突、範囲外、支持なし、数量の整合性を試行ごとに確認します。",
    "ケース数", "負荷試験を実行", "負荷試験を実行中…", "JSON をエクスポート", "負荷試験に失敗し、有効なレポートが生成されませんでした。再試行してください。", "総試行数", "BR形式の合成サンプルと極端な境界ケース"),
  ko: copy(
    "공개 벤치마크 및 부하 테스트 센터", "CargoFit 벤치마크 센터",
    "계산 결과의 기본 기하 조건, 지지 상태와 수량을 확인합니다. BR 방식 사례는 합성 데이터이며 원본 OR-Library 데이터 세트가 아닙니다. 검사 통과는 운송 안전 인증을 뜻하지 않습니다.",
    "검사 통과 / 총 실행", "평균 부피 활용률", "충돌 / 범위 초과 / 지지 없음", "빌드 시 처리 시간 P50 / P95",
    "무작위 주문 부하 테스트 및 기본 검증", "고정 난수 시드로 여러 SKU의 주문을 생성하고 각 실행에서 충돌, 경계 초과, 지지 부족과 수량 보존을 확인합니다.",
    "사례 수", "부하 테스트 실행", "부하 테스트 실행 중…", "JSON 내보내기", "부하 테스트에 실패했습니다. 유효한 보고서가 생성되지 않았습니다. 다시 시도하세요.", "총 실행 수", "BR 방식 합성 사례와 극한 경계 사례"),
  ar: copy(
    "مركز الاختبارات المرجعية واختبارات الضغط العامة", "مركز CargoFit للاختبارات المرجعية",
    "تُفحص النتائج للتحقق من الأبعاد والدعم والكميات. العينات على نمط BR اصطناعية وليست مجموعة بيانات OR-Library الأصلية. اجتياز هذه الفحوص لا يعني الحصول على شهادة سلامة النقل.",
    "الفحوص المجتازة / إجمالي الاختبارات", "متوسط استغلال الحجم", "التصادم / تجاوز الحدود / انعدام الدعم", "زمن المعالجة وقت البناء P50 / P95",
    "اختبار ضغط للطلبات العشوائية وفحوص أساسية", "ينشئ طلبات متعددة الأصناف ببذرة عشوائية ثابتة، ويفحص كل محاولة لرصد التصادم وتجاوز الحدود وانعدام الدعم والتحقق من ثبات الكميات.",
    "عدد الحالات", "شغّل اختبار الضغط", "اختبار الضغط قيد التشغيل…", "صدّر بصيغة JSON", "فشل اختبار الضغط ولم يُنشأ تقرير صالح. أعد المحاولة.", "إجمالي مرات التشغيل", "عينات اصطناعية على نمط BR وحالات حدّية قصوى"),
  ru: copy(
    "Центр открытых сравнительных и нагрузочных тестов", "Сравнительные тесты CargoFit",
    "В результатах проверяются базовая геометрия, опора и количество. Примеры в стиле BR синтетические и не относятся к исходному набору OR-Library. Прохождение проверок не является сертификацией безопасности перевозки.",
    "Успешные проверки / всего прогонов", "Среднее использование объёма", "Пересечения / за границами / без опоры", "Задержка при сборке P50 / P95",
    "Нагрузочное тестирование случайных заказов и базовые проверки", "Создаёт заказы с несколькими артикулами из фиксированного начального значения и проверяет пересечения, выход за границы, отсутствие опоры и сохранение количества.",
    "Число случаев", "Запустить нагрузочный тест", "Идёт нагрузочное тестирование…", "Экспортировать JSON", "Нагрузочный тест не пройден. Действительный отчёт не создан. Повторите попытку.", "Всего прогонов", "Синтетические примеры в стиле BR и крайние граничные случаи"),
  it: copy(
    "Centro pubblico di test comparativi e di stress", "Test di riferimento CargoFit",
    "I risultati vengono verificati per geometria di base, appoggio e quantità. I campioni in stile BR sono sintetici e non provengono dal dataset originale OR-Library. Il superamento di questi controlli non certifica la sicurezza del trasporto.",
    "Controlli superati / esecuzioni", "Utilizzo medio del volume", "Collisioni / fuori limite / senza appoggio", "Latenza in fase di compilazione P50 / P95",
    "Test di stress su ordini casuali e controlli di base", "Genera ordini con più SKU da un seme fisso e controlla per ogni prova collisioni, superamento dei limiti, mancanza di appoggio e conservazione delle quantità.",
    "Casi", "Avvia il test di stress", "Test di stress in corso…", "Esporta JSON", "Test di stress non riuscito. Non è stato creato un rapporto valido. Riprova.", "Esecuzioni totali", "Campioni sintetici in stile BR e casi limite estremi"),
  pl: copy(
    "Publiczne centrum testów porównawczych i obciążeniowych", "Testy porównawcze CargoFit",
    "Sprawdzane są podstawowa geometria, podparcie i liczby sztuk. Przypadki w stylu BR są syntetyczne i nie stanowią oryginalnego zbioru OR-Library. Przejście kontroli nie jest certyfikacją bezpieczeństwa transportu.",
    "Zaliczone kontrole / wszystkie testy", "Średnie wykorzystanie objętości", "Kolizje / poza obrysem / bez podparcia", "Czas podczas budowania P50 / P95",
    "Test obciążeniowy losowych zamówień i podstawowe kontrole", "Generuje zamówienia z wieloma SKU na podstawie stałego ziarna i sprawdza każdy test pod kątem kolizji, przekroczeń granic, braku podparcia i zgodności ilości.",
    "Liczba przypadków", "Uruchom test obciążeniowy", "Trwa test obciążeniowy…", "Eksportuj JSON", "Test obciążeniowy nie powiódł się. Nie wygenerowano prawidłowego raportu. Spróbuj ponownie.", "Łączna liczba testów", "Syntetyczne przypadki w stylu BR i skrajne przypadki graniczne"),
  nl: copy(
    "Openbaar centrum voor vergelijkings- en stresstests", "Vergelijkende tests van CargoFit",
    "De resultaten worden gecontroleerd op basisgeometrie, ondersteuning en aantallen. De voorbeelden in BR-stijl zijn synthetisch en komen niet uit de oorspronkelijke OR-Library-dataset. Slagen voor deze controles is geen certificering van transportveiligheid.",
    "Geslaagde controles / totale tests", "Gemiddeld volumegebruik", "Botsingen / buiten de grenzen / zonder steun", "Verwerkingstijd tijdens de build P50 / P95",
    "Stresstest met willekeurige orders en basiscontroles", "Genereert orders met meerdere SKU’s uit een vaste toevalswaarde en controleert per test op botsingen, grensoverschrijdingen, ontbrekende steun en behoud van aantallen.",
    "Gevallen", "Start de stresstest", "Stresstest wordt uitgevoerd…", "Exporteer JSON", "De stresstest is mislukt. Er is geen geldig rapport aangemaakt. Probeer het opnieuw.", "Totaal aantal tests", "Synthetische voorbeelden in BR-stijl en extreme grensgevallen"),
} satisfies Record<UiLanguage, Text>;
