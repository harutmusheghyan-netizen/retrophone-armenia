# Research Library — local batch import / Пакетный импорт / Խմբային ներմուծում

## Русский

Пакетный импорт принимает до 20 локальных PDF, EPUB, FB2, DJVU или TXT, суммарно до 100 МБ за запуск (до 25 МБ на файл, TXT до 2 МБ). Никаких внешних загрузок, облачных запросов или публикаций. Входная папка должна быть закрытой (0700), манифест — обычным закрытым файлом (0600); каждый файл находится непосредственно в папке, без символических ссылок. В манифесте оператор указывает подлинный HTTPS-источник, формат, SHA-256 конкретного файла и основание проверенных прав. Флаг approved означает утверждение оператора, не автоматическую лицензионную экспертизу. Сохраняйте манифест приватно как подтверждение проверки.

Предварительная проверка сверяет размер, тип файла, SHA-256 и обязательные записи манифеста. Она не читает текст, не доказывает лицензию и не создаёт базу. Только явный --apply извлекает текст в отдельную локальную SQLite-библиотеку. Частичные результаты не публикуются, ошибочные файлы не останавливают обработку остальных. Код возврата 2 означает наличие неполных или отклонённых записей; 1 — общую ошибку. Повторный импорт неизменного файла с тем же профилем использует кэш.

Проверка 20.12.2026: исходные тестовые PDF/EPUB/FB2/TXT прошли полную цепочку до поиска через локальные MCP-обработчики после повторного открытия SQLite. Отдельно обработан реальный 26-страничный технический документ Latin Modern из установленного пакета fonts-lmodern: 1 документ, 69 фрагментов, 5 результатов запроса Unicode с сохранёнными страницами и источником. Это не книга о телефонах и не проверка живого MCP-сервера. Временная БД удалена; оригинал и фрагменты не добавлены в Git. Нативный DJVU не проверен: DjVuLibre отсутствует. OCR установлен только для английского языка; RU/HY OCR остаётся непроверенным.

## Հայերեն

Խմբային ներմուծումն ընդունում է մինչև 20 տեղային PDF, EPUB, FB2, DJVU կամ TXT ֆայլ՝ ընդհանուր մինչև 100 ՄԲ մեկ գործարկման ընթացքում (մեկ ֆայլը՝ մինչև 25 ՄԲ, TXT՝ մինչև 2 ՄԲ)։ Արտաքին ներբեռնում, ամպային հարցում և հրապարակում չի կատարվում։ Մուտքային պանակը պետք է լինի փակ (0700), մանիֆեստը՝ սովորական փակ ֆայլ (0600)։ Ֆայլերը գտնվում են անմիջապես պանակում, առանց խորհրդանշական հղումների։ Օպերատորը մանիֆեստում նշում է իրական HTTPS աղբյուրը, ձևաչափը, տվյալ ֆայլի SHA-256-ը և իրավունքների ստուգման հիմնավորումը։ approved-ը օպերատորի հաստատումն է, ոչ ավտոմատ լիցենզիայի փորձաքննություն։ Մանիֆեստը պահեք գաղտնի՝ որպես ստուգման հաստատում։

Նախնական ստուգումը համեմատում է չափը, ֆայլի տեսակը, SHA-256-ը և մանիֆեստի պարտադիր գրառումները։ Այն չի ընթերցում տեքստը, չի հաստատում լիցենզիան և չի ստեղծում տվյալների բազա։ Միայն հստակ --apply ընտրանքն է արտահանում տեքստը առանձին տեղային SQLite գրադարան։ Մասնակի արդյունքները չեն հրապարակվում, սխալ ֆայլերը չեն խոչընդոտում մյուսների մշակմանը։ Վերադարձի 2 կոդը նշանակում է թերի կամ մերժված գրառումներ, 1-ը՝ ընդհանուր սխալ։ Նույն ֆայլի և պրոֆիլի կրկնակի ներմուծումը կիրառում է քեշը։

