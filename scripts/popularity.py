"""Retain the separate copy-request edition and join only unambiguous disclosures."""
import gzip
import json
from pathlib import Path
import shutil
import sys
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "merged" / "atippopularity"
SNAPSHOT = APP / "snapshot"
sys.path.insert(0, str(ROOT))
from merged.atippopularity.scripts.guide import write_guide


def read_packages(directory):
    manifest = json.loads((directory / "manifest.json").read_text(encoding="utf-8"))
    months = manifest["months"]
    if manifest["version"] != 1 or not months or months != sorted(set(months)):
        raise ValueError("Invalid copy-request manifest or month order")
    packages = []
    ids = set()
    for index, chunk in enumerate(manifest["chunks"], start=1):
        if chunk["file"] != f"packages-{index:02}.json.gz":
            raise ValueError("Unexpected copy-request chunk")
        with gzip.open(directory / chunk["file"], "rt", encoding="utf-8") as archive:
            rows = json.load(archive)
        if len(rows) != chunk["rows"]:
            raise ValueError("Incomplete copy-request chunk")
        for uid, _, _, _, _, series, total in rows:
            dates, counts = series[::2], series[1::2]
            if (not uid or uid in ids or not dates or len(dates) != len(counts)
                    or dates != sorted(set(dates)) or dates[0] < 0 or dates[-1] >= len(months)
                    or min(counts) < 0 or sum(counts) != total):
                raise ValueError("Invalid package or monthly counts")
            ids.add(uid)
        packages.extend(rows)
    if not ids or len(ids) != manifest["rows"] or sum(row[6] for row in packages) != manifest["count"]:
        raise ValueError("Copy-request totals disagree with the manifest")
    return manifest, packages


def join_counts(groups, institutions, packages):
    # Request numbers recur across institutions. A repeated key in either
    # edition is ambiguous, even if one of its records is a disclosure.
    candidates = {}
    for package in packages:
        _, number, org = package[:3]
        key = org.strip(), number.strip()
        if all(key):
            candidates[key] = package if key not in candidates else None
    matches = {}
    for rows in groups.values():
        for row in rows:
            key = institutions[row[0]][0].strip(), row[2].strip()
            if candidates.get(key):
                matches[key] = row if key not in matches else None
    matched = 0
    for key, row in matches.items():
        if row is None or row[5] not in ("DA", "DP"):
            continue
        package = candidates[key]
        if not any(row[i].strip() and row[i].split() == package[i].split() for i in (3, 4)):
            continue
        # Keep both optional comment fields in their existing positions.
        row.extend([""] * (10 - len(row)))
        row.append([package[0], package[6], package[5]])
        matched += 1
    return matched


def attach_counts(groups, institutions):
    manifest, packages = read_packages(SNAPSHOT)
    matched = join_counts(groups, institutions, packages)
    print(f"{matched:,} linked releases from {len(packages):,} packages with copy counts.")
    return {**{key: manifest[key] for key in ("months", "rows", "count", "built", "sourceUpdated", "catalog")},
            "matched": matched}


def publish_popularity(output):
    destination = output / "atippopularity"
    if destination.exists():
        shutil.rmtree(destination)
    shutil.copytree(APP / "web", destination)
    shutil.copytree(SNAPSHOT, destination / "data")
    write_guide(destination)
    sitemap = output / "sitemap.xml"
    namespace = "http://www.sitemaps.org/schemas/sitemap/0.9"
    ET.register_namespace("", namespace)
    child = ET.parse(destination / "sitemap.xml")
    if sitemap.exists():
        tree = ET.parse(sitemap)
        tree.getroot().extend(child.getroot())
    else:
        tree = child
    ET.indent(tree)
    tree.write(sitemap, encoding="utf-8", xml_declaration=True)


def verify_refresh(previous, latest):
    if (not set(previous["months"]).issubset(latest["months"])
            or any(latest[field] < previous[field] * 0.95 for field in ("rows", "count"))):
        raise ValueError("Informal request coverage dropped. Review the new edition before replacing the snapshot.")


if __name__ == "__main__":
    # Run only after the nested importer has built and validated a new edition.
    data = APP / "dist" / "data"
    previous = json.loads((SNAPSHOT / "manifest.json").read_text(encoding="utf-8"))
    latest, _ = read_packages(data)
    verify_refresh(previous, latest)
    shutil.copytree(data, SNAPSHOT, dirs_exist_ok=True)
    keep = {chunk["file"] for chunk in latest["chunks"]}
    for path in SNAPSHOT.glob("packages-*.json.gz"):
        if path.name not in keep:
            path.unlink()
