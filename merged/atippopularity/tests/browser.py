"""Run after building dist. All requests stay local."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright


def exercise(browser, url, width):
    errors = []
    p = browser.new_page(viewport={'width':width, 'height':800})
    p.set_default_timeout(20000)
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.route('**/assets/tool-metrics.js', lambda r: r.fulfill(body='',content_type='text/javascript'))
    p.goto(url)
    p.wait_for_selector('.result')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert p.locator('.result').count()==10
    assert p.is_hidden('#patterns')
    for topic in p.locator('[data-query]').all():
        topic.click()
        p.wait_for_selector('#rank-period:text("'+topic.get_attribute('data-query')+'")')
        assert p.locator('.result').count()>0
    p.click('#reset')
    if width<681:
        p.select_option('#compact-sort','months')
    else:
        p.click('[data-rank=months]')
    p.wait_for_selector('#rank-heading:text("kept drawing")')
    assert 'month' in p.locator('.score strong').first.inner_text()
    p.locator('.lead-button').first.click()
    p.wait_for_selector('dialog[open]')
    assert p.locator('dialog button').first.evaluate('b=>b.clientHeight<70')
    assert p.locator('dialog').evaluate('d=>d.scrollWidth<=d.clientWidth')
    p.reload()
    p.wait_for_selector('dialog[open]')
    p.locator('.history button').first.click()
    p.wait_for_selector('#ranking')
    assert p.input_value('#from')==p.input_value('#to')
    assert 'record=' not in p.url
    p.go_back()
    p.wait_for_selector('dialog[open]')
    p.get_by_role('button',name='Close',exact=True).click()
    p.wait_for_function("!location.hash.includes('record=')")
    p.locator('.result button[aria-pressed]').first.click()
    p.wait_for_selector('#picked')
    assert p.is_hidden('#patterns')
    p.click('[data-query=ransomware]')
    p.wait_for_selector('#rank-period:text("ransomware")')
    p.locator('.result button[aria-pressed=false]').first.click()
    p.wait_for_selector('#patterns')
    selected=p.locator('.calendar-card h3').all_inner_texts()
    assert len(set(selected))==2
    p.reload()
    p.wait_for_selector('#patterns')
    assert p.locator('.calendar-card h3').all_inner_texts()==selected
    p.locator('.calendar-card').first.locator('td button').first.click()
    p.locator('.readout button').first.click()
    p.wait_for_selector('#ranking')
    assert p.input_value('#from')==p.input_value('#to')
    assert p.input_value('#q')==''
    p.go_back()
    p.wait_for_selector('#patterns')
    p.get_by_role('button',name='Replace this record').first.click()
    p.wait_for_selector('#selection:text("You picked")')
    p.click('#clear-pair')
    p.fill('#q','no-such-record-zzzzz')
    p.wait_for_selector('#message:text("No records")')
    assert p.is_hidden('#ranking')
    p.click('#reset')
    p.wait_for_selector('#ranking')
    p.click('#next')
    p.wait_for_selector('#page:text("Page 2")')
    p.reload()
    p.wait_for_selector('#page:text("Page 2")')
    assert p.locator('.position').first.inner_text()=='11'
    p.goto(url+'#from=2025-02&to=2025-02')
    p.wait_for_function("document.querySelector('#from').value===document.querySelector('#to').value")
    p.goto(url+'#record=3c1be26542a25dbff394488d5d1d5368')
    p.wait_for_selector('dialog[open]')
    assert 'Smith Street' in p.inner_text('#detail-body')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    p.close()
    p=browser.new_page(viewport={'width':width,'height':800},java_script_enabled=False)
    p.goto(url+'request-patterns/')
    assert p.locator('td.burst a').inner_text()=='999'
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.close()


if __name__ == '__main__':
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=os.getenv('ATIP_POPULARITY_DIST', 'dist')))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
            for width in (320,1100):
                exercise(b,f'http://127.0.0.1:{server.server_port}/',width)
            b.close()
            print('Desktop and phone checks passed')
    finally:
        server.shutdown()
