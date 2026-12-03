from pathlib import Path
from tempfile import TemporaryDirectory
import base64
from playwright.sync_api import sync_playwright

def main():
    with TemporaryDirectory() as tmp, sync_playwright() as p:
        image = Path(tmp) / "test.png"
        image.write_bytes(base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWZkAAAAASUVORK5CYII="))
        browser = p.chromium.launch()
        try:
            page = browser.new_page()
            page.set_content('<input type="file" accept="image/png" id="photo"><output id="status"></output><script>document.querySelector("#photo").onchange=e=>document.querySelector("#status").textContent=e.target.files[0].name</script>')
            page.locator("#photo").set_input_files(str(image))
            assert page.locator("#status").inner_text() == "test.png"
            print("PASS: isolated browser file selection; no production access")
        finally:
            browser.close()

if __name__ == "__main__":
    main()
