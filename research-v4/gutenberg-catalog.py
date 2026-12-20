"""Match a work in an operator-supplied Project Gutenberg CSV catalogue."""
import csv
import json
import os
import re
import stat
import sys
import unicodedata
from xml.etree import ElementTree

def terms(text):
    return set(re.findall(r"[^\W_]+", unicodedata.normalize("NFKC", text).casefold()))

if sys.argv[1] == "rights":
    raw = sys.stdin.buffer.read(262145)
    if len(raw) > 262144 or re.search(rb"<!\s*(?:doctype|entity)\b", raw, re.I):
        raise ValueError("Unexpected RDF declarations")
    ns = {"d":"http://purl.org/dc/terms/", "pg":"http://www.gutenberg.org/2009/pgterms/"}
    root = ElementTree.fromstring(raw.decode("utf-8"))
    books = root.findall("pg:ebook", ns)
    identity = "{http://www.w3.org/1999/02/22-rdf-syntax-ns#}about"
    ok = (len(books) == 1 and books[0].get(identity) == "ebooks/" + sys.argv[2]
          and books[0].findtext("d:rights", namespaces=ns) == "Public domain in the USA.")
    print(json.dumps(bool(ok)))
elif sys.argv[1] == "catalog":
    q = terms(sys.argv[3])
    best = None
    fd = os.open(sys.argv[2], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "r", encoding="utf-8-sig", newline="") as source:
        s = os.fstat(source.fileno())
        if not stat.S_ISREG(s.st_mode) or not 1 <= s.st_size <= 32000000:
            raise ValueError("Unsupported catalogue")
        rows = csv.DictReader(source)
        if not {"Text#", "Type", "Title", "Language"} <= set(rows.fieldnames or []):
            raise ValueError("Unexpected catalogue columns")
        for i, row in enumerate(rows):
            if i >= 150000:
                raise ValueError("Too many records")
            id_, title = row["Text#"], row["Title"]
            if row["Type"] != "Text" or row["Language"] != "en" or not id_ or not re.fullmatch(r"[1-9][0-9]{0,6}", id_) or not title:
                continue
            words = terms(title)
            coverage = len(words & q)
            if not q or coverage*5 < len(q)*3:
                continue
            score = (coverage, -len(words-q), -int(id_))
            if best is None or score > best[0]:
                best = (score, {"id":id_, "title":title[:500]})
    print(json.dumps(best[1] if best else None))
else:
    raise ValueError("Unrecognized action")
