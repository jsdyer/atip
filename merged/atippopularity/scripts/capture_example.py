"""Reproduce the small, fixed worked example from an existing published edition."""
import argparse
import gzip
import json
from pathlib import Path

LABELS = {
    '3c1be26542a25dbff394488d5d1d5368': 'Tree protection plan in Port Hope',
    'c02441374acc93c0d335f9e1717cad3c': 'Visa officer training and study permits',
}


def extract(folder, labels=LABELS):
    manifest = json.loads((folder / 'manifest.json').read_text())
    months = manifest['months']
    rows = {}
    for chunk in manifest['chunks']:
        with gzip.open(folder / chunk['file'], 'rt', encoding='utf-8') as f:
            for uid, ref, org, _, _, series, total in json.load(f):
                if uid in rows or sum(series[1::2]) != total:
                    raise ValueError('Repeated package or inconsistent total')
                counts = {months[i]: n for i, n in zip(series[::2], series[1::2])}
                rows[uid] = (total, dict(id=uid, label=labels[uid], reference=ref,
                    institution=manifest['organizations'][org], counts=counts,
                    source='https://open.canada.ca/en/search/ati/reference/' + uid) if uid in labels else None)
    totals = sorted((v[0] for v in rows.values()), reverse=True)
    if len(rows) != manifest['rows'] or sum(totals) != manifest['count']:
        raise ValueError('Incomplete edition')
    return dict(source=manifest['catalog'], sourceUpdated=manifest['sourceUpdated'],
                snapshot=manifest['built'][:10], months=months, packages=len(rows),
                requests=sum(totals), topTen=sum(totals[:10]), singleRequest=totals.count(1),
                examples=[rows[uid][1] for uid in labels])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    args = parser.parse_args()
    print(json.dumps(extract(args.folder), indent=2, ensure_ascii=False))
