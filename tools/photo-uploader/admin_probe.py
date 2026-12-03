from playwright.sync_api import sync_playwright, expect

URL = "https://retrophone-admin-etalon.vercel.app"

def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        try:
            page = browser.new_page()
            page.goto(URL, wait_until="domcontentloaded", timeout=30000)
            expect(page.get_by_text("Вход администратора", exact=True)).to_be_visible()
            expect(page.locator('input[type="email"]')).to_be_visible()
            expect(page.locator('input[type="password"]')).to_be_visible()
            expect(page.get_by_role("button", name="Войти", exact=True)).to_be_visible()
            print("PASS: admin login controls visible; no credentials or writes")
        finally:
            browser.close()

if __name__ == "__main__":
    main()