20.12.2026 թ. ստուգվել է փորձնական PDF/EPUB/FB2/TXT ֆայլերի ամբողջ շղթան՝ SQLite-ի կրկին բացումից հետո տեղային MCP մշակիչներով որոնմամբ։ fonts-lmodern տեղադրված փաթեթի Latin Modern 26 էջանոց իրական տեխնիկական փաստաթուղթը տվել է 1 փաստաթուղթ, 69 հատված և Unicode հարցման 5 արդյունք՝ էջերի ու աղբյուրի պահպանմամբ։ Սա հեռախոսների մասին գիրք կամ գործող MCP սերվերի փորձարկում չէ։ Ժամանակավոր բազան ջնջված է, փաստաթուղթը և հատվածները Git-ում չեն ավելացվել։ DJVU-ի բնիկ գործիքը չի ստուգվել՝ DjVuLibre-ի բացակայության պատճառով։ OCR-ը հասանելի է միայն անգլերենով, RU/HY OCR-ը դեռ ստուգված չէ։

## English

Batch import accepts up to 20 local PDF, EPUB, FB2, DJVU or TXT files, at most 100 MB per run (25 MB per file, 2 MB for TXT). No external downloads, cloud calls or publication. Use a private input directory (0700), private regular manifest file (0600), direct child files only, no symlinks. The operator records the actual HTTPS source, format, file SHA-256 and document-specific rights review rationale. approved is the operator's assertion, not automatic licence analysis. Retain the manifest privately as the review record.

Preflight checks size, file type (regular file), SHA-256 and required manifest entries. It does not parse content, establish rights or create a database. Explicit --apply extracts and indexes text in a separate local SQLite library. Partial results are not published; a failed file allows other entries to proceed. Exit code 2 denotes incomplete/rejected entries; 1 denotes a fatal error. Repeat import of unchanged bytes with the same extraction profile uses the cache.

Verification on 20 December 2026: generated PDF/EPUB/FB2/TXT files passed the full locally persisted search flow with MCP handlers after reopening SQLite. A separate real 26-page Latin Modern technical document from the installed fonts-lmodern package produced one document, 69 passages and five Unicode query hits with page and source provenance. This was not a phone book or a live MCP server test. The temporary DB was removed; neither original nor extracted text was committed. Native DJVU remains untested because DjVuLibre is absent. OCR is installed only for English; RU/HY OCR is unverified.

## CLI — example / пример / օրինակ

```sh
mkdir -m 700 -p "$HOME/research-library/inbox"
# Copy an authorized manual into inbox first; create private manifest with actual review.
sha256sum "$HOME/research-library/inbox/manual.pdf"
chmod 600 "$HOME/research-library/manifest.json"

# Default: preflight only
node research-v4/batch-import-cli.mjs "$HOME/research-library/inbox" "$HOME/research-library/manifest.json"

# Explicitly index in a private local database after a successful review
node research-v4/batch-import-cli.mjs "$HOME/research-library/inbox" "$HOME/research-library/manifest.json" --apply "$HOME/research-library/library.sqlite"
node research-v4/library-cli.mjs semantic "$HOME/research-library/library.sqlite" "Nokia 3310 аккумулятор"
```

Manifest template (replace example values, actual SHA-256 and actual rights decision; do not approve blindly):

```json
{
  "version": 1,
  "documents": [
    {
      "file": "manual.pdf",
      "format": "pdf",
      "title": "Manual title",
      "source": "https://example.org/manual",
      "sha256": "REPLACE_WITH_ACTUAL_SHA256",
      "approved": false,
      "rightsNote": "REPLACE_WITH_ACTUAL_DOCUMENT_SPECIFIC_RIGHTS_REVIEW"
    }
  ]
}
```

Optional PDF or DjVu OCR: `"ocr": {"languages":"eng","maxPages":5,"fromPage":1}`. Optional TXT encoding: `"encoding":"utf-8"`. Use only installed OCR language packs. Never commit manifests, original books, extracted full text or SQLite files.
