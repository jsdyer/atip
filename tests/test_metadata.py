import json
import csv
from pathlib import Path
import sys
import tempfile
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build import dataset_metadata, build, COLUMNS, archive_finds


class DatasetTests(unittest.TestCase):
    def test_built_page_and_manifest_describe_the_same_snapshot(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = root / "input.csv"
            with source.open("w", newline="") as output:
                writer = csv.DictWriter(output, fieldnames=sorted(COLUMNS))
                writer.writeheader()
                writer.writerow({"year": "2022", "month": "4", "request_number": "TEST-1",
                                 "owner_org": "test", "owner_org_title": "Test|Essai",
                                 "summary_en": "A test summary", "pages": "5"})
            build(source, root / "site")
            page = (root / "site/index.html").read_text()
            self.assertNotIn("{{DATASET_SUMMARY}}", page)
            self.assertIn('id="dataset"', page)
            self.assertIn("1 completed federal request summaries", page)
            self.assertTrue((root / "site/data/rows-2021-2022.json.gz").is_file())
            nested = root / "site/atippopularity"
            self.assertTrue((nested / "data/manifest.json").is_file())
            self.assertIn('data-tool-id="atippopularity"', (nested / "index.html").read_text())
            self.assertIn("https://coolcode.ca/atip/atippopularity/request-patterns/",
                          (root / "site/sitemap.xml").read_text())

    def test_archive_finds_follow_available_records(self):
        institutions = [['tc', 'Transport Canada']]
        row = [0, 201205, 'A-2011-00561', '', '', 'DA', 4]
        card = archive_finds({2012: [row]}, institutions)
        self.assertIn('4 pages · Full disclosure', card)
        self.assertIn('record=tc%2C2012%2C5%2CA-2011-00561', card)
        self.assertEqual(archive_finds({}, institutions), '')

    def test_zero_pages_and_missing_records_are_distinct(self):
        rows = [[0, 202511, 'A-2025-00018', '', '', 'NE', 0]]
        card = archive_finds({2025: rows}, [['csa-asc']])
        self.assertIn('0 pages · No records', card)
        self.assertNotIn('Bigfoot', card)
        self.assertIn('/facts/quiz/?topic=atip-requests', card)

    def test_snapshot_time_does_not_invent_a_source_modification(self):
        meta = {"total": 24, "minDate": "2021-01", "maxDate": "2022-12",
                "generatedAtUtc": "2026-11-24T10:00:00Z", "shards": [{"file": "rows-2021-2022.json.gz"}]}
        dataset = dataset_metadata(meta)
        self.assertEqual(dataset["dateCreated"], meta["generatedAtUtc"])
        self.assertNotIn("dateModified", dataset)
        self.assertEqual(dataset["temporalCoverage"], "2021-01/2022-12")
        self.assertEqual(dataset["distribution"][0]["contentUrl"], "https://coolcode.ca/atip/data/rows-2021-2022.json.gz")
