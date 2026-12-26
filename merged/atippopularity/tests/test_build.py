import json
from pathlib import Path
import tempfile
import unittest
from xml.etree import ElementTree as ET

from scripts.build import read_records, write_build
from scripts.capture_example import extract

CSV = b'''year,month,unique identifier,request number,summary - en,summary - fr,owner_org,organization name - en,number of informal requests
2024,1,first,X1,Tree,,a,Agency,10
2024,1,first,X1,Tree,,a,Agency,10
2024,3,first,X1,Tree,,a,Agency,0
2024,3,second,X2,Road,,a,Agency,1
'''


class BuildTest(unittest.TestCase):
    def test_distinct_months(self):
        rows, _, months, duplicates = read_records(CSV)
        self.assertEqual(months, ['2024-01','2024-03'])
        self.assertEqual(duplicates, 1)
        self.assertEqual(rows[0][-2:], [[0,10,1,0],10])
        with self.assertRaisesRegex(ValueError, 'Conflicting counts'):
            read_records(CSV.replace(b'Agency,10',b'Agency,11',1))

    def test_guide_and_snapshot(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / 'dist'
            write_build(CSV, '', root, False)
            d = extract(root/'data', {'first':'Tree', 'second':'Road'})
            self.assertEqual(d['packages'], 2)
            self.assertEqual(d['topTen'], 11)
            self.assertEqual(d['singleRequest'], 1)
            self.assertEqual(d['examples'][0]['counts'], {'2024-01':10,'2024-03':0})
            urls = [e.text for e in ET.parse(root/'sitemap.xml').findall('.//{*}loc')]
            self.assertEqual(urls, ['https://coolcode.ca/atip/atippopularity/',
                                    'https://coolcode.ca/atip/atippopularity/request-patterns/'])
            guide = (root/'request-patterns/index.html').read_text()
            self.assertIn('href="../#from=2025-02&amp;to=2025-02"', guide)
            self.assertIn('class="burst"', guide)
            self.assertEqual(guide.count('<table'), 2)
            self.assertIn('1.08%', guide)

    def test_editorial_claims(self):
        d = json.loads(Path('web/examples.json').read_text())
        tree,visa = d['examples']
        self.assertEqual(tree['counts'], {'2025-02':999,'2025-07':1})
        self.assertEqual(sum(visa['counts'].values()),44)
        self.assertEqual(sum(n>0 for n in visa['counts'].values()),26)
        self.assertEqual((d['packages'],d['requests'],d['singleRequest'],d['topTen']),
                         (58806,146935,26940,1581))
