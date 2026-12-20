"""Build the read-only title index from Project Gutenberg's machine-readable CSV."""
import csv
import gzip
import io
import pathlib
import re
import sys

source, dest = map(pathlib.Path, sys.argv[1:])
def field(value, size):
    return " ".join(re.sub(r"[\x00-\x1f\x7f]", " ", value or "").split())[:size]
with source.open(encoding="utf-8-sig", newline="") as f, dest.open("wb") as raw:
    rows = csv.DictReader(f)
    if not {"Text#", "Type", "Title", "Authors", "Language"} <= set(rows.fieldnames or []):
        raise ValueError("Not a Project Gutenberg catalog")
    seen = set()
    with gzip.GzipFile(filename="", fileobj=raw, mode="wb", mtime=0) as gz:
        for row in rows:
            book = row["Text#"] or ""
            title = field(row["Title"], 320)
            if row["Type"] != "Text" or not re.fullmatch("[1-9][0-9]{0,6}", book) or not title or book in seen:
                continue
            seen.add(book)
            gz.write(("\t".join((book, title, field(row["Authors"], 320), field(row["Language"], 50))) + "\n").encode())
    if len(seen) < 10000:
        raise ValueError("Catalog looks incomplete")
    print(f"{len(seen)} textual records")
