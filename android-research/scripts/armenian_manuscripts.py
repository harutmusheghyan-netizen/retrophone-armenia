"""Convert the openly licensed Open Data Armenia manuscript CSV into display fields."""
import csv
import pathlib
import re
import sys
import unicodedata
from urllib.parse import urlsplit

src, out = map(pathlib.Path, sys.argv[1:])
def field(s, cap=260):
    return " ".join(unicodedata.normalize("NFC", s or "").split())[:cap]

with src.open(encoding="utf-8-sig", newline="") as f:
    r = csv.DictReader(f, delimiter=";")
    assert {"ID","Cat. Number","Title","Location","Date","Permalink","Digital Library"} <= set(r.fieldnames or [])
    rows = {}
    for row in r:
        mark = field(row["ID"],80) or field(row["Cat. Number"],80)
        title = field(row["Title"])
        loc, date = field(row["Location"],140), field(row["Date"],50)
        lib = field(row["Digital Library"],120)
        url = field(row["Permalink"],700)
        try:
            u = urlsplit(url)
            if u.scheme != "https" or not u.hostname or u.username or u.password or u.port or " " in url:
                url = ""
        except ValueError:
            url = ""
        if (not mark and not title) or not loc:
            continue
        fields = (mark,title,loc,date,lib,url)
        rows.setdefault(fields, None)
    assert 1200 <= len(rows) <= 1800, len(rows)
    out.write_text("".join("\t".join(fields)+"\n" for fields in rows),encoding="utf-8")
    print(f"{len(rows)} manuscript catalog entries")
