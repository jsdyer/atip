"""Check search races, failed loading and saved exports with a controlled Worker."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

WEB = Path(__file__).resolve().parents[1] / 'web'


def asset(route):
    name = route.request.url.split('/')[-1] or 'index.html'
    if name in ('index.html', 'app.js', 'style.css', 'draft.js', 'storage.mjs', 'export.mjs', 'formats.mjs', 'copy-log.mjs'):
        route.fulfill(path=WEB / name)
    else:
        route.abort()


def check_casefiles(page):
    # A matching file number alone is insufficient, including in the next dialog.
    examples = [
        ('ec', 2026, 8, 'A-2026-00028', 'toronto-weather-stations'),
        ('lac-bac', 2026, 8, 'A-2026-00028', None),
        ('ec', 2026, 7, 'A-2026-00028', None),
        ('ec', 2025, 8, 'A-2026-00028', None),
        ('lac-bac', 2023, 8, 'A-2023-02381', 'atip-retention'),
        ('lac-bac', 2023, 8, 'A-2023-02382', None),
    ]
    for org, year, month, number, slug in examples:
        page.evaluate("""row => indexWorker.reply({type:'results', id:indexWorker.sent[0].id,
            total:1, rows:[row]})""", dict(owner_org=org, year=year, month=month,
            request_number=number, disposition='DP', summary_en='Federal text'))
        page.get_by_role('button', name='Open summary').click()
        record = page.locator('#record-dialog')
        expect(record).to_contain_text('Federal text')
        analysis = record.locator('.atlas-case')
        if slug:
            expect(analysis).to_contain_text('CoolCode analysis')
            expect(analysis.locator('a')).to_have_attribute(
                'href', f'https://coolcode.ca/disclosureatlas/records/{slug}/')
            record.get_by_role('button', name='Request a copy').click()
            draft = page.locator('.draft-dialog')
            draft.locator('summary').press('Enter')
            expect(draft.locator('details p').first).to_contain_text('retention schedule')
            assert draft.locator('details a').get_attribute('href').endswith('access-information-manual.html#cha17-5')
            assert draft.locator('details a').is_visible()
            text = draft.locator('#draft-copy').input_value()
            assert number in text and 'retention schedule' not in text and 'Disclosure Atlas' not in text
            assert 'search.open.canada.ca/ati/record/' in draft.locator('[data-portal]').get_attribute('href')
            assert draft.evaluate('d => d.scrollWidth <= d.clientWidth')
            page.click('.draft-close')
        else:
            expect(analysis).to_have_count(0)
            record.get_by_role('button', name='Close record').click()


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
    check_casefiles(page)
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
    page.select_option('#format', 'zero')
    page.wait_for_function('indexWorker.sent.length===3')
    assert page.evaluate('indexWorker.sent[2].filters.format') == 'zero'
    page.evaluate("""indexWorker.reply({type:'results',id:indexWorker.sent[2].id,total:20,canExport:true,
        rows:[{request_number:'Third',disposition:'DP',pages:0,comments_en:'1 Excel spreadsheet was disclosed.',summary_en:'Third',owner_org:'fixture',year:2025,month:1}]})""")
    expect(export).to_contain_text('Export all 20')
    expect(page.locator('.file-evidence')).to_contain_text('1 Excel spreadsheet')
    page.locator('.card-actions').get_by_text('Request a copy').click()
    assert 'original electronic format' in page.locator('#draft-copy').input_value()
    assert 'search_api_fulltext=Third' in page.locator('[data-copy-search]').get_attribute('href')
    page.click('.draft-close')
    export.click()
    assert page.evaluate("indexWorker.sent.at(-1).type") == 'export'
    with page.expect_download() as group:
        page.evaluate("""indexWorker.reply({type:'export',id:indexWorker.sent[2].id,rows:[
            {request_number:'Third'}, {request_number:'LastMatch'}]})""")
    assert 'LastMatch' in group.value.path().read_text()
    page.click('#saved')
    page.evaluate("indexWorker.reply({type:'error',message:'Fixture load failed'})")
    expect(page.locator('#result-list')).to_contain_text('First')
    with page.expect_download() as download:
        export.click()
    assert 'First' in download.value.path().read_text()
    # An unsent draft and an ordinary saved row never count as a copy request.
    expect(page.locator('#export-waiting')).to_be_disabled()
    page.click('[data-edit-key]')
    page.fill('#copy-requested', '2025-05-10')
    page.fill('#copy-followed', '2025-05-09')
    page.click('#log-form [type=submit]')
    expect(page.locator('#log-error')).to_contain_text('follow-up')
    page.fill('#copy-followed', '2025-05-15')
    page.fill('#copy-reference', 'Private-XYZ')
    page.fill('#copy-files', 'First.pdf\nSecond.zip')
    page.click('#log-form [type=submit]')
    expect(page.locator('#log-totals')).to_contain_text('1 awaiting')
    expect(page.locator('.copy-panel')).to_contain_text('Private-XYZ')
    assert 'Private-XYZ' not in page.url and 'First.pdf' not in page.url
    with page.expect_download() as log:
        page.click('#export-waiting')
    assert 'Private-XYZ' in log.value.path().read_text()
    with page.expect_download() as public:
        export.click()
    assert 'Private-XYZ' not in public.value.path().read_text()
    page.select_option('#log-status', 'waiting')
    page.click('[data-edit-key]')
    page.select_option('#copy-status', 'received')
    page.fill('#copy-finished', '2025-05-16')
    page.click('#log-form [type=submit]')
    expect(page.locator('#export-waiting')).to_be_disabled()
    expect(page.locator('.empty')).to_contain_text('No matching saved records')
    page.select_option('#log-status', 'received')
    expect(page.locator('.copy-panel')).to_contain_text('First.pdf')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.once('dialog',lambda prompt:prompt.dismiss())
    page.click('[data-save-key]')
    expect(page.locator('#saved-count')).to_have_text('1')
    page.click('[data-edit-key]')
    page.once('dialog',lambda prompt:prompt.accept())
    page.click('#log-remove')
    expect(page.locator('#export-log')).to_be_disabled()
    expect(page.locator('#saved-count')).to_have_text('1')
    assert 'Private-XYZ' not in page.evaluate("localStorage.getItem('coolcode:atip:saved-v1')")
    page.select_option('#log-status', '')
    page.evaluate("() => { Storage.prototype.setItem=()=>{ throw new Error('quota') }; }")
    page.click('[data-edit-key]')
    page.fill('#copy-requested', '2025-06-08')
    page.fill('#copy-reference', 'Session-only')
    page.click('#log-form [type=submit]')
    expect(page.locator('#save-status')).to_contain_text('in this tab only')
    expect(page.locator('.copy-panel')).to_contain_text('Session-only')
    assert 'Session-only' not in page.evaluate("localStorage.getItem('coolcode:atip:saved-v1')")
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
