"""Compact Wiktionary headword / English-sense index (CC BY-SA 3.0)."""
import gzip, html, re, sys, unicodedata
from pathlib import Path

src, dest, lang = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
allowed = re.compile(r"^[\u0531-\u0587]+(?:[ -][\u0531-\u0587]+){0,2}$" if lang == "hy"
                     else r"^[а-яё]+(?:[ -][а-яё]+){0,2}$")
entries = {}
for row in src.read_text(encoding="utf8").splitlines():
    if "\t" not in row:
        continue
    raw, body = row.split("\t", 1)
    title = unicodedata.normalize("NFC", raw.split("|", 1)[0]).replace("\u0301", "").lower().strip()
    if not allowed.fullmatch(title) or not 2 <= len(title) <= 40:
        continue
    senses = entries.setdefault(title, [])
    for fragment in re.findall(r"<li>(.*?)</li>", body, re.I):
        gloss = " ".join(html.unescape(re.sub(r"<[^>]+>", " ", fragment)).split())
        if not (2 <= len(gloss) <= 78 and re.search(r"[a-zA-Z]", gloss)):
            continue
        if "form of " in gloss.lower() or "alternative spelling" in gloss.lower():
            continue
        if gloss not in senses and len(senses) < 3:
            senses.append(gloss)

usable = {k: v for k, v in entries.items() if v}
with dest.open("wb") as f, gzip.GzipFile(filename="", mode="wb", fileobj=f, mtime=0) as out:
    for key, senses in sorted(usable.items()):
        out.write(("\t".join((key, *senses))+"\n").encode())
print(lang, len(usable))
