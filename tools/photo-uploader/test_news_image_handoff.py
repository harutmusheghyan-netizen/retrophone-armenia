import io, unittest, zipfile
from news_image_handoff import prepare, stage, digest
from news_image_queue_preview import plan
# Synthetic bytes for unit tests only: no network and never upload.
B=b"\x89PNG\r\n\x1a\n"+b"x"*2048
def setup():
    row={"id":1,"slug":"test","title_ru":"Example","title_hy":"Example","title_en":"Example","image_url":None}
    snap={"ok":True,"count":1,"items":[row]}
    manifest=[{"id":1,"job_key":plan(snap)["jobs"][0]["job_key"],"reviewed":True,"generator":"ChatGPT","sha256":digest(B)}]
    return snap,manifest
def archive(name="1.png",b=B):
    f=io.BytesIO()
    with zipfile.ZipFile(f,"w") as z:z.writestr(name,b)
    f.seek(0);return f
class HandoffTest(unittest.TestCase):
    def test_ready(self):
        s,m=setup();p=prepare(s,m,archive());self.assertEqual(p[0][0]["expected_title_ru"],"Example")
    def test_changed(self):
        s,m=setup();s["items"][0]["title_ru"]="Edited"
        with self.assertRaises(ValueError):prepare(s,m,archive())
    def test_wrong_digest(self):
        s,m=setup();m[0]["sha256"]="0"*64
        with self.assertRaises(ValueError):prepare(s,m,archive())
    def test_wrong_file(self):
        s,m=setup()
        with self.assertRaises(ValueError):prepare(s,m,archive("../1.png"))
    def test_unreviewed(self):
        s,m=setup();m[0]["reviewed"]=False
        with self.assertRaises(ValueError):prepare(s,m,archive())
    def test_stage_receipt(self):
        s,m=setup();p=prepare(s,m,archive());calls=[]
        def submit(b,j,t,upload=False):
            calls.append(upload)
            return {"size":len(b),"format":"png","path":"preview/12345678-1234-1234-1234-123456789abc.png"}
        out=stage(p,"test","test",submit,lambda u:B)
        self.assertEqual(calls,[False,True]);self.assertTrue(out[0]["verified"]);self.assertFalse(out[0]["production_write"])
    def test_storage_mismatch(self):
        s,m=setup();p=prepare(s,m,archive())
        def submit(b,j,t,upload=False):return {"size":len(b),"format":"png","path":"preview/12345678-1234-1234-1234-123456789abc.png"}
        with self.assertRaises(ValueError):stage(p,"test","test",submit,lambda u:b"wrong")
if __name__=="__main__":unittest.main()
