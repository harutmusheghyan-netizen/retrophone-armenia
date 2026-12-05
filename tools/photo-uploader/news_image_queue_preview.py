"""Read-only Image Agent queue preview. No credentials, no generation, no writes."""
import hashlib
import json
import re
import urllib.request
from collections import Counter

API = "https://retrophone-armenia.vercel.app/api/retro-news?limit=100"
LABELS = {"ru":"Иллюстрация создана ИИ", "hy":"Նկարազարդումը ստեղծվել է ԱԲ-ի միջոցով", "en":"AI-generated illustration"}
BASE = "https://aikxbgixitaaatkmcols.supabase.co/storage/v1/object/public/retrophone-news-images/"
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("Unexpected redirect")

def classify(row):
    url = (row.get("image_url") or "").strip()
    if not url:
        return "missing"
    labels = [LABELS[k].casefold() in (row.get("image_caption_"+k) or "").casefold() for k in LABELS]
    owned = row.get("image_license") == "Owned by RetroPhone Armenia" and url.startswith(BASE) and row.get("image_source_url") == url
    if all(labels) and owned:
        return "complete"
    if any(labels) or owned:
        return "review"
    return "replace"

def plan(payload, max_jobs=3):
    if not 1 <= max_jobs <= 3:
        raise ValueError("Batch size must be 1–3")
    items = payload.get("items")
    if payload.get("ok") is not True or not isinstance(items,list) or payload.get("count") != len(items) or len(items) >= 100:
        raise ValueError("Incomplete or invalid news snapshot")
    seen=set()
    counts=Counter()
    pending=[]
    for row in items:
        i=row.get("id")
        slug=row.get("slug")
        if type(i) is not int or i<=0 or i in seen or not isinstance(slug,str) or not re.fullmatch(r"[a-z0-9-]+",slug):
            raise ValueError("Invalid or duplicate news identifier")
        seen.add(i)
        state=classify(row)
        counts[state]+=1
        if state not in ("missing","replace"):
            continue
        if not all(isinstance(row.get("title_"+lang),str) and row["title_"+lang].strip() for lang in LABELS):
            counts[state]-=1
            counts["review"]+=1
            continue
        old=row.get("image_url") or ""
        # Stable key for unchanged input; actual publisher must compare old URL and lock jobs.
        key=hashlib.sha256(json.dumps([i,slug,old,row["title_ru"]],ensure_ascii=False,separators=(",",":")).encode()).hexdigest()
        pending.append({"id":i,"slug":slug,"state":state,"expected_old_url":old,"job_key":key})
    pending.sort(key=lambda x:(x["state"]!="missing",-x["id"]))
    return {"mode":"preview_only","total":len(items),"counts":dict(counts),"jobs":pending[:max_jobs],"generation_calls":0,"production_writes":0}

def main():
    req=urllib.request.Request(API,headers={"User-Agent":"RetroPhone-ImageAgent-QueuePreview/1.0","Accept":"application/json"})
    with urllib.request.build_opener(NoRedirect()).open(req,timeout=25) as r:
        if r.status!=200 or r.headers.get_content_type()!="application/json":
            raise ValueError("Unexpected news API response")
        raw=r.read(8*1024*1024+1)
    if len(raw)>8*1024*1024:
        raise ValueError("Response exceeds limit")
    result=plan(json.loads(raw))
    print(json.dumps(result,ensure_ascii=False,indent=2))
if __name__=="__main__":
    main()
