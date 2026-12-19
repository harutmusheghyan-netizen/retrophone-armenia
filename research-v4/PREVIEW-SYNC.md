# Preview knowledge base and MCP / База знаний Preview и MCP / Preview գիտելիքների բազա և MCP

## Русский

На 20.12.2026 доступен только один активный проект Supabase — действующий Retro Telefon Armenia (Production); два других неактивны. Поэтому новую базу, ветку, миграцию, расписание и облачное развёртывание не создавали. Эталон №4 и действующий MCP не изменены. Для облачного тестирования нужен отдельно разрешённый, уже доступный изолированный Preview без дополнительных расходов; Production использовать запрещено.

Подготовлены:
- `library-export.mjs` — проверка структуры и канонический SHA-256 индексированной записи, включая текст, источник, страницы/разделы, OCR-метаданные. Время индексации не входит в отпечаток; числовые поля PostgreSQL нормализуются.
- `preview-sync.mjs` — явный перенос до 10 записей. Манифест изначально не одобрен. Оператор отдельно проверяет право на удалённое хранение и индексирование, фиксирует основание решения. Предварительная проверка не обращается к сети. Несовпадение хотя бы одного отпечатка блокирует весь пакет до подключения. После записи выполняется повторное чтение и сравнение отпечатка. Повторный импорт идемпотентен; отличающиеся данные и метаданные не перезаписываются автоматически. При ошибке дальнейший импорт прекращается; ранее подтверждённые транзакции остаются сохранёнными. При ошибке проверки после коммита запись могла сохраниться, но не считается подтверждённой.
- `preview-mcp.mjs` — подключение трёх инструментов только для чтения к существующему аутентифицированному SDK v1-хосту: точный поиск, концептуальный поиск, сравнение характеристик. Требуются проверенная роль агента и явный callback авторизации на каждом вызове; защитная проверка Preview выполняется перед чтением. Публичные API и инструменты записи не создаются.

Испытания: реальный локальный SQLite, канонизация, идемпотентность, отказ при расхождении метаданных и проверка прав MCP через имитацию PostgreSQL и SDK. Не проверено на реальном PostgreSQL/Supabase или действующем MCP. SQL проекта остаётся черновиком, миграцию не применяли.

## Հայերեն

20.12.2026 թ. հասանելի է միայն մեկ ակտիվ Supabase նախագիծ՝ գործող Retro Telefon Armenia (Production), իսկ երկու այլ նախագծերը ոչ ակտիվ են։ Ուստի նոր բազա, ճյուղ, միգրացիա, ժամանակացույց և ամպային տեղակայում չեն ստեղծվել։ Էտալոն №4-ը և գործող MCP-ն չեն փոխվել։ Ամպային փորձարկման համար անհրաժեշտ է առանձին հաստատված, արդեն հասանելի մեկուսացված Preview՝ առանց լրացուցիչ ծախսերի։ Production-ի օգտագործումն արգելված է։

Պատրաստված է՝
- `library-export.mjs` — ինդեքսավորված գրառման կառուցվածքի ստուգում և կանոնական SHA-256՝ տեքստի, աղբյուրի, էջերի/բաժինների և OCR մետատվյալների հաշվառմամբ։ Ինդեքսավորման ժամանակը չի ներառվում, PostgreSQL-ի թվային դաշտերը նորմալացվում են։
- `preview-sync.mjs` — մինչև 10 գրառման հստակ փոխանցում։ Մանիֆեստը սկզբում հաստատված չէ։ Օպերատորը առանձին ստուգում է հեռակա պահման ու ինդեքսավորման իրավունքը և գրանցում հիմնավորումը։ Նախնական ստուգումը ցանցին չի դիմում։ Որևէ ստուգիչ գումարի անհամապատասխանություն արգելափակում է ամբողջ փաթեթը մինչև միացումը։ Գրառումից հետո կատարվում է կրկնակի ընթերցում և համեմատում։ Կրկնակի ներմուծումը կրկնօրինակ չի ստեղծում, տարբեր տվյալներն ու մետատվյալները ավտոմատ չեն վերագրվում։ Սխալի դեպքում հետագա ներմուծումը դադարեցվում է, նախկինում հաստատված գործարքները մնում են պահպանված։ Եթե գրանցումից հետո ստուգումը ձախողվի, գրառումը կարող է պահպանված լինել, բայց չի համարվում հաստատված։
- `preview-mcp.mjs` — գործող նույնականացված SDK v1 հոսթին երեք միայն ընթերցման գործիքի միացում՝ ճշգրիտ որոնում, հասկացություններով որոնում, բնութագրերի համեմատություն։ Յուրաքանչյուր կանչի համար անհրաժեշտ է գործակալի ստուգված դեր և հստակ թույլտվության callback, ընթերցումից առաջ ստուգվում է Preview-ն։ Հանրային API և գրառման գործիքներ չեն ստեղծվում։

