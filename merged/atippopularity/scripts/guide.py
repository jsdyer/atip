"""Write a permanent illustrated example from the reviewed edition, independent of future ranks."""
from calendar import month_abbr
from datetime import datetime
from html import escape
import json
from urllib.parse import urlencode

BASE = 'https://coolcode.ca/atip/atippopularity/'
GUIDE = BASE + 'request-patterns/'


def cell(month, counts, months):
    if not months[0] <= month <= months[-1]:
        return '<td class="outside"></td>'
    if month not in counts:
        return '<td class="absent" title="No count supplied">–</td>'
    n = counts[month]
    band = 'zero' if n == 0 else 'one' if n == 1 else 'few' if n < 5 else 'some' if n < 10 else 'many' if n < 100 else 'burst'
    params = escape(urlencode({'from': month, 'to': month}))
    unit = 'request' if n == 1 else 'requests'
    return f'<td class="{band}"><a href="../#{params}" aria-label="{month}, {n:,} {unit}. Rank this month">{n:,}</a></td>'


def calendar(record, months, anchor):
    counts = record['counts']
    years = range(int(months[0][:4]), int(months[-1][:4])+1)
    columns = ''.join(f'<th scope="col">{m}</th>' for m in month_abbr[1:])
    rows = ''
    for year in years:
        cells = ''.join(cell(f'{year}-{m:02}', counts, months) for m in range(1,13))
        rows += f'<tr><th scope="row">{year}</th>{cells}</tr>'
    active = sum(n > 0 for n in counts.values())
    peak = max(counts, key=counts.get)
    date = datetime.strptime(peak, '%Y-%m').strftime('%B %Y')
    name = escape(record['label'])
    return f'''<article class="calendar-card" id="{anchor}"><h3>{name}</h3>
<p class="description">{escape(record['institution'])} · {escape(record['reference'])}</p>
<p class="totals"><strong>{sum(counts.values()):,} requests</strong> · {active} months with requests</p>
<table class="calendar" aria-label="{name}, copy requests by month"><thead><tr><th scope="col">Year</th>{columns}</tr></thead><tbody>{rows}</tbody></table>
<p class="limited">First monthly high · {counts[peak]:,} in {date}</p>
<a href="../#q={record['id']}&amp;record={record['id']}">Read the saved summary</a> · <a href="{escape(record['source'])}">Federal source ↗</a></article>'''


def write_guide(stage):
    d = json.loads((stage / 'examples.json').read_text())
    a,b = d['examples']
    months = d['months']
    params = escape(urlencode({'from':months[0], 'to':months[-1], 'a':a['id'], 'b':b['id']}))
    title = 'Which Canadian ATIP records keep drawing requests?'
    description = 'Compare 999 requests in one month for a Port Hope tree plan with 26 months of requests for visa officer records. Explore the monthly federal rankings.'
    schema = json.dumps({'@context':'https://schema.org','@type':'Article','headline':title,
        'description':description, 'url':GUIDE, 'citation':d['source'], 'author':{'@type':'Person','name':'Jeffrey Dyer'}})
    text = f'''<!doctype html><html lang="en-CA"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} · CoolCode</title><meta name="description" content="{description}">
<link rel="canonical" href="{GUIDE}"><meta property="og:url" content="{GUIDE}">
<meta property="og:type" content="article"><meta property="og:title" content="{title}">
<meta property="og:description" content="{description}">
<link rel="icon" type="image/svg+xml" href="../favicon.svg"><link rel="stylesheet" href="../style.css"><script type="application/ld+json">{schema}</script>
<script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head>
<body class="guide" data-tool-id="atippopularity"><header class="hero"><nav class="mast wrap"><a href="/">CoolCode.ca</a><a class="brand" href="../">ATIP Popularity Index</a></nav></header>
<main class="wrap"><section class="panel"><p class="eyebrow">Canadian access to information · September 2019 to September 2026</p>
<h1>One busy month or years of repeat interest?</h1>
<p class="lead">A tree protection plan drew 999 copy requests in February 2025 and one more in July. A package about visa officer training and study permits drew just 44 requests, spread across 26 months.</p>
<div class="legend"><strong>Copy requests per month</strong><span class="one">1</span><span class="few">2–4</span><span class="some">5–9</span><span class="many">10–99</span><span class="burst">100+</span><span class="absent">– No count</span></div>
<div class="pair">{calendar(a,months,'tree')}{calendar(b,months,'visa')}</div>
<p>Select a number to rank all packages that month. A dash means no count was supplied. Blank corners fall outside the period.</p>
<p><a href="../#{params}">Compare these records in the explorer and choose another pair →</a></p></section>
<section class="panel"><h2>How unusual is a thousand requests?</h2>
<p>In this edition, {d['singleRequest']:,} of {d['packages']:,} packages had exactly one recorded request. The ten packages with the most requests accounted for {d['topTen']:,} of {d['requests']:,} requests ({100*d['topTen']/d['requests']:.2f}%).</p>
<p>The Port Hope figure is the count published by Treasury Board. The file gives no explanation for the spike. It cannot tell us whether separate people made those requests or whether a reporting issue affected the count.</p>
<p>Each month records informal requests for copies of previously released documents. The original access request may be much older. A missing month cannot tell us that nobody wanted a copy.</p>
<p><a href="../#sort=months">Rank by months with requests</a> · <a href="../#sort=peak">Find the largest monthly spikes</a> · <a href="../#q=railway">Try railway records</a></p>
<p class="limited">Fixed example from the <a href="{escape(d['source'])}">Treasury Board file</a> dated {d['sourceUpdated']}, checked {d['snapshot']}. The explorer follows later editions, which can include revisions. <a href="../examples.json">Inspect the figures (JSON)</a>.</p></section></main>
<footer><div class="wrap">By Jeffrey Dyer · No account · No tracking · Official sources<br>Contains information licensed under the <a href="https://open.canada.ca/en/open-government-licence-canada">Open Government Licence – Canada</a>.</div></footer></body></html>'''
    folder = stage / 'request-patterns'
    folder.mkdir(exist_ok=True)
    (folder / 'index.html').write_text(text, encoding='utf-8')
    urls = ''.join(f'<url><loc>{url}</loc></url>' for url in (BASE, GUIDE))
    (stage / 'sitemap.xml').write_text(f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>\n', encoding='utf-8')
