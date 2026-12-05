import unittest
from news_image_queue_preview import plan, BASE, LABELS
def row(i, state="replace"):
    r={"id":i,"slug":"news-"+str(i),"image_url":"https://example.org/logo.png","image_license":"Public domain"}
    for lang in LABELS:r["title_"+lang]="Example"
    if state=="missing":r["image_url"]=None
    if state in ("complete","review"):
        r.update(image_url=BASE+"test.png",image_source_url=BASE+"test.png",image_license="Owned by RetroPhone Armenia")
        for lang,label in LABELS.items():r["image_caption_"+lang]=label
        if state=="review":r["image_caption_en"]=None
    return r
def payload(*rows):return {"ok":True,"count":len(rows),"items":list(rows)}
class QueueTests(unittest.TestCase):
    def test_priority_and_cap(self):
        self.assertEqual([x["id"] for x in plan(payload(row(9),row(8),row(7),row(1,"missing")))["jobs"]],[1,9,8])
    def test_completed_excluded(self):
        self.assertEqual(plan(payload(row(1,"complete")))["jobs"],[])
    def test_review_excluded(self):
        self.assertEqual(plan(payload(row(1,"review")))["counts"],{"review":1})
    def test_stable_key(self):
        p=payload(row(1));self.assertEqual(plan(p),plan(p))
        k=plan(p)["jobs"][0]["job_key"];p["items"][0]["image_url"]="https://example.org/other.png"
        self.assertNotEqual(k,plan(p)["jobs"][0]["job_key"])
    def test_duplicate(self):
        with self.assertRaises(ValueError):plan(payload(row(1),row(1)))
    def test_truncated(self):
        p=payload(row(1));p["count"]=2
        with self.assertRaises(ValueError):plan(p)
    def test_missing_title(self):
        r=row(1);r["title_en"]=""
        self.assertEqual(plan(payload(r))["counts"],{"replace":0,"review":1})
    def test_no_writes(self):
        p=plan(payload(row(1)));self.assertEqual((p["generation_calls"],p["production_writes"]),(0,0))
if __name__=="__main__":unittest.main()
