"""Run with python3 research-v4/ebook-xml-test.py."""
import importlib.util
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import zipfile

spec = importlib.util.spec_from_file_location("ebook_xml", Path(__file__).with_name("ebook-xml.py"))
reader = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reader)


class EpubDoctypeTest(unittest.TestCase):
    def test_epub_spine_accepts_bare_html_doctype(self):
        with TemporaryDirectory() as root:
            path = Path(root) / "book.epub"
            with zipfile.ZipFile(path, "w") as book:
                book.writestr("mimetype", "application/epub+zip")
                book.writestr("META-INF/container.xml", '<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>')
                book.writestr("book.opf", '<package><manifest><item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="chapter"/></spine></package>')
                book.writestr("chapter.xhtml", '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml"><body><p>A real chapter.</p></body></html>')
            result = list(reader.epub(path))
            self.assertEqual(result, [{"locator": {"type": "section", "number": 1, "label": "chapter.xhtml"}, "text": "A real chapter."}])

    def test_normal_xhtml_still_works(self):
        self.assertEqual(reader.tag(reader.xml(b"<html><body/></html>", epub_xhtml=True)), "html")

    def test_other_doctype_remains_rejected(self):
        with self.assertRaisesRegex(ValueError, "DTD/entity declarations not supported"):
            reader.xml(b"<!DOCTYPE book><book/>", epub_xhtml=True)

    def test_general_xml_remains_strict(self):
        with self.assertRaisesRegex(ValueError, "DTD/entity declarations not supported"):
            reader.xml(b"<!DOCTYPE html><html/>")


if __name__ == "__main__":
    unittest.main()
