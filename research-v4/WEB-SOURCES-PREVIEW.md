# Open web sources in the local Preview

Current panel: see [adaptive search](ADAPTIVE-SEARCH-PREVIEW.md). The documentation below describes the original explicit Wikipedia-only route.

- RU: Включите «Также искать в Википедии» в форме поиска. Запрос передаётся Википедии только при включённом флажке; язык источника совпадает с языком интерфейса. Результат содержит фрагмент страницы и ссылку на версию. Поиск по книгам остаётся локальным. Веб-фрагменты не записываются в индекс и не считаются проверенными сведениями. Поиск по международным каталогам по-прежнему показывает метаданные отдельно.
- HY: Որոնման ձևում ընտրեք «Որոնել նաև Վիքիպեդիայում»։ Հարցումը Վիքիպեդիա է ուղարկվում միայն այդ ընտրության դեպքում։ Արդյունքը պարունակում է հատված և հղում էջի տարբերակին։ Գրքերի որոնումը մնում է տեղային, իսկ համացանցից ստացված հատվածները չեն պահվում ինդեքսում և չեն համարվում ստուգված փաստեր։
- EN: Select “Also search Wikipedia” to send the query to the corresponding RU/HY/EN Wikipedia. Web results include a plain-text passage and a revision link. Book search stays local; web passages are not indexed, fact-checked or published. Library catalog records remain separate as metadata.

This route runs in the authenticated loopback operator panel, not the live MCP service. It uses at most two bounded requests per explicit lookup. Do not send private search terms to external sources.