Փորձարկվել է իրական տեղային SQLite-ով և PostgreSQL/SDK իմիտացիայով։ Իրական PostgreSQL/Supabase-ը և գործող MCP-ն դեռ չեն փորձարկվել։ SQL-ը մնում է նախագիծ, միգրացիա չի կիրառվել։

## English

On 20 December 2026 only the existing Retro Telefon Armenia Production Supabase project was active; two other projects were inactive. No new project, branch, migration, schedule or deployment was created. The existing MCP and Reference №4 are unchanged. Cloud verification requires a separately authorized, already available isolated Preview within the no-additional-cost constraint; Production is forbidden.

- `library-export.mjs`: validates records and computes canonical SHA-256 over text, source, page/section and OCR provenance. Excludes indexed_at and normalizes PostgreSQL numeric values.
- `preview-sync.mjs`: explicit transfer of up to ten records. A generated manifest is unapproved. An operator separately reviews remote storage/indexing rights and records the rationale. Offline preflight makes no network calls. Any mismatch blocks the whole batch before connecting. After writing, the worker reads back and compares the record fingerprint. Repeat imports are idempotent; conflicting fields or provenance are never automatically overwritten. An error stops further imports; earlier committed transactions remain. A post-commit verification failure may leave a record persisted but unverified.
- `preview-mcp.mjs`: registers three read-only tools with the existing authenticated SDK v1 host (exact search, concept search, evidence comparison). A host-provided authorization callback must verify the principal per call, and the Preview guard is checked before reads. No public API or write tools.

Verification uses real local SQLite plus simulated PostgreSQL/SDK, not actual PostgreSQL/Supabase or live MCP transport. The SQL remains a draft and has not been applied.

## Offline operator commands

Use the actual approved Preview project reference and IDs returned by local import. Keep the plan private. The CLI is intentionally offline-only.

```sh
umask 077
node research-v4/preview-sync-cli.mjs prepare "$HOME/research-library/library.sqlite" PREVIEW_REF DOCUMENT_ID > "$HOME/research-library/preview-plan.json"
# Review remote storage/indexing rights individually, then set approved=true and actual rightsNote in private plan.
node research-v4/preview-sync-cli.mjs check "$HOME/research-library/library.sqlite" "$HOME/research-library/preview-plan.json"
```

## Host integration (only after isolated Preview is validated)

The existing authenticated host must supply its own restricted TLS-verified pools, actual project reference, SDK v1 server and authorization. Do not use a service-role key, public endpoint, administrative database role, or production connection. See https://supabase.com/docs/guides/database/connecting-to-postgres and https://supabase.com/docs/guides/database/psql for connection and certificate verification. Use pinned host dependencies. No credentials in Git or any plan.

```js
import {syncPreviewLibrary} from './research-v4/preview-sync.mjs';
import {registerPreviewResearchLibrary} from './research-v4/preview-mcp.mjs';

// Explicit local/operator invocation only after verified isolated project and rights:
// local is an open read-only SQLite library; manifest is the privately reviewed plan.
// writerPool must be the separately approved restricted writer pool.
const result = await syncPreviewLibrary({local, manifest, pool: writerPool, apply: true});
// Inspect complete and every result. For post-commit verification failures,
// investigate in Preview before attempting any change or retry.

// Existing MCP server factory: restricted readerPool, actual projectRef and
// hostAuthorize implementation using verified authenticated agent identity.
await registerPreviewResearchLibrary(server, {
  pool: readerPool, projectRef, z, authorize: hostAuthorize,
  getReviewedSources
});
```

Keep the existing SQL guard empty until the DBA explicitly provisions and verifies an isolated Preview. Do not recreate the existing MCP host from truncated source. No Production access, automatic migration or paid service is authorized by this document.
