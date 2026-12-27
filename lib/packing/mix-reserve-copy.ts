import type {UiLanguage} from "./ui-registry";

export const headCopy:Record<UiLanguage,readonly [string,string,string]>={
  zh:["柜头最小净距","从最深处的柜壁量到货物，含基础预留。0 为自动。","未找到符合柜头净距的方案。请核对两端预留、承压限制和柜数。"],
  "zh-TW":["櫃頭最小淨距","從最深處的櫃壁量到貨物，含基本預留。0 為自動。","找不到符合櫃頭淨距的方案。請核對兩端預留、承壓限制和櫃數。"],
  en:["Minimum front clearance","From the wall opposite the doors to the cargo, including base clearance. 0 = automatic.","No layout met the front clearance. Check both end gaps, top-load limits and container count."],
  de:["Mindestabstand zur Stirnwand","Abstand zwischen Ladung und Stirnwand gegenüber der Tür, einschließlich Grundabstand. 0 = automatisch.","Kein Ladeplan erfüllt den Mindestabstand zur Stirnwand. Beide Endabstände, Auflastgrenzen und Containeranzahl prüfen."],
  fr:["Distance minimale à la paroi avant","Entre la paroi opposée aux portes et la marchandise, marge de base incluse. 0 = automatique.","Aucun plan ne respecte la distance à la paroi avant. Vérifiez les deux marges, les charges admissibles et le nombre de conteneurs."],
  es:["Distancia mínima a la pared frontal","Desde la pared opuesta a las puertas hasta la carga, incluido el margen básico. 0 = automático.","Ningún plan cumple la distancia frontal. Revise ambos márgenes, los límites de carga superior y el número de contenedores."],
  pt:["Folga frontal mínima","Da parede oposta às portas até à carga, incluindo a folga de base. 0 = automático.","Nenhum plano respeita a folga frontal. Verifique as folgas nas duas extremidades, os limites de carga superior e a quantidade de contentores."],
  it:["Distanza minima dalla parete anteriore","Tra il carico e la parete opposta alle porte, incluso il margine di base. 0 = automatico.","Nessun piano rispetta la distanza anteriore. Controlla i due margini, i limiti di carico sovrapposto e il numero di container."],
  nl:["Minimale afstand tot de voorwand","Tussen de lading en de wand tegenover de deuren, inclusief de basismarge. 0 = automatisch.","Geen indeling voldoet aan de afstand tot de voorwand. Controleer beide marges, de stapelbelasting en het aantal containers."],
  pl:["Minimalny odstęp od ściany przedniej","Od ściany naprzeciw drzwi do ładunku, z uwzględnieniem podstawowego odstępu. 0 = automatycznie.","Nie znaleziono układu z takim odstępem z przodu. Sprawdź oba odstępy, limity obciążenia od góry i liczbę kontenerów."],
  ja:["奥壁との最小間隔","扉の反対側の壁から貨物までの距離です。基本の余白を含み、0 は自動です。","奥壁との間隔を満たす配置がありません。前後の余白、上載荷重の上限、コンテナ数を確認してください。"],
  ko:["안쪽 벽 최소 간격","문 반대편 벽에서 화물까지의 거리로 기본 간격을 포함합니다. 0은 자동입니다.","안쪽 벽 간격을 충족하는 배치가 없습니다. 양쪽 간격, 상부 하중 한도와 컨테이너 수를 확인하세요."],
  ru:["Минимальный зазор у передней стенки","От стенки напротив дверей до груза с учётом базового зазора. 0 — автоматически.","Не найдена схема с таким передним зазором. Проверьте оба зазора, пределы нагрузки сверху и число контейнеров."],
  ar:["الحد الأدنى للخلوص الأمامي","من الجدار المقابل للأبواب إلى الحمولة، بما في ذلك الخلوص الأساسي. 0 يعني الضبط التلقائي.","لم يُعثر على ترتيب يحقق الخلوص الأمامي. تحقق من الخلوص عند الطرفين وحدود الحمل العلوي وعدد الحاويات."],
};

