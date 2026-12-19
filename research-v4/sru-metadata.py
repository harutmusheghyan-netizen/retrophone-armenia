"""Parse only bounded SRU metadata from the local worker; no XML entity resolution."""
import json, sys
from xml.etree import ElementTree as ET
raw=sys.stdin.buffer.read(2_000_001)
if len(raw)>2_000_000:
    raise ValueError("SRU metadata too large")
text=raw.decode("utf-8-sig")
if "<!DOCTYPE" in text.upper() or "<!ENTITY" in text.upper() or "\x00" in text:
    raise ValueError("External XML declarations rejected")
root=ET.fromstring(text)
ns={"sru":"http://www.loc.gov/zing/srw/","dc":"http://purl.org/dc/elements/1.1/"}
if any(e.tag.split("}")[-1]=="diagnostic" for e in root.iter()):
    raise ValueError("SRU returned a diagnostic")
results=[]
mode=sys.argv[1] if len(sys.argv)>1 else "gallica"
if mode=="dnb":
    marc={"m":"http://www.loc.gov/MARC21/slim"}
    for record in root.findall(".//m:record",marc):
        control=record.findtext("m:controlfield[@tag='001']",default="",namespaces=marc)
        import re
        if not re.fullmatch(r"[0-9]{8,12}[0-9X]",control):
            continue
        title=" ".join(e.text.strip() for e in record.findall("m:datafield[@tag='245']/m:subfield",marc) if e.get("code") in ("a","b") and e.text)
        results.append({"title":title,"url":"https://d-nb.info/"+control,"rights":[]})
    print(json.dumps(results[:20],ensure_ascii=False))
    sys.exit(0)
if mode=="ndl":
    for item in root.findall("./channel/item"):
        title=item.findtext("title",default="")
        link=item.findtext("link",default="")
        results.append({"title":title,"url":link,"rights":[]})
    print(json.dumps(results[:20],ensure_ascii=False))
    sys.exit(0)
if mode=="nlk":
    # Only use records containing the documented title and detail-page fields.
    # Never use the original-file URL, even if access is described as free.
    for item in root.iter():
        children={e.tag.split("}")[-1]:e for e in item}
        if "title_info" not in children or "detail_link" not in children:
            continue
        title="".join(children["title_info"].itertext()).strip()
        url=(children["detail_link"].text or "").strip()
        rights=[(children[k].text or "").strip() for k in ("lic_yn","lic_text") if k in children]
        results.append({"title":title,"url":url,"rights":rights})
    print(json.dumps(results[:20],ensure_ascii=False))
    sys.exit(0)
if mode!="gallica":
    raise ValueError("Unknown XML mode")
for record in root.findall(".//sru:recordData",ns):
    title=record.findtext(".//dc:title",default="",namespaces=ns)
    links=[e.text for e in record.findall(".//dc:identifier",ns) if e.text]
    rights=[e.text for e in record.findall(".//dc:rights",ns) if e.text]
    for link in links:
        if link.startswith("https://gallica.bnf.fr/ark:/12148/"):
            results.append({"title":title,"url":link,"rights":rights})
            break
print(json.dumps(results[:20],ensure_ascii=False))
