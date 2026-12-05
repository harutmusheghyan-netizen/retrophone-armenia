"""Bridge from reviewed ChatGPT PNG files to existing protected Storage preview.
Default is dry-run; no production news writes, no generator API, no new secrets.
"""
import argparse, hashlib, json, os, re, urllib.request, zipfile
from pathlib import Path
from news_image_queue_preview import API, BASE, NoRedirect, plan
from preview_client import submit, image_type, LIMIT

def digest(b): return hashlib.sha256(b).hexdigest()

def prepare(snapshot, manifest, archive):
    jobs={x["id"]:x for x in plan(snapshot)["jobs"]}
    if not isinstance(manifest,list) or not 1<=len(manifest)<=3:
        raise ValueError("Expected 1–3 reviewed jobs")
    seen=set(); prepared=[]
    with zipfile.ZipFile(archive) as z:
        names=z.namelist()
        if len(names)!=len(manifest) or len(set(names))!=len(names):
            raise ValueError("Unexpected or duplicate archive members")
        for entry in manifest:
            i=entry.get("id")
            if type(i) is not int or i in seen or i not in jobs:
                raise ValueError("Duplicate, stale or unqueued article")
            j=jobs[i]
            if entry.get("job_key")!=j["job_key"] or entry.get("reviewed") is not True or entry.get("generator")!="ChatGPT":
                raise ValueError("Job changed or not editorially reviewed")
            filename=str(i)+".png"
            if filename not in names: raise ValueError("Missing image")
            info=z.getinfo(filename)
            if not 1024<=info.file_size<=LIMIT: raise ValueError("Invalid image size")
            b=z.read(info)
            if image_type(b)!="image/png" or digest(b)!=entry.get("sha256"):
                raise ValueError("Image bytes or digest mismatch")
            row=next(x for x in snapshot["items"] if x["id"]==i)
            seen.add(i)
            prepared.append((dict(j,expected_title_ru=row["title_ru"],sha256=digest(b),size=len(b)),b))
    return prepared

def live_snapshot():
    req=urllib.request.Request(API,headers={"Accept":"application/json","User-Agent":"RetroPhone-Image-Handoff/1.0"})
    with urllib.request.build_opener(NoRedirect()).open(req,timeout=25) as r:
        if r.status!=200 or r.headers.get_content_type()!="application/json": raise ValueError("API unavailable")
        b=r.read(8*1024*1024+1)
    if len(b)>8*1024*1024: raise ValueError("API response too large")
    return json.loads(b)

def stage(prepared, jwt, token, submit_fn=submit, fetch_fn=None):
    if not jwt or not token: raise ValueError("Authorized credentials required")
    for j,b in prepared:
        r=submit_fn(b,jwt,token)
        if r.get("size")!=len(b) or r.get("format")!="png": raise ValueError("Validation mismatch")
    if fetch_fn is None:
        def fetch_fn(url):
            with urllib.request.build_opener(NoRedirect()).open(url,timeout=30) as r:
                if r.status!=200 or r.headers.get_content_type()!="image/png": raise ValueError("Storage verification failed")
                return r.read(LIMIT+1)
    receipts=[]
    for j,b in prepared:
        r=submit_fn(b,jwt,token,upload=True)
        p=r.get("path","")
        if not re.fullmatch(r"preview/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.png",p) or r.get("size")!=len(b) or r.get("format")!="png":
            raise ValueError("Unexpected Storage receipt")
        if fetch_fn(BASE+p)!=b: raise ValueError("Stored bytes differ")
        receipts.append(dict(j,file=p,verified=True,production_write=False))
    return receipts

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("manifest",type=Path)
    parser.add_argument("archive",type=Path)
    parser.add_argument("--stage",action="store_true")
    args=parser.parse_args()
    if args.manifest.stat().st_size>32768 or args.archive.stat().st_size>16*1024*1024: raise ValueError("Input limit")
    prepared=prepare(live_snapshot(),json.loads(args.manifest.read_text()),args.archive)
    result=stage(prepared,os.environ.get("RETRO_NEWS_PREVIEW_JWT",""),os.environ.get("RETRO_NEWS_PUBLISH_TOKEN","")) if args.stage else [j for j,_ in prepared]
    print(json.dumps({"mode":"storage_preview" if args.stage else "dry_run","jobs":result,"production_writes":0},ensure_ascii=False,indent=2))
if __name__=="__main__":main()
