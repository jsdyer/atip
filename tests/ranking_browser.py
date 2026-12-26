"""Exercise the real search worker and links from the combined Pages build."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import sync_playwright


def check(browser, url):
    errors = []
    page = browser.new_page(viewport={"width": 1100, "height": 800})
    page.set_default_timeout(120000)
    page.route("**/assets/*", lambda route: route.abort())
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url)
    page.click("#rank-copies")
    page.wait_for_selector(".result-card .copy-history")
    assert "sort=copies" in page.url
    assert page.is_visible("#copy-coverage")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    first = page.locator(".result-card").first
    number = first.locator(".record-id").inner_text()
    first.locator(".copy-history summary").click()
    entries = first.locator(".copy-history li strong")
    total = sum(int(label.replace(",", "")) for label in entries.all_inner_texts())
    assert f"{total:,} copy request" in first.locator("summary").inner_text()
    month = first.locator(".copy-history li a").first.get_attribute("href")
    assert "from=" in month and "&to=" in month
    page.set_viewport_size({"width": 320, "height": 680})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    first.get_by_role("button", name="Open summary").click()
    page.click("#record-dialog .copy-history summary")
    page.click("#record-dialog .copy-history > a")
    page.wait_for_selector("#detail[open]")
    assert number in page.locator("#detail-body").inner_text()
    assert "/atippopularity/#" in page.url and "record=" in page.url
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="dist"))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
            check(browser, f"http://127.0.0.1:{server.server_port}/")
            browser.close()
            print("ATIP record and monthly copy links passed")
    finally:
        server.shutdown()