// A physical distance at the doors, including the standard wall allowance.
// Never present an automatic target as an approved securing specification.
type Labels = readonly [minimum:string, help:string, actual:string, extra:string, auto:string, unavailable:string];
export const reserveCopy:Record<UiLanguage,Labels>={
  zh:["门端绑扎最小净距","填货物到关闭柜门的总距离，含基础预留。0 为自动优化，已有更严格的预留仍生效。","门端实距","超出设定值","自动优化","未找到可核实门端净距的合规摆位。请检查柜型、必装数量和预留，或增加柜数。"],
  "zh-TW":["櫃門端綁紮最小淨距","請填貨物至關閉櫃門的總距離，含基本預留。0 為自動最佳化，原有較嚴格的預留仍適用。","櫃門端實際淨距","超出設定值","自動最佳化","找不到可確認櫃門淨距且符合要求的配置。請檢查櫃型、必裝數量及預留，或增加櫃數。"],
  en:["Minimum lashing space at doors","Enter the total gap from cargo to closed doors, including the base allowance. Use 0 to optimize automatically. Stricter existing limits still apply.","Actual door-end gap","Above requested minimum","Automatic","No layout could be verified against the door clearance. Check the equipment, required quantities and allowance, or add another load."],
  de:["Mindestabstand zur Tür für die Ladungssicherung","Gesamtabstand zur geschlossenen Tür einschließlich Grundreserve eingeben. 0 optimiert automatisch. Strengere Vorgaben bleiben bestehen.","Tatsächlicher Türabstand","Über dem Sollwert","Automatisch","Keine Anordnung mit nachweislich ausreichendem Türabstand gefunden. Fahrzeug, Pflichtmengen und Reserve prüfen oder eine weitere Ladung einplanen."],
  fr:["Espace minimal d’arrimage aux portes","Saisissez la distance totale entre la cargaison et les portes fermées, réserve de base comprise. 0 active l’optimisation automatique. Les limites plus strictes restent applicables.","Distance réelle aux portes","Marge au-delà du minimum","Automatique","Aucun plan avec un dégagement vérifié et suffisant aux portes. Vérifiez le véhicule, les quantités obligatoires et la réserve, ou ajoutez un chargement."],
  es:["Espacio mínimo de amarre junto a las puertas","Indique la distancia total entre la carga y las puertas cerradas, incluida la reserva básica. 0 activa la optimización automática. Se mantienen los límites más estrictos.","Distancia real a las puertas","Margen sobre el mínimo","Automático","No se encontró una disposición con suficiente espacio verificado junto a las puertas. Revise el vehículo, las cantidades obligatorias y la reserva o añada otra carga."],
  pt:["Espaço mínimo para amarração junto às portas","Informe a distância total entre a carga e as portas fechadas, incluindo a reserva básica. 0 ativa a otimização automática. Os limites mais rigorosos continuam válidos.","Distância real até às portas","Folga acima do mínimo","Automático","Não foi possível verificar uma disposição com espaço suficiente junto às portas. Confira o veículo, as quantidades obrigatórias e a reserva ou adicione outra carga."],
  ja:["扉側の固縛に必要な最小間隔","基本の余裕を含め、貨物から閉じた扉までの総距離を入力します。0 は自動最適化です。既存のより厳しい制約も適用されます。","扉までの実際の間隔","設定値を超える余裕","自動最適化","扉までの間隔を確認でき、条件を満たす配置が見つかりません。車両・コンテナの種類、必須数量、余裕を確認するか、積載台数を増やしてください。"],
  ko:["출입문 쪽 결박 최소 간격","기본 여유를 포함해 화물과 닫힌 문 사이의 전체 거리를 입력하세요. 0은 자동 최적화입니다. 더 엄격한 기존 제한은 유지됩니다.","출입문까지 실제 간격","설정값을 초과한 여유","자동 최적화","출입문 간격을 확인할 수 있고 조건에 맞는 배치가 없습니다. 차량이나 컨테이너의 종류, 필수 수량, 여유를 확인하거나 대수를 늘리세요."],
  ar:["أدنى مسافة للربط عند الأبواب","أدخل المسافة الكلية بين الحمولة والأبواب المغلقة، بما فيها الخلوص الأساسي. أدخل 0 للتحسين التلقائي. تظل القيود الأشد سارية.","المسافة الفعلية إلى الأبواب","المسافة الزائدة عن الحد المطلوب","تلقائي","لم يتم العثور على ترتيب يحقق الخلوص المطلوب عند الأبواب ويمكن التحقق منه. راجع نوع الحاوية والكميات الإلزامية والخلوص أو أضف حمولة أخرى."],
  ru:["Минимальный зазор у дверей для крепления","Укажите расстояние от груза до закрытых дверей с учётом базового запаса. 0 включает автоматическую оптимизацию. Более строгие ограничения сохраняются.","Фактический зазор у дверей","Сверх заданного минимума","Автоматически","Не найдена схема с подтверждённым зазором у дверей. Проверьте тип кузова, обязательное количество и запас или добавьте ещё одну загрузку."],
  it:["Spazio minimo per il fissaggio alle porte","Inserire la distanza totale tra la merce e le porte chiuse, incluso il margine di base. 0 attiva l’ottimizzazione automatica. Restano validi i limiti più restrittivi.","Distanza effettiva dalle porte","Margine oltre il minimo","Automatico","Nessuna disposizione con spazio sufficiente verificato alle porte. Controllare il mezzo, le quantità obbligatorie e il margine o aggiungere un carico."],
  pl:["Minimalny odstęp przy drzwiach na mocowanie","Podaj całkowitą odległość ładunku od zamkniętych drzwi z uwzględnieniem podstawowego zapasu. Wartość 0 włącza optymalizację automatyczną. Nadal obowiązują surowsze ograniczenia.","Rzeczywisty odstęp przy drzwiach","Zapas ponad wymagane minimum","Automatycznie","Nie znaleziono układu z potwierdzonym odstępem przy drzwiach. Sprawdź rodzaj pojazdu, ilości obowiązkowe i zapas lub dodaj kolejny transport."],
  nl:["Minimale ruimte bij de deuren voor ladingzekering","Vul de totale afstand tussen de lading en de gesloten deuren in, inclusief de basisreserve. Kies 0 voor automatische optimalisatie. Strengere eisen blijven gelden.","Werkelijke afstand tot de deuren","Ruimte boven het minimum","Automatisch","Geen indeling met aantoonbaar voldoende ruimte bij de deuren gevonden. Controleer het voertuig, de verplichte aantallen en de reserve of plan een extra lading."],
};

export const endCaution:Record<UiLanguage,string>={
  zh:"端部余量偏小，需复核", "zh-TW":"端部餘量偏小，需複核",
  en:"Check the small end margin", de:"Geringen Restabstand am Ende prüfen",
  fr:"Vérifier la faible marge en bout", es:"Revise el escaso margen en el extremo",
  pt:"Verifique a pequena margem na extremidade", ja:"端部の余裕が小さいため要確認",
  ko:"끝부분의 여유 공간이 작아 확인이 필요합니다", ar:"تحقّق من ضيق الهامش عند الطرف",
  ru:"Проверьте малый запас у торца", it:"Verificare il margine ridotto all’estremità",
  pl:"Sprawdź mały zapas na końcu", nl:"Controleer de kleine marge aan het uiteinde",
};
