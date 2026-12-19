# RetroPhone Research Engine 4.0 — Research Library

[Beta 1 — RU / HY / EN](BETA-1.md)

## Русский

Основной список задач по согласованной структуре панели Preview. Отметка выполнения означает проверенную работу на реальных данных, а не только наличие кода.

- [ ] **Глубокий поиск** — чтение PDF, DJVU, EPUB, FB2; OCR сканов; полнотекстовый индекс, запросы RU/HY/EN, привязка фрагмента к источнику и странице/разделу. Проверены локальный пакетный импорт PDF/EPUB/FB2/TXT и реальный технический PDF (69 фрагментов); предстоит проверка коллекции книг о телефонах и нативного DJVU.
- [ ] **Международные источники** — расширять каталог библиотек, архивов производителей, музеев и технических руководств; приоритет Германии, Франции, Китая и Кореи. Девять адаптеров метаданных (семь без ключа), восемь ручных официальных ссылок; предстоит проверить реальные ответы и расширить автоматическое покрытие.
- [ ] **Очередь загрузки книг** — обнаружение, дедупликация, проверка прав, загрузка одобренных файлов, извлечение текста, индексация, повтор при временных ошибках. Локальная очередь создана; предстоит прогон с реальными разрешёнными файлами.
- [ ] **Проверка прав и лицензий** — отдельный раздел с источником, лицензией, основанием решения и контролем конкретного файла; запрет загрузки без допуска. Локальные защитные механизмы созданы; предстоит проверка на реальных материалах.
- [ ] **Сравнение характеристик** — сопоставление независимых источников с цитатами и единицами измерения; порог совпадения не ниже 70%, минимум три сопоставимых поля, ручная проверка; противоречия исключают автоматическую публикацию. Модуль создан; предстоит проверить на реальных моделях.

**Четыре показателя:** документы, текстовые фрагменты, ожидают проверки, готовы к загрузке. Значения берутся из фактического локального хранилища; при отсутствии ответа отображается «—».

Общие зависимости: постоянная изолированная база знаний Supabase, подключение к действующему MCP в Preview, испытание интерфейса на телефоне и реальной коллекции. В Production ничего не развёртывать, Эталон №4 не менять, платные сервисы не подключать. Подготовлены проверяемый пакетный перенос индексированных записей в Preview и адаптер MCP только для чтения; миграция и живое подключение MCP пока не подтверждены.

## Հայերեն

Preview վահանակի համաձայնեցված կառուցվածքի հիմնական առաջադրանքները։ Ավարտված համարվում է իրական տվյալներով ստուգված աշխատանքը, ոչ միայն կոդի առկայությունը։

- [ ] **Խորքային որոնում** — PDF, DJVU, EPUB, FB2 ընթերցում, սկանների OCR, ամբողջական տեքստի ինդեքսավորում, RU/HY/EN հարցումներ, հատվածի կապը աղբյուրին և էջին կամ բաժնին։ Ստուգված են PDF/EPUB/FB2/TXT տեղային խմբային ներմուծումը և իրական տեխնիկական PDF-ը (69 հատված), անհրաժեշտ է հեռախոսների մասին գրքերի հավաքածուի և DJVU-ի բնիկ գործիքի ստուգում։
- [ ] **Միջազգային աղբյուրներ** — գրադարանների, արտադրողների արխիվների, թանգարանների և տեխնիկական ձեռնարկների ցանկի ընդլայնում՝ Գերմանիայի, Ֆրանսիայի, Չինաստանի և Կորեայի առաջնահերթությամբ։ Մետատվյալների որոնման ադապտերները ստեղծված են, անհրաժեշտ է իրական պատասխանների ստուգում և ծածկույթի ընդլայնում։
- [ ] **Գրքերի ներբեռնման հերթ** — հայտնաբերում, կրկնօրինակների բացառում, իրավունքների ստուգում, հաստատված ֆայլերի ներբեռնում, տեքստի արտահանում, ինդեքսավորում, ժամանակավոր սխալների կրկնափորձ։ Տեղային հերթը ստեղծված է, անհրաժեշտ է փորձարկել թույլատրված իրական ֆայլերով։
- [ ] **Իրավունքների և լիցենզիաների ստուգում** — առանձին բաժին՝ աղբյուրով, լիցենզիայով, որոշման հիմնավորմամբ և կոնկրետ ֆայլի վերահսկմամբ։ Չհաստատված ներբեռնումն արգելված է։ Տեղային պաշտպանությունը ստեղծված է, անհրաժեշտ է ստուգել իրական նյութերով։
- [ ] **Բնութագրերի համեմատություն** — անկախ աղբյուրների համադրում՝ մեջբերումներով և չափման միավորներով, առնվազն 70% համընկնում, նվազագույնը երեք համադրելի դաշտ և ձեռքով ստուգում։ Հակասությունների դեպքում ավտոմատ հրապարակում չի թույլատրվում։ Մոդուլը ստեղծված է, անհրաժեշտ է փորձարկել իրական մոդելներով։

**Չորս ցուցանիշ**՝ փաստաթղթեր, տեքստային հատվածներ, սպասում են ստուգման, պատրաստ են ներբեռնման։ Արժեքները ստացվում են իրական տեղային պահոցից, իսկ պատասխանի բացակայության դեպքում ցուցադրվում է «—»։

Ընդհանուր կախվածություններ՝ Supabase-ի մշտական մեկուսացված գիտելիքների բազա, գործող MCP-ին միացում Preview-ում, հեռախոսով և իրական հավաքածուով փորձարկում։ Production-ը և Էտալոն №4-ը չփոխել, վճարովի ծառայություններ չմիացնել։ Պատրաստվել են Preview-ում ինդեքսավորված գրառումների ստուգվող խմբային փոխանցումը և միայն ընթերցման MCP ադապտերը։ Միգրացիան և MCP-ի իրական միացումը դեռ հաստատված չեն։

## English

Main task list matching the agreed Preview panel. Completion means verified operation with real data, not just implemented code.

- [ ] **Deep search** — PDF, DJVU, EPUB and FB2 reading; scan OCR; full-text indexing, RU/HY/EN queries and source/page or section references. Local PDF/EPUB/FB2/TXT batch import and a real technical PDF (69 passages) were tested; phone-book corpus and native DJVU validation remain.
- [ ] **International sources** — expand libraries, manufacturer archives, museums and technical manuals, prioritizing Germany, France, China and Korea. Nine metadata adapters (seven without a key), eight manual official references; live responses and expanded automated coverage remain to be verified.
- [ ] **Book download queue** — discovery, deduplication, rights review, approved downloads, text extraction, indexing and retries for transient failures. Local queue exists; real permitted file imports remain to be verified.
- [ ] **Rights and licence review** — separate section with source, licence, decision rationale and file-specific verification; downloads without approval forbidden. Local safeguards exist; real material review remains.
- [ ] **Specification comparison** — compare independent sources with quotations and units; at least 70% agreement, three comparable fields and manual review; conflicts prohibit automatic publication. Module exists; real-model validation remains.

**Four metrics:** documents, text passages, awaiting review, ready to download. Values come from the actual local store; unavailable responses show “—”.

Shared dependencies: isolated persistent Supabase knowledge base, integration with the existing MCP in Preview, mobile and real-corpus tests. Do not modify Production or Reference №4; do not introduce paid services. Verified batch transfer to Preview and a read-only MCP adapter are prepared; migration and live MCP integration are not yet confirmed.
