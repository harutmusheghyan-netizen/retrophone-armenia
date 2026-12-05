import json
import unittest
from unittest.mock import patch, MagicMock
import urllib.error
from preview_client import build_request, image_type, submit, URL

# Signature fixture only, deliberately not a real photograph; never sent over network.
FIXTURE = b"\x89PNG\r\n\x1a\n" + bytes(2048)

class PreviewTests(unittest.TestCase):
    def test_request_defaults_to_validation(self):
        r = build_request(FIXTURE, "test-jwt", "test-token")
        self.assertEqual(r.full_url, URL)
        self.assertEqual(r.get_method(), "POST")
        self.assertIn(b'name="upload"\r\n\r\nfalse', r.data)
        self.assertIn(FIXTURE, r.data)
        self.assertEqual(r.get_header("Authorization"), "Bearer test-jwt")
    def test_upload_explicit(self):
        r = build_request(FIXTURE, "test-jwt", "test-token", True)
        self.assertIn(b'name="upload"\r\n\r\ntrue', r.data)
    def test_bad_input(self):
        for data in [b"bad", bytes(2048), bytes(5*1024*1024+1)]:
            with self.assertRaises(ValueError):
                image_type(data)
        with self.assertRaises(ValueError):
            build_request(FIXTURE, "", "")
    def test_formats(self):
        self.assertEqual(image_type(b"\xff\xd8\xff"+bytes(2048)), "image/jpeg")
        self.assertEqual(image_type(b"RIFF"+bytes(4)+b"WEBP"+bytes(2048)), "image/webp")
    @patch("preview_client.urllib.request.build_opener")
    def test_mock_validation(self, opener):
        resp = opener.return_value.open.return_value.__enter__.return_value
        resp.read.return_value = json.dumps({"ok":True,"mode":"validation_only","size":len(FIXTURE),"format":"png"}).encode()
        self.assertEqual(submit(FIXTURE,"test-jwt","test-token")["mode"],"validation_only")
    @patch("preview_client.urllib.request.build_opener")
    def test_mock_upload_and_wrong_path(self, opener):
        resp = opener.return_value.open.return_value.__enter__.return_value
        resp.read.return_value = b'{"ok":true,"mode":"preview_upload","path":"preview/test.png"}'
        self.assertEqual(submit(FIXTURE,"test-jwt","test-token",True)["path"],"preview/test.png")
        resp.read.return_value = b'{"ok":true,"mode":"preview_upload","path":"production/test.png"}'
        with self.assertRaises(RuntimeError):
            submit(FIXTURE,"test-jwt","test-token",True)
    @patch("preview_client.urllib.request.build_opener")
    def test_mock_unauthorized(self, opener):
        opener.return_value.open.side_effect = urllib.error.HTTPError(URL,401,"Unauthorized",{},None)
        with self.assertRaisesRegex(RuntimeError,"401"):
            submit(FIXTURE,"test-jwt","test-token")

if __name__ == "__main__":
    unittest.main()
