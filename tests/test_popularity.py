from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from popularity import join_counts, verify_refresh


class JoinTests(unittest.TestCase):
    def test_conservative_match_keeps_columns_and_sparse_zero(self):
        institutions = [["abc"], ["xyz"]]
        records = [[0, 201404, "A17", "Map   data", "", "DA", 4, "10"],
                   [1, 201710, "A17", "Map data", "", "DA", 4, "11"],
                   [0, 201707, "A18", "", "Eau", "DP", 5, "12", "", "commentaire"]]
        packages = [["one", "A17", "abc", "Map data", "", [0, 0, 3, 5], 5],
                    ["two", "A18", "abc", "", "Eau", [5, 0], 0]]
        self.assertEqual(join_counts({0: records}, institutions, packages), 2)
        self.assertEqual(records[0][8:], ["", "", ["one", 5, [0, 0, 3, 5]]])
        self.assertEqual(len(records[1]), 8)
        self.assertEqual(records[2][9:], ["commentaire", ["two", 0, [5, 0]]])

    def test_ambiguous_blank_unreleased_or_different_summary_stays_unlinked(self):
        records = [[0, 202601, ref, "Map", "", "EX" if ref == "D" else "DP", 5, ""]
                   for ref in ("A", "A", "B", "C", "D", "")]
        packages = [[str(i), ref, "abc", "Books" if ref == "C" else "Map", "", [0, 2], 2]
                    for i, ref in enumerate(("A", "B", "B", "C", "D", ""))]
        self.assertEqual(join_counts({0: records}, [["abc"]], packages), 0)
        self.assertTrue(all(len(row) == 8 for row in records))

    def test_incomplete_refresh_fails(self):
        current = {"months": ["2020-01", "2022-02"], "rows": 1000, "count": 5000}
        verify_refresh(current, current)
        for change in ({"months": ["2022-02"]}, {"rows": 100}, {"count": 2}):
            with self.assertRaises(ValueError):
                verify_refresh(current, {**current, **change})
