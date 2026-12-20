# RetroPhone Research Engine 4.0 Beta 1

## Русский

Первая локальная Beta 1 для доверенного компьютера с Linux (или Linux-средой на Windows). Проверена в Linux; Windows/WSL и Android ещё не испытывались. Это не облачная публикация и не готовая коллекция книг о телефонах. Один запускатель `beta.mjs` проверяет зависимости (doctor), создаёт закрытые локальные базы, папку для книг и уникальный токен (init), запускает защищённую панель (start). Повторная инициализация сохраняет существующие данные и токен. Сервер слушает только 127.0.0.1; доступ с другого устройства не предусмотрен. Не открывайте порт или HTTP-прокси в сеть. Доступ к панели — имя operator и пароль из закрытого файла operator.token на этом компьютере. Не отправляйте пароль в чат и не сохраняйте его в Git.

Требования: Node.js 22.13+ со встроенным SQLite, Python 3 для EPUB/FB2, Poppler (pdftotext, pdftoppm) для PDF, DjVuLibre (djvused, ddjvu) для DjVu, Tesseract с пакетами eng/rus/hye для OCR PDF и DjVu. Программы устанавливаются отдельно при необходимости, без автоматической установки или регистрации платных сервисов. Диагностика показывает наличие инструментов, а не гарантирует чтение всех книг. OCR выполняется только по запросу и только на страницах без текста. Для обычного Windows 10 необходимо отдельно проверить возможность запуска Linux-среды; сама Beta 1 не устанавливает WSL.

Фактическая диагностика среды разработки: SQLite, TXT, PDF, EPUB, FB2 доступны; DJVU недоступен; OCR доступен только для английского. HTTP-проверка: запуск панели на loopback, запрет неавторизованного запроса, сохранение записи после повторного открытия, поиск на армянском термине с исходным английским фрагментом. Реальная коллекция руководств и действующий MCP не проверены. Supabase остаётся выключен до получения изолированного Preview без дополнительных расходов.

## Հայերեն

Առաջին տեղային Beta 1-ը նախատեսված է Linux-ով վստահելի համակարգչի համար (կամ Windows-ի Linux միջավայրում)։ Ստուգվել է Linux-ում, Windows/WSL-ը և Android-ը դեռ չեն փորձարկվել։ Սա ամպային հրապարակում կամ հեռախոսների մասին պատրաստի գրքերի հավաքածու չէ։ `beta.mjs` գործարկիչը ստուգում է կախվածությունները (doctor), ստեղծում փակ տեղային բազաներ, գրքերի պանակ և եզակի բանալի (init), գործարկում պաշտպանված վահանակը (start)։ Կրկնակի սկզբնավորումը պահպանում է տվյալներն ու բանալին։ Սերվերը լսում է միայն 127.0.0.1 հասցեն։ Այլ սարքից հասանելիություն նախատեսված չէ։ Պորտը կամ HTTP պրոքսին ցանցին մի՛ բացեք։ Վահանակի օգտանունը operator է, գաղտնաբառը՝ նույն համակարգչում փակ operator.token ֆայլում։ Գաղտնաբառը մի՛ ուղարկեք զրույցում և մի՛ պահեք Git-ում։

Պահանջներ՝ Node.js 22.13+՝ ներկառուցված SQLite-ով, Python 3՝ EPUB/FB2-ի համար, Poppler (pdftotext, pdftoppm)՝ PDF-ի, DjVuLibre (djvused, ddjvu)՝ DjVu-ի, Tesseract՝ eng/rus/hye լեզուներով PDF և DjVu OCR-ի համար։ Գործիքները տեղադրվում են առանձին՝ ըստ անհրաժեշտության, առանց ավտոմատ տեղադրման կամ վճարովի ծառայությունների գրանցման։ Ախտորոշումը ցույց է տալիս գործիքի առկայությունը, ոչ բոլոր գրքերի ընթերցման երաշխիք։ OCR-ը կատարվում է միայն ըստ հարցման և միայն առանց տեքստի էջերի համար։ Windows 10-ում Linux միջավայրի գործարկման հնարավորությունը պետք է առանձին ստուգվի. Beta 1-ը WSL չի տեղադրում։

