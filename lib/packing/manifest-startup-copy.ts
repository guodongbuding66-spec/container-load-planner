import type {UiLanguage} from "./ui-registry";

export const manifestStartupCopy:Record<UiLanguage,readonly [waiting:string,unavailable:string,retry:string]>={
  "zh":["正在加载装柜组件，可继续等待或取消。","装柜组件未能启动，请检查网络连接或浏览器设置后重试。","重试"],
  "zh-TW":["正在載入裝櫃元件，可繼續等候或取消。","裝櫃元件無法啟動，請檢查網路連線或瀏覽器設定後重試。","重試"],
  "en":["Loading the planning tool. You can wait or cancel.","The planning tool could not start. Check your connection or browser settings and try again.","Retry"],
  "de":["Die Ladeplanung wird gestartet. Sie können warten oder abbrechen.","Die Ladeplanung konnte nicht gestartet werden. Prüfen Sie Ihre Verbindung oder die Browsereinstellungen und versuchen Sie es erneut.","Erneut versuchen"],
  "fr":["Chargement de l’outil de planification. Vous pouvez patienter ou annuler.","Impossible de démarrer l’outil de planification. Vérifiez votre connexion ou les paramètres du navigateur et réessayez.","Réessayer"],
  "es":["Se está cargando el planificador. Puede esperar o cancelar.","No se pudo iniciar el planificador. Compruebe la conexión o la configuración del navegador y vuelva a intentarlo.","Reintentar"],
  "pt":["Carregando o planejador. Você pode aguardar ou cancelar.","Não foi possível iniciar o planejador. Verifique a conexão ou as configurações do navegador e tente novamente.","Tentar novamente"],
  "ja":["積み付け計算ツールを読み込んでいます。そのまま待つか、キャンセルできます。","計算ツールを起動できませんでした。ネットワーク接続またはブラウザーの設定を確認し、もう一度お試しください。","再試行"],
  "ko":["적재 계획 도구를 불러오는 중입니다. 기다리거나 취소할 수 있습니다.","적재 계획 도구를 시작하지 못했습니다. 네트워크 연결이나 브라우저 설정을 확인하고 다시 시도하세요.","다시 시도"],
  "ar":["جارٍ تحميل أداة تخطيط الحمولة. يمكنك الانتظار أو الإلغاء.","تعذّر تشغيل أداة تخطيط الحمولة. تحقّق من الاتصال بالشبكة أو إعدادات المتصفح ثم أعد المحاولة.","إعادة المحاولة"],
  "ru":["Загружается модуль планирования загрузки. Можно подождать или отменить операцию.","Не удалось запустить модуль планирования загрузки. Проверьте подключение к сети или настройки браузера и повторите попытку.","Повторить"],
  "it":["Caricamento dello strumento di pianificazione. Puoi attendere o annullare.","Impossibile avviare lo strumento di pianificazione. Controlla la connessione o le impostazioni del browser e riprova.","Riprova"],
  "pl":["Trwa uruchamianie narzędzia do planowania załadunku. Możesz poczekać lub anulować.","Nie udało się uruchomić narzędzia do planowania załadunku. Sprawdź połączenie lub ustawienia przeglądarki i spróbuj ponownie.","Spróbuj ponownie"],
  "nl":["De laadplanner wordt gestart. U kunt wachten of annuleren.","De laadplanner kan niet worden gestart. Controleer uw verbinding of browserinstellingen en probeer het opnieuw.","Opnieuw proberen"],
};
