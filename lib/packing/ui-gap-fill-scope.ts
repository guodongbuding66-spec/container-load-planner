import type {UiLanguage} from "./ui-locales";
export const GAP_FILL_SCOPE:Record<UiLanguage,readonly [title:string,notice:string]>={
 zh:["3D 空隙补货建议","每个 SKU 单独估算，不能相加。建议不等于已验证可装；修改订单后请重新计算。"],
 "zh-TW":["3D 空隙補貨建議","每個 SKU 獨立估算，不可相加。建議不代表已驗證可裝；修改訂單後請重新計算。"],
 en:["3D gap-fill suggestions","Each SKU is a separate estimate, not an addition to the others. Fit is not verified. Recalculate after changing the order."],
 de:["Vorschläge zum Füllen von Lücken in 3D","Jede SKU wird separat geschätzt. Mengen nicht addieren. Die Verladbarkeit ist nicht bestätigt. Nach Änderungen am Auftrag neu berechnen."],
 fr:["Suggestions de remplissage des espaces en 3D","Chaque référence est estimée séparément. Ne pas additionner les quantités. Le chargement n’est pas validé. Recalculez après modification de la commande."],
 es:["Sugerencias para aprovechar huecos en 3D","Cada referencia se estima por separado. No sume las cantidades. La carga no está validada. Vuelva a calcular tras modificar el pedido."],
 pt:["Sugestões para preencher espaços em 3D","Cada SKU é estimado separadamente. Não some as quantidades. O carregamento não foi validado. Recalcule após alterar o pedido."],
 ja:["3D空きスペースへの追加積載候補","SKUごとの個別の見積もりです。数量は合算できません。積載可否は未確認です。注文を変更したら再計算してください。"],
 ko:["3D 빈 공간 추가 적재 제안","SKU별 개별 추정치이므로 수량을 합산하지 마세요. 실제 적재 가능 여부는 검증되지 않았습니다. 주문을 변경한 뒤 다시 계산하세요."],
 ar:["اقتراحات لاستغلال الفراغات ثلاثية الأبعاد","يُقدّر كل صنف على حدة. لا تجمع الكميات. لم يتم التحقق من إمكانية التحميل. أعد الحساب بعد تعديل الطلب."],
 ru:["Варианты заполнения свободного места в 3D","Каждый артикул оценивается отдельно. Не складывайте количества. Возможность погрузки не проверена. После изменения заказа повторите расчёт."],
 it:["Suggerimenti per riempire gli spazi in 3D","Ogni articolo è stimato separatamente. Non sommare le quantità. La possibilità di carico non è verificata. Ricalcola dopo aver modificato l’ordine."],
 pl:["Propozycje wykorzystania wolnej przestrzeni w 3D","Każdy SKU oszacowano osobno. Nie sumuj ilości. Możliwość załadunku nie została potwierdzona. Po zmianie zamówienia przelicz plan ponownie."],
 nl:["Suggesties om vrije ruimte te vullen in 3D","Elke SKU is afzonderlijk geschat. Tel de aantallen niet bij elkaar op. Of de lading past, is niet bevestigd. Bereken opnieuw na wijziging van de bestelling."],
};
