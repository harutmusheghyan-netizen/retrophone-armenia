// Shared locale catalog. Source titles, excerpts, licences and technical identifiers
// are deliberately not translated: they are original evidence.
export const languages=Object.freeze(['ru','hy','en']);
const catalog={
 ru:{
  libraryPassage:'Фрагмент из цифровой библиотеки',searchWeb:'Также искать в открытых источниках',searchRetried:'Поиск повторён: {source}',webPassage:'Фрагмент веб-страницы · не проверено',webUnavailable:'Часть внешних источников недоступна; локальные результаты сохранены.',
  runtimeCapabilities:'Доступность локальных парсеров',runtimeNotice:'Наличие инструмента не означает проверку всех документов.',availableLocal:'Доступен',missingLocal:'Не установлен',runtimeUnknown:'Диагностика не выполнена',
  smg:'Группа музеев науки (Великобритания)',nlk:'Национальная библиотека Кореи',nlc:'Национальная библиотека Китая',nlkPortal:'Корейская национальная библиография',nokiaDesign:'Архив дизайна Nokia / Университет Аалто',siemensHistory:'История Siemens',samsungManuals:'Руководства Samsung',sonyManuals:'Руководства Sony',huaweiManuals:'Руководства Huawei',mobileMuseum:'Музей мобильных телефонов',manualDirectory:'Архивы и руководства: ручной просмотр',manualNotice:'Ссылки на официальные каталоги. Автоматическая загрузка не выполняется.',manualOnly:'Ручной просмотр',
  dnb:'Немецкая национальная библиотека',ndl:'Национальная парламентская библиотека Японии',openlibrary:'Open Library',inspectArchive:'Проверить файлы Internet Archive',archiveRestricted:'Доступ ограничен; файлы не добавлены.',
  taskList:'Список задач',rights:'Проверка прав и лицензий',rightsIneligible:'Файл не соответствует условиям одобрения. Загрузка заблокирована.',
  pageTitle:'RetroPhone — исследовательская библиотека',heading:'Исследовательская библиотека',subtitle:'RetroPhone Armenia · локальная лаборатория',preview:'ТЕСТОВАЯ ВЕРСИЯ',language:'Язык интерфейса',
  libraryStatus:'Состояние библиотеки',documents:'Документы',chunks:'Текстовые фрагменты',pending:'Ожидают проверки',ready:'Готовы к загрузке',
  search:'Глубокий поиск',refresh:'Обновить',searchPlaceholder:'Nokia 3310 аккумулятор',searchLabel:'Поисковый запрос',searchButton:'Найти внутри книг',
  discovery:'Международные источники',rightsWarning:'Метаданные не подтверждают право на загрузку документа.',discoveryPlaceholder:'Siemens руководство по ремонту',discoveryLabel:'Название книги или запрос',discoveryButton:'Найти источники',archive:'Internet Archive',
  queue:'Очередь загрузки книг',run:'Обработать одобренные',approvalWarning:'Перед одобрением проверьте доступ и права конкретного файла.',
  evidence:'Сравнение характеристик',modelLabel:'Модель',evidenceButton:'Сравнить источники',
  empty:'Нет записей',working:'Выполняется…',done:'Готово',error:'Не удалось выполнить операцию. Проверьте ввод и локальные настройки.',networkError:'Не удалось связаться с локальным сервером.',authError:'Требуется авторизация.',requestError:'Недопустимый запрос.',busyError:'Другая операция выполняется.',notFound:'Операция не найдена.',hostError:'Недопустимый адрес сервера.',
  invalidLink:'Недопустимая ссылка',unknownSource:'Источник неизвестен',source:'источник',keyRequired:'требуется ключ',metadata:'метаданные',metadataOnly:'только метаданные',kb:'КБ',licenseUnknown:'Лицензия не подтверждена',rightsUnknown:'Права не подтверждены',approve:'Одобрить файл',note:'Основание проверки прав',document:'Документ',page:'Страница',section:'Раздел',locator:'Местоположение в документе',unverified:'Непроверенный фрагмент',sourcesUnavailable:'Недоступные источники: {sources}',filesFound:'Найдено файлов: {count}',enterQuery:'Введите запрос',evidenceSummary:'Непроверенные кандидаты: {candidates} · расхождения: {differences} · публикация запрещена',technicalDetails:'Технические подробности',queueProblem:'Ошибка обработки файла',unknownState:'Неизвестное состояние',unknownField:'Характеристика',
  pending_review:'Проверка прав',stateReady:'Готов к загрузке',running:'Обработка',retry:'Повтор',indexed:'В библиотеке',needs_ocr:'Требуется OCR',blocked:'Заблокирован',failed:'Ошибка',
  battery_capacity_mah:'Ёмкость аккумулятора',battery_voltage_v:'Напряжение аккумулятора',weight_g:'Масса',display_diagonal_in:'Диагональ экрана',internal_storage:'Внутренняя память',
  loc:'Библиотека Конгресса США',crossref:'Crossref',gallica:'Gallica / Национальная библиотека Франции',europeana:'Europeana',
  evidenceNotice:'Сведения источника сохраняются на языке оригинала.'
 },
 hy:{
  libraryPassage:'Հատված թվային գրադարանից',searchWeb:'Որոնել նաև բաց աղբյուրներում',searchRetried:'Որոնումը կրկնվել է՝ {source}',webPassage:'Հատված կայքէջից · չստուգված',webUnavailable:'Արտաքին աղբյուրներից մի քանիսը հասանելի չեն։ Տեղային արդյունքները պահպանված են։',
  runtimeCapabilities:'Տեղային ընթերցիչների հասանելիություն',runtimeNotice:'Գործիքի առկայությունը չի նշանակում բոլոր փաստաթղթերի ստուգում։',availableLocal:'Հասանելի է',missingLocal:'Տեղադրված չէ',runtimeUnknown:'Ախտորոշում չի կատարվել',
  smg:'Գիտության թանգարանների խումբ (Մեծ Բրիտանիա)',nlk:'Կորեայի ազգային գրադարան',nlc:'Չինաստանի ազգային գրադարան',nlkPortal:'Կորեայի ազգային մատենագիտություն',nokiaDesign:'Nokia-ի դիզայնի արխիվ / Աալտոյի համալսարան',siemensHistory:'Siemens-ի պատմություն',samsungManuals:'Samsung-ի ձեռնարկներ',sonyManuals:'Sony-ի ձեռնարկներ',huaweiManuals:'Huawei-ի ձեռնարկներ',mobileMuseum:'Բջջային հեռախոսների թանգարան',manualDirectory:'Արխիվներ և ձեռնարկներ՝ ձեռքով դիտում',manualNotice:'Հղումներ պաշտոնական կատալոգներին։ Ավտոմատ ներբեռնում չի կատարվում։',manualOnly:'Ձեռքով դիտում',
  dnb:'Գերմանիայի ազգային գրադարան',ndl:'Ճապոնիայի ազգային խորհրդարանական գրադարան',openlibrary:'Open Library',inspectArchive:'Ստուգել Internet Archive-ի ֆայլերը',archiveRestricted:'Հասանելիությունը սահմանափակ է, ֆայլեր չեն ավելացվել։',
  taskList:'Առաջադրանքների ցանկ',rights:'Իրավունքների և լիցենզիաների ստուգում',rightsIneligible:'Ֆայլը չի համապատասխանում հաստատման պայմաններին։ Ներբեռնումն արգելափակված է։',
  pageTitle:'RetroPhone — հետազոտական գրադարան',heading:'Հետազոտական գրադարան',subtitle:'RetroPhone Armenia · տեղային լաբորատորիա',preview:'ՓՈՐՁՆԱԿԱՆ',language:'Միջերեսի լեզու',
  libraryStatus:'Գրադարանի վիճակը',documents:'Փաստաթղթեր',chunks:'Տեքստային հատվածներ',pending:'Սպասում են ստուգման',ready:'Պատրաստ են ներբեռնման',
  search:'Խորքային որոնում',refresh:'Թարմացնել',searchPlaceholder:'Nokia 3310 մարտկոց',searchLabel:'Որոնման հարցում',searchButton:'Որոնել գրքերում',
  discovery:'Միջազգային աղբյուրներ',rightsWarning:'Մետատվյալները չեն հաստատում փաստաթուղթը ներբեռնելու իրավունքը։',discoveryPlaceholder:'Siemens վերանորոգման ձեռնարկ',discoveryLabel:'Գրքի անուն կամ հարցում',discoveryButton:'Գտնել աղբյուրներ',archive:'Internet Archive',
  queue:'Գրքերի ներբեռնման հերթ',run:'Մշակել հաստատվածները',approvalWarning:'Հաստատելուց առաջ ստուգեք տվյալ ֆայլի հասանելիությունն ու իրավունքները։',
  evidence:'Բնութագրերի համեմատություն',modelLabel:'Մոդել',evidenceButton:'Համեմատել աղբյուրները',
  empty:'Գրառումներ չկան',working:'Կատարվում է…',done:'Պատրաստ է',error:'Գործողությունը չհաջողվեց։ Ստուգեք մուտքագրված տվյալներն ու տեղային կարգավորումները։',networkError:'Չհաջողվեց միանալ տեղային սերվերին։',authError:'Պահանջվում է նույնականացում։',requestError:'Անթույլատրելի հարցում։',busyError:'Մեկ այլ գործողություն ընթացքի մեջ է։',notFound:'Գործողությունը չի գտնվել։',hostError:'Սերվերի անթույլատրելի հասցե։',
  invalidLink:'Անթույլատրելի հղում',unknownSource:'Աղբյուրն անհայտ է',source:'աղբյուր',keyRequired:'պահանջվում է բանալի',metadata:'մետատվյալներ',metadataOnly:'միայն մետատվյալներ',kb:'ԿԲ',licenseUnknown:'Լիցենզիան հաստատված չէ',rightsUnknown:'Իրավունքները հաստատված չեն',approve:'Հաստատել ֆայլը',note:'Իրավունքների ստուգման հիմքը',document:'Փաստաթուղթ',page:'Էջ',section:'Բաժին',locator:'Տեղը փաստաթղթում',unverified:'Չստուգված հատված',sourcesUnavailable:'Անհասանելի աղբյուրներ՝ {sources}',filesFound:'Գտնված ֆայլեր՝ {count}',enterQuery:'Մուտքագրեք հարցումը',evidenceSummary:'Չստուգված թեկնածուներ՝ {candidates} · անհամապատասխանություններ՝ {differences} · հրապարակումն արգելված է',technicalDetails:'Տեխնիկական մանրամասներ',queueProblem:'Ֆայլի մշակման սխալ',unknownState:'Անհայտ վիճակ',unknownField:'Բնութագիր',
  pending_review:'Իրավունքների ստուգում',stateReady:'Պատրաստ է ներբեռնման',running:'Մշակում',retry:'Կրկնափորձ',indexed:'Գրադարանում է',needs_ocr:'Պահանջվում է OCR',blocked:'Արգելափակված է',failed:'Սխալ',
  battery_capacity_mah:'Մարտկոցի տարողություն',battery_voltage_v:'Մարտկոցի լարում',weight_g:'Զանգված',display_diagonal_in:'Էկրանի անկյունագիծ',internal_storage:'Ներքին հիշողություն',
  loc:'ԱՄՆ Կոնգրեսի գրադարան',crossref:'Crossref',gallica:'Gallica / Ֆրանսիայի ազգային գրադարան',europeana:'Europeana',
  evidenceNotice:'Աղբյուրի տեղեկությունները պահպանվում են բնագրի լեզվով։'
 },
 en:{
  libraryPassage:'Digital library passage',searchWeb:'Also search open sources',searchRetried:'Search retried: {source}',webPassage:'Web passage · not verified',webUnavailable:'Some external sources were unavailable; local results are still shown.',
  runtimeCapabilities:'Local parser availability',runtimeNotice:'An available tool does not mean every document has been verified.',availableLocal:'Available',missingLocal:'Not installed',runtimeUnknown:'Diagnostics not run',
  smg:'Science Museum Group',nlk:'National Library of Korea',nlc:'National Library of China',nlkPortal:'Korean national bibliography',nokiaDesign:'Nokia Design Archive / Aalto University',siemensHistory:'Siemens history',samsungManuals:'Samsung manuals',sonyManuals:'Sony manuals',huaweiManuals:'Huawei manuals',mobileMuseum:'Mobile Phone Museum',manualDirectory:'Archives and manuals: manual browsing',manualNotice:'Links to official catalogues. No automatic downloads.',manualOnly:'Manual browsing',
  dnb:'German National Library',ndl:'National Diet Library of Japan',openlibrary:'Open Library',inspectArchive:'Inspect Internet Archive files',archiveRestricted:'Access restricted; no files added.',
  taskList:'Task list',rights:'Rights and licence review',rightsIneligible:'File does not meet approval requirements. Download is blocked.',
  pageTitle:'RetroPhone — Research Library',heading:'Research Library',subtitle:'RetroPhone Armenia · local laboratory',preview:'PREVIEW',language:'Interface language',
  libraryStatus:'Library status',documents:'Documents',chunks:'Text passages',pending:'Awaiting review',ready:'Ready to download',
  search:'Deep search',refresh:'Refresh',searchPlaceholder:'Nokia 3310 battery',searchLabel:'Search query',searchButton:'Search inside books',
  discovery:'International sources',rightsWarning:'Metadata does not establish permission to download a document.',discoveryPlaceholder:'Siemens service manual',discoveryLabel:'Book title or query',discoveryButton:'Find sources',archive:'Internet Archive',
  queue:'Book download queue',run:'Process approved files',approvalWarning:'Review access and rights for the specific file before approving.',
  evidence:'Specification comparison',modelLabel:'Model',evidenceButton:'Compare sources',
  empty:'No records',working:'Working…',done:'Done',error:'Operation failed. Verify the input and local configuration.',networkError:'Could not reach the local server.',authError:'Authentication required.',requestError:'Invalid request.',busyError:'Another operation is in progress.',notFound:'Operation not found.',hostError:'Invalid server address.',
  invalidLink:'Invalid link',unknownSource:'Unknown source',source:'source',keyRequired:'key required',metadata:'metadata',metadataOnly:'metadata only',kb:'KB',licenseUnknown:'Licence not confirmed',rightsUnknown:'Rights not confirmed',approve:'Approve file',note:'Basis for rights review',document:'Document',page:'Page',section:'Section',locator:'Location in document',unverified:'Unverified passage',sourcesUnavailable:'Unavailable sources: {sources}',filesFound:'Files found: {count}',enterQuery:'Enter a query',evidenceSummary:'Unreviewed candidates: {candidates} · disagreements: {differences} · publication forbidden',technicalDetails:'Technical details',queueProblem:'File processing error',unknownState:'Unknown state',unknownField:'Specification',
  pending_review:'Rights review',stateReady:'Ready to download',running:'Processing',retry:'Retry',indexed:'In library',needs_ocr:'OCR required',blocked:'Blocked',failed:'Failed',
  battery_capacity_mah:'Battery capacity',battery_voltage_v:'Battery voltage',weight_g:'Weight',display_diagonal_in:'Display diagonal',internal_storage:'Internal storage',
  loc:'Library of Congress',crossref:'Crossref',gallica:'Gallica / National Library of France',europeana:'Europeana',
  evidenceNotice:'Source evidence is preserved in its original language.'
 }
};
export const messages=Object.freeze(Object.fromEntries(Object.entries(catalog).map(([lang,strings])=>[lang,Object.freeze(strings)])));
export const localeOf=value=>languages.includes(value)?value:'ru';
export function translate(lang,key,values={}){
 const str=messages[localeOf(lang)][key]??messages.ru[key]??key;
 return str.replace(/\{([a-zA-Z]+)\}/g,(full,k)=>Object.hasOwn(values,k)?String(values[k]):full);
}
export function number(lang,value){
 return new Intl.NumberFormat({ru:'ru-RU',hy:'hy-AM',en:'en-US'}[localeOf(lang)]).format(value);
}
const errorKeys={INVALID_HOST:'hostError',AUTH_REQUIRED:'authError',INVALID_REQUEST:'requestError',BUSY:'busyError',NOT_FOUND:'notFound',OPERATION_FAILED:'error',NETWORK:'networkError',EMPTY_QUERY:'enterQuery'};
export const translateError=(lang,code)=>translate(lang,errorKeys[code]??'error');