Մշակման միջավայրի փաստացի ախտորոշում՝ SQLite, TXT, PDF, EPUB, FB2 հասանելի են, DJVU-ն հասանելի չէ, OCR-ը հասանելի է միայն անգլերենով։ HTTP փորձարկմամբ հաստատվել են տեղային գործարկումը, չնույնականացված հարցման մերժումը, գրառման պահպանումը կրկին բացումից հետո և հայերեն հարցմամբ անգլերեն բնագրի որոնումը։ Իրական ձեռնարկների հավաքածուն և գործող MCP-ն դեռ չեն ստուգվել։ Supabase-ը չի միացվում մինչև առանց լրացուցիչ ծախսերի մեկուսացված Preview-ի հասանելիությունը։

## English

First local Beta 1 for a trusted Linux computer (or a Linux environment on Windows). Tested on Linux; Windows/WSL and Android are unverified. It is not a cloud publication or a ready phone-book corpus. The `beta.mjs` launcher checks dependencies (doctor), initializes private databases, an inbox and a unique operator token (init), and runs the protected panel (start). Reinitialization preserves data and token. The server listens only on 127.0.0.1; other-device access is not supported. Do not expose the port or an HTTP proxy. Sign in as operator with the password from the private operator.token file on the same computer. Never send the password in chat or commit it.

Requirements: Node.js 22.13+ with built-in SQLite, Python 3 for EPUB/FB2, Poppler (pdftotext, pdftoppm) for PDF, DjVuLibre (djvused, ddjvu) for DjVu, Tesseract eng/rus/hye language packs for PDF and DjVu OCR. Install optional tools separately if needed; the launcher never installs software or registers paid services. Diagnostics indicate tool availability, not validation of every document. OCR is opt-in and runs only on pages with no text. For Windows 10 separately verify the availability of a Linux environment; Beta 1 does not install WSL.

Observed development runtime: SQLite, TXT, PDF, EPUB, FB2 available; DJVU absent; English OCR only. HTTP test verified loopback binding, rejecting unauthenticated requests, record persistence and Armenian-query retrieval of an English source passage. Real phone manuals and live MCP remain unverified. Supabase remains disconnected until an isolated Preview is available without extra cost.

## Local commands

Run from a checked-out experimental branch in a terminal in the trusted Linux environment.

```sh
node research-v4/beta.mjs doctor
node research-v4/beta.mjs init "$HOME/retrophone-research-beta1"
node research-v4/beta.mjs start "$HOME/retrophone-research-beta1"
```

Open http://127.0.0.1:8765 on the same computer; username operator. Read the token privately from the displayed tokenFile location (default `$HOME/retrophone-research-beta1/operator.token`). Stop with Ctrl+C.

Use the inbox for authorized source files and a private review manifest. See [batch import](BATCH-IMPORT.md) for the preflight and explicit import procedure. Use the launcher's `library.sqlite` as the target. See [Preview sync](PREVIEW-SYNC.md) for offline preflight and later authorized cloud integration.

All five library task sections and four counters remain in the UI. Local capability diagnostics are displayed in the deep search section when launched through Beta 1. No automatic data acquisition, external schedule, Production changes or deployment is performed.


- RU: Нумерация DjVu учитывает страницы без текста. Если старый индекс уже содержит DjVu, создайте новую закрытую базу SQLite и импортируйте эти книги заново. OCR для DjVu пока не реализован.
- HY: DjVu-ի էջահամարները հաշվի են առնում նաև առանց տեքստի էջերը։ Եթե հին ինդեքսում արդեն կան DjVu գրքեր, ստեղծեք նոր փակ SQLite բազա և կրկին ներմուծեք դրանք։ DjVu-ի OCR-ը դեռ չի իրականացվել։
- EN: DjVu page positions now preserve blank scan pages. If you indexed DjVu in an earlier Beta, create a fresh private SQLite library and reimport those sources to avoid keeping the old page references. Image-only DjVu still requires a separate OCR workflow.

Постраничное распознавание целых PDF и DjVu с возобновлением: [инструкция на RU/HY/EN](RESUMABLE-OCR.md).
