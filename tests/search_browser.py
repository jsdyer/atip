"""Check search races, failed loading and saved exports with a controlled Worker."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

WEB = Path(__file__).resolve().parents[1] / 'web'


def asset(route):
    name = route.request.url.split('/')[-1] or 'index.html'
    if name in ('index.html', 'app.js', 'style.css', 'draft.js', 'storage.mjs', 'export.mjs'):
        route.fulfill(path=WEB / name)
    else:
        route.abort()


def check(browser):
    page = browser.new_page(viewport={'width': 360, 'height': 800})
    page.route('**/*', asset)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script("""window.Worker = class extends EventTarget {
      constructor() { super(); window.indexWorker=this; this.sent=[]; }
      postMessage(m) {this.sent.push(m)}
      terminate() {}
      reply(data) {this.dispatchEvent(new MessageEvent('message',{data}))}
      answer(index,name) {
        this.reply({type:'results',id:this.sent[index].id,total:1,
          rows:[{request_number:name,summary_en:name,owner_org:'fixture',year:2025,month:1}]})
      }
    }""")
    page.goto('https://example.test/atip/')
    page.evaluate("""indexWorker.reply({type:'ready',meta:{total:1,institutions:[],
        minYear:2025,maxYear:2025,dispositions:[]}})""")
    page.evaluate("indexWorker.answer(0,'First')")
    page.click('[data-save-key]')
    export = page.locator('#export-summaries')
    expect(export).to_be_enabled()
    # Check synchronously, before debounce and worker round trip.
    assert page.evaluate("""() => {
      const q=document.querySelector('#query');
      q.value='Second'; q.dispatchEvent(new Event('input'));
      return document.querySelector('#export-summaries').disabled &&
        !document.querySelector('#result-list').childElementCount &&
        document.querySelector('#count').textContent==='Searching…';
    }""")
    page.wait_for_function('indexWorker.sent.length===2')
    page.evaluate("indexWorker.answer(0,'Old')")
    expect(export).to_be_disabled()
    page.evaluate("indexWorker.answer(1,'Second')")
    expect(page.locator('#result-list')).to_contain_text('Second')
    expect(export).to_be_enabled()
    page.click('#saved')
    page.evaluate("indexWorker.reply({type:'error',message:'Fixture load failed'})")
    expect(page.locator('#result-list')).to_contain_text('First')
    with page.expect_download() as download:
        export.click()
    assert 'First' in download.value.path().read_text()
    page.click('#saved')
    expect(export).to_be_disabled()
    expect(page.locator('#result-list')).to_contain_text('Fixture load failed')
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        check(browser)
        browser.close()
