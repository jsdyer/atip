"""Reviewed examples. Only show requests still present in the current federal file."""
from html import escape
from urllib.parse import urlencode

# Institution, completion month, request number, headline and plain-language summary.
GROUPS = {
    'Featured': [
        ('pch', 201704, 'A-2016-00449', 'An emoji for Canada’s 150th', 'Canadian Heritage received a request about how it created and launched a Twitter emoji.'),
        ('csa-asc', 202511, 'A-2025-00018', 'What if someone calls Earth?', 'Someone asked the Canadian Space Agency for its policy on contacting intelligent extraterrestrial life.'),
        ('lac-bac', 202609, 'A-2026-04102', 'Bagpipes and haircuts', 'Two wartime prison files share one request. The national archive links to the actual release.'),
        ('aafc-aac', 201307, 'A-2013-00022', 'The geese at the farm', 'A requester wanted correspondence and other records about Canada geese at Ottawa’s Central Experimental Farm.'),
    ],
    'Pop culture and the internet': [
        ('cpc-scp', 202308, 'A-2023-00013', 'Star Trek stamps', 'The requester wanted Canada Post mockups, invoices and other paperwork for the 50th anniversary stamps.'),
        ('jus', 201706, 'A-2017-00253', 'May the Fourth', 'Justice Canada received a request about the department’s Star Wars tweet on May 4, 2017.'),
        ('csec-cstc', 201610, 'A-2016-00053', 'Pokémon Go', 'Someone asked the Communications Security Establishment for memos, reports and briefing notes mentioning the game.'),
        ('dnd-mdn', 201503, 'A-2014-01827', 'Who edited Wikipedia?', 'The request concerned edits from National Defence IP addresses. An address alone cannot identify the editor.'),
        ('jus', 202510, 'A-2025-00075', 'Zombie laws', 'Justice Canada received a request about bills to repeal what the requester called “zombie laws.”'),
        ('crtc', 202604, 'A-2025-00084', 'Where are the payphones?', 'The requester wanted addresses and phone numbers from the CRTC’s annual survey. The page count cannot tell us how many phones there were.'),
    ],
    'The same subject in different files': [
        ('pch', 202109, 'A-2021-00130', 'Oak Island artefacts', 'Canadian Heritage reported partial disclosure on a request about archaeological material.'),
        ('pch', 202109, 'A-2021-00131', 'Oak Island on television', 'The next request number concerns documentary funding and tax credits. The department marked everything exempt.'),
        ('lac-bac', 201711, 'A-2017-00532', 'Shag Harbour in the archives', 'A requester sought records about the October 1967 incident in Nova Scotia.'),
        ('dnd-mdn', 202609, 'A-2024-01949', 'Shag Harbour at National Defence', 'Compare the archive entry with this separate request to National Defence about the same incident.'),
        ('dfatd-maecd', 201305, 'A-2011-02219', 'Two giant pandas on loan', 'The requester asked for correspondence and other records about the loan from China.'),
        ('ec', 201304, 'A-2012-00667', 'One docket about the loan', 'A much narrower request named docket 154377 about Environment Canada’s role.'),
    ],
    'Animals, folklore and food': [
        ('rcmp-grc', 201612, 'A-2016-06558', 'Bigfoot in British Columbia', 'Someone asked what the RCMP had on file about Sasquatch.'),
        ('pc', 202212, 'A-2022-000131', 'One beaver dam', 'The request concerned changes to a dam in Cave and Basin Marsh in May 2022.'),
        ('pc', 202203, 'A-2021-00038', 'More than a thousand pages', 'Parks Canada listed a four-digit page count for a request about wild pigs.'),
        ('cfia-acia', 201604, 'A-2015-00324', 'What goes into ketchup?', 'Someone asked food inspectors about ingredient compliance.'),
        ('cfia-acia', 201406, 'A-2014-00046', 'A non-fat claim', 'A requester asked for the report on an ice cream complaint. The summary leaves the merits of the complaint open.'),
        ('cra-arc', 201207, 'A-053512', 'Coffee at the tax agency', 'The request covered four fiscal years of coffee and coffee machine purchases.'),
        ('dfatd-maecd', 201309, 'A-2013-00798', 'Running a wine cellar', 'The requester asked about staffing, operations and costs, including projections.'),
    ],
    'Money, mail and celebrations': [
        ('mint-monnaie', 202206, 'A-2022-001', 'Counterfeit toonies', 'Someone asked the Royal Canadian Mint for briefing notes about fake two-dollar coins.'),
        ('cpc-scp', 201804, 'A-2017-00114', 'Snow at the mailboxes', 'The request concerned Canada Post procedures for snow removal and ice control at community mailboxes.'),
        ('tc', 201205, 'A-2011-00561', 'A briefing note about Santa', 'Transport Canada described the note as humorous.'),
        ('pch', 201712, 'A-2017-00374', 'More time on the ice', 'The requester wanted three days of communications about keeping the Parliament Hill skating rink open.'),
        ('pch', 201801, 'A-2017-00372', 'Christmas lights across Canada', 'The request covered planned costs for the 33rd edition of the holiday display.'),
        ('pc', 201708, 'A-2017-0103', 'Franklin Expedition souvenirs', 'Someone asked Parks Canada for a briefing note about a souvenir catalogue.'),
        ('dfatd-maecd', 202501, 'A-2020-00075', 'Gifts at the United Nations', 'The request for a cost breakdown named chocolates, greeting cards and Canada-branded face masks.'),
    ],
}

OUTCOME = {'DA': 'Full disclosure', 'DP': 'Partial disclosure', 'EX': 'All exempted',
           'EC': 'All excluded', 'NE': 'No records'}


def archive_finds(groups, institutions):
    wanted = {item[:3] for items in GROUPS.values() for item in items}
    found = {}
    for rows in groups.values():
        for row in rows:
            key = (institutions[row[0]][0], row[1], row[2])
            if key in wanted:
                found[key] = row
    if not found:
        return ''
    sections = []
    for name, choices in GROUPS.items():
        cards = []
        for org, date, number, title, text in choices:
            row = found.get((org, date, number))
            if row is None:
                continue
            year, month = divmod(date, 100)
            outcome = OUTCOME.get(row[5], row[5] or 'Outcome unreported')
            pages = f'{row[6]:,} {"page" if row[6] == 1 else "pages"}' if isinstance(row[6], int) else 'Page count unavailable'
            record = f'{org},{year},{month},{number}'
            target = '#' + urlencode(dict(q=number, institution=org, year=year, record=record))
            cards.append(f'<a href="{escape(target)}"><strong>{escape(title)}</strong> {escape(text)}'
                         f'<small>{year} · {pages} · {escape(outcome)}</small></a>')
        if not cards:
            continue
        grid = '<div class="find-grid">' + ''.join(cards) + '</div>'
        if name == 'Featured':
            sections.append(grid)
        else:
            sections.append(f'<details><summary>{escape(name)} ({len(cards)})</summary>{grid}</details>')
    return ('<details class="finds" open><summary>What people asked for</summary>'
            '<p>Open a request summary to see how the institution responded. The page count comes from its entry. '
            'Where records were released, the summary explains how to get a copy.</p>'
            + ''.join(sections) +
            '<p class="find-links"><a href="/facts/atip-requests/">Read the stories and compare requests</a>'
            '<a href="/facts/quiz/?topic=atip-requests">Try five questions</a></p></details>')
