"""Offline EPUB/FB2 extraction. Never extract ZIP members to disk."""
import json
import posixpath
import re
import sys
import zipfile
from pathlib import Path
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree as ET

MAX_XML = 8_000_000
MAX_EXPANDED = 64_000_000
MAX_TEXT = 2_000_000
MAX_SECTIONS = 2000

# A bare HTML5 doctype in an EPUB spine is syntax, not a DTD definition.
# Remove only this literal form from the prolog; never feed a DTD to XML.
BARE_HTML_DOCTYPE = re.compile(r"\A([ \t\r\n]*(?:<\?xml[ \t]+[^<>]*\?>[ \t\r\n]*)?)<!DOCTYPE[ \t\r\n]+html[ \t\r\n]*>")

def xml(raw, *, epub_xhtml=False):
    if len(raw) > MAX_XML:
        raise ValueError("XML too large")
    text = raw.decode("utf-16" if raw.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig")
    if epub_xhtml:
        text = BARE_HTML_DOCTYPE.sub(r"\1", text, count=1)
    if re.search(r"<!\s*(DOCTYPE|ENTITY)", text, re.I) or "\x00" in text:
        raise ValueError("DTD/entity declarations not supported")
    return ET.fromstring(text)

def tag(e):
    return e.tag.rsplit("}", 1)[-1]

def content(e):
    if tag(e) in {"script", "style", "binary", "head"}:
        return ""
    parts = [e.text or ""]
    for child in e:
        parts.extend((content(child), child.tail or ""))
    if tag(e) in {"p", "div", "h1", "h2", "h3", "title", "section", "li", "br", "tr", "subtitle", "v"}:
        parts.append("\n")
    return "".join(parts)

def clean(s):
    return "\n".join(" ".join(line.split()) for line in s.splitlines() if line.strip())

def epub(path):
    with zipfile.ZipFile(path) as z:
        entries = z.infolist()
        names = {i.filename for i in entries}
        if len(entries) > 4000 or len(names) != len(entries) or sum(i.file_size for i in entries) > MAX_EXPANDED:
            raise ValueError("EPUB archive limits exceeded")
        if any(i.flag_bits & 1 for i in entries) or "META-INF/encryption.xml" in names or "META-INF/rights.xml" in names:
            raise ValueError("Encrypted/DRM EPUB not supported")
        def read(name):
            info = z.getinfo(name)
            if info.file_size > MAX_XML:
                raise ValueError("EPUB member too large")
            return z.read(info)
        if read("mimetype") != b"application/epub+zip":
            raise ValueError("Not an EPUB")
        root = xml(read("META-INF/container.xml"))
        opf = next(e.attrib["full-path"] for e in root.iter() if tag(e) == "rootfile")
        book = xml(read(opf))
        manifest = {e.attrib["id"]: e.attrib["href"] for e in book.iter()
                    if tag(e) == "item" and e.get("media-type") == "application/xhtml+xml"}
        spine = [e.get("idref") for e in book.iter() if tag(e) == "itemref"]
        if not spine or len(spine) > MAX_SECTIONS:
            raise ValueError("Missing or oversized EPUB spine")
        for index, ident in enumerate(spine, 1):
            if ident not in manifest:
                raise ValueError("Unsupported EPUB spine media type")
            u = urlsplit(manifest[ident])
            if u.scheme or u.netloc or u.query or u.fragment:
                raise ValueError("External or invalid EPUB reference")
            member = posixpath.normpath(posixpath.join(posixpath.dirname(opf), unquote(u.path)))
            if member.startswith(("/", "../")) or member == ".." or "\\" in member:
                raise ValueError("Unsafe EPUB reference")
            doc = xml(read(member), epub_xhtml=True)
            body = next((e for e in doc.iter() if tag(e) == "body"), None)
            if body is None:
                raise ValueError("Missing XHTML body")
            yield {"locator": {"type": "section", "number": index, "label": member}, "text": clean(content(body))}

def fb2(path):
    root = xml(Path(path).read_bytes())
    if tag(root) != "FictionBook":
        raise ValueError("Not an FB2 document")
    # Each top-level section includes its nested sections once, preserving reading order.
    count = 0
    for body in root:
        if tag(body) != "body":
            continue
        children = [e for e in body if tag(e) == "section"] or [body]
        for section in children:
            count += 1
            title = next((clean(content(e)) for e in section if tag(e) == "title"), "")
            yield {"locator": {"type": "section", "number": count, "label": title[:200]}, "text": clean(content(section))}

def main():
    fmt, path = sys.argv[1:]
    sections = []
    size = 0
    for section in (epub(path) if fmt == "epub" else fb2(path)):
        size += len(section["text"])
        if size > MAX_TEXT or len(sections) >= MAX_SECTIONS:
            raise ValueError("Extracted text limit exceeded")
        sections.append(section)
    print(json.dumps(sections, ensure_ascii=False))

if __name__ == "__main__":
    try:
        main()
    except (Exception, RecursionError) as e:
        print("Document rejected: " + str(e)[:300], file=sys.stderr)
        sys.exit(1)
