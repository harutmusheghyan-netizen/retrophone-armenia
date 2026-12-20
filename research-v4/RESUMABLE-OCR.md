# Resumable book OCR (local Preview)

**RU.** Для проверенной книги PDF или DjVu запустите команду ниже в уже подготовленной закрытой папке Beta. После остановки повторите команду для того же файла, источника и языка. Размер порции можно изменить. Поисковик пропускает уже сохранённые страницы, не перезаписывает имеющийся текст и добавляет в библиотеку одну итоговую запись. Страницы, где текст не распознался, перечисляются отдельно. При отсутствии программы или языковой модели предыдущий результат сохраняется.

**HY.** Հաստատված PDF կամ DjVu գրքի համար գործարկեք ստորև նշված հրամանը Beta-ի փակ տեղային պանակում։ Ընդհատումից հետո նույն ֆայլի, աղբյուրի և լեզվի համար նորից գործարկեք հրամանը։ Արդեն պահպանված էջերը չեն մշակվում կրկին։ Չճանաչված էջերը նշվում են առանձին։

**EN.** For an approved local PDF or DjVu, run this command against a private Beta directory. After interruption, run it again with the same bytes, source and languages. A different batch size is fine. Committed pages are not repeated. The index is written once, with native text and physical page positions preserved. Unreadable pages are listed explicitly; missing tools or language packs leave previously committed work intact.

```bash
node research-v4/ocr-resume-cli.mjs PRIVATE_BETA_DIR BOOK.pdf HTTPS_SOURCE pdf \
  --approved --ocr eng --batch-pages 5
```

Use `djvu` for a DjVu input and a locally installed language (e.g. `rus` or `hye`). Use `--max-batches 2` to pause deliberately after up to two batches. The default is to continue through all batches. A crash during a batch can require recomputing that batch; previously committed pages survive. Progress is stored in `ocr-progress.sqlite`, paired with `library.sqlite` in the same private Beta data directory. Keep both files when backing up the library, and use them with the same Beta directory. The indexed book does not appear until processing reaches its final state. `done_with_gaps` means some images did not yield usable text, even though the rest of the book is searchable.

Existing guardrails still apply: 25 MB inputs, at most 2,000 pages, at most 10 OCR pages per batch, and a bounded index. This mode does not remove previous partial imports created by other tools. It does not assert transcription accuracy, publish material, use paid APIs, or change the live site/MCP.
