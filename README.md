# ATIP Records Explorer

Search the Government of Canada's completed access to information request summaries. This is an independent research tool for checking what was already requested, getting a released package, and drafting a follow-up or a new request.

- Search as you type across both official languages, request numbers, and dataset comments. Use quotes for a phrase and a minus sign to exclude a term, for example `"shag harbour" -aircraft`. The last unquoted word matches prefixes as you type.
- Filter by institution, completion year, disclosure outcome, and search language. Sort by relevance, date, page count or repeat copy requests.
- Find [data files reported in release comments](https://coolcode.ca/atip/#format=reported), including [files with zero reported pages](https://coolcode.ca/atip/#format=zero). The filter checks English and French wording for full and partial disclosures. It distinguishes explicit spreadsheet mentions, datasets with unknown formats, and summary-only leads. This conservative text match can miss files or misread a comment. Check the displayed source wording. A data file filter exports all matches up to 5,000 rows, with both comments and the derived label. Larger sets export one page at a time. Copy drafts ask for original file formats if available.
- Save records in your browser, log copy requests, copy a citation or explorer link, or see related search terms.
- Use **Request a copy** to get to the official record lookup or copy a request for the institution's ATIP coordinator. A completed summary may have no releasable pages, and an entry in the CSV can be missing from the live portal.
- Use **Draft a new request** to specify the institution, records, and date range. Copy or download the draft and submit it through the federal process. Formal ATI requests usually have a $5 application fee.

The initial deployment was built from the supplied November 2026 snapshot. It contains **206,127 summaries across 190 federal institutions**, with reported completion years **2011–2026**. The source file SHA-256 is `0213ac2d6264280917b19a269ddedb9b86b435f168a89ce9471f4e0ca52e9fdb`.

The [institution directory](https://coolcode.ca/atip/institutions/) groups the same published rows by institution code, calendar year of completion and disclosure outcome. A profile needs records from two distinct months. Counts describe the published file and can differ from annual departmental intake statistics. The daily build writes the profiles and their sitemap alongside the search shards.

## Most requested again

[Rank the matching summaries](https://coolcode.ca/atip/#sort=copies) or [compare packages on two calendars](https://coolcode.ca/atip/atippopularity/). The [worked example](https://coolcode.ca/atip/atippopularity/request-patterns/) retains the original published figures. Counts are informal copy requests. The same person may request more than once. The search filters use completion dates while the calendars use the months when people requested copies.

The [original index](https://github.com/jsdyer/atippopularity/tree/ddd275f5cf352d79fb22d077e2f8be144ed714d9) lives in [merged/atippopularity](merged/atippopularity/). Its independent 11:27 UTC [refresh](.github/workflows/refresh-popularity.yml) downloads [Treasury Board’s informal request counts](https://open.canada.ca/data/en/dataset/2916fad5-ebcc-4c86-b0f3-4f619b29f412/resource/e664cf3d-6cb7-4aaa-adfa-e459c2552e3e), validates and retains the compressed snapshot and requests a combined publication. Its [manifest](https://coolcode.ca/atip/atippopularity/data/manifest.json) has its own build timestamp. The 10:23 UTC summary import can publish independently using the last verified counts.

The join requires a unique institution code and request number pair in each file, a full or partial disclosure, and a matching nonempty summary in English or French after whitespace normalization. A matched row optionally adds field 10 (zero-based) containing the package ID, total and alternating month indexes and counts. Month indexes refer to `repeatRequests.months` in the search manifest. The join keeps reported zeros distinct from missing months. Unmatched records stay in their original views. Search ranking puts unmatched summaries last.

Run `python3 -m unittest discover -s tests -v` and `node --test tests/*.test.mjs` here and in the nested app. After the combined build, use `python3 tests/ranking_browser.py` and run `ATIP_POPULARITY_DIST=../../dist/atippopularity python3 tests/browser.py` from the nested directory with Playwright and Chromium installed.

## Use online with GitHub Pages

Open [Settings → Pages](https://github.com/jsdyer/atip/settings/pages), select **GitHub Actions** as the source, then go to [Actions](https://github.com/jsdyer/atip/actions/workflows/pages.yml) and run **Publish ATIP Explorer to GitHub Pages** on `main`.

The workflow downloads the current official CSV, builds the static app, and publishes the generated site and dataset to GitHub Pages. Visitors only need a browser.

### Automatic daily data refresh

- **Scheduled refresh:** Every day at **10:23 UTC** (2:23 a.m. PST / 3:23 a.m. PDT in Vancouver) via the GitHub Actions `schedule` trigger. GitHub runs scheduled workflows on a best-effort basis; the exact start time may vary.
- **Manual refresh:** Open [Publish ATIP Explorer to GitHub Pages](https://github.com/jsdyer/atip/actions/workflows/pages.yml) and select **Run workflow** on `main`.
- **Code-triggered refresh:** Pushes affecting `web/**`, `scripts/build.py`, or `.github/workflows/pages.yml` also rebuild and redeploy the site.
- **If a refresh fails:** The deployment job will not run, so the last successful published snapshot remains available.

### Where the data is stored

The raw `ati-all.csv` is downloaded temporarily during the GitHub Actions build; it is **not committed to this source repository**. The build converts it into compressed JSON shards under `dist/data/`, and publishes those files as part of the **GitHub Pages deployment artifact**. They are publicly served from `https://coolcode.ca/atip/data/` and downloaded by each visitor's browser for local, instant searching.

Changing a search or filter clears the previous page and pauses CSV export until the new results arrive. Saved summaries remain available if the search index fails to load. To exercise this behaviour, install Python Playwright and Chromium and run `python3 tests/search_browser.py`.

The coverage panel shows the completion years and the UTC date when this search snapshot was generated. The [published manifest](https://coolcode.ca/atip/data/manifest.json) gives the full timestamp, record count, coverage, source CSV SHA-256 and shard filenames.

## Build or refresh

Use Python 3 and a recent browser with Web Workers and `DecompressionStream`. The runtime is static HTML, CSS, and JavaScript. The build converts the CSV to compressed data files and copies the app into `dist/`.

```sh
curl -fL 'https://open.canada.ca/data/dataset/0797e893-751e-4695-8229-a5066e4fe43c/resource/19383ca2-b01a-487d-88f7-e1ffbc7d39c2/download/ati-all.csv' -o ati-all.csv
python3 scripts/build.py ati-all.csv
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open http://127.0.0.1:8080. To reproduce a specific snapshot, pass its local CSV to the build command. The government download can change as institutions post more summaries. The raw CSV and generated directory are ignored by Git. To self-host, publish the contents of `dist/` to a static web host, including every file in `dist/data/`.

On first load the browser downloads the compressed bilingual snapshot (about 25 MiB for this edition). The search worker processes the snapshot locally. Typing, saved items, and draft text stay in the browser. Copies and new requests are submitted separately using the official forms or institutional contacts.

The dataset excludes certain requests involving personal or third-party proprietary information, and some federal institutions publish summaries separately. A zero-result search only covers this snapshot. Provincial and municipal systems have their own sources.

- [Government of Canada dataset and data dictionary](https://open.canada.ca/data/dataset/0797e893-751e-4695-8229-a5066e4fe43c)
- [Official completed request search and copy form](https://search.open.canada.ca/ati/)
- [Federal ATIP coordinators](https://www.tbs-sct.canada.ca/ap/atip-aiprp/coord-eng.asp)
- [Make a new federal request](https://www.canada.ca/en/treasury-board-secretariat/services/access-information-privacy/access-information/request-information/make-request.html)

Source data published by the Treasury Board of Canada Secretariat. Contains information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada/).


<!-- coolcode:guide -->
Choose **Most requested again** and expand a count to see monthly copy requests. Compare two packages on the Popularity Index calendars. One person can request several copies. To track your own requests, save a summary and choose **Log a request** under **Saved records**. Use **Outstanding CSV** for packages still due. Summary exports omit private log fields.
<!-- /coolcode:guide -->

## Reading a casefile and requesting a copy

Open the [Toronto weather station review](https://coolcode.ca/atip/#q=A-2026-00028&institution=ec&year=2026&record=ec%2C2026%2C8%2CA-2026-00028) or [Library and Archives Canada retention request](https://coolcode.ca/atip/#q=A-2023-02381&institution=lac-bac&year=2023&record=lac-bac%2C2023%2C8%2CA-2023-02381) to see independent Disclosure Atlas analysis alongside the federal summary. Add a case in `atlasCases` in `web/app.js` using the institution code, completion year, month and file number from the snapshot. Verify the link against the published casefile. Commentary stays out of official text, exports, citations and drafts.

In **Request a copy**, expand **What if the office no longer has the package?** for questions about the institution’s retention schedule and the original records. The summary date alone cannot determine availability. See the [Access to Information Manual, section 17.5](https://www.canada.ca/en/treasury-board-secretariat/services/access-information-privacy/access-information/access-information-manual.html#cha17-5).

## Tracking previously requested copies

1. Save a result and open **Saved records**. Older bookmarks start as **Untracked**. Neither saving a result nor opening a draft records a submission.
2. After requesting the copy through the institution, choose **Log a request**. Enter the date you actually requested it, an optional follow-up date and the institution’s reference. The original request number and the reference for your own copy are separate.
3. When a package arrives, choose **Edit copy request → Package received**, enter the date and optionally type one filename per line. No files are selected or uploaded. **Closed without package** records a different outcome. Days waiting count local calendar days from the request date. No statutory deadline is inferred.
4. Filter saved records by institution and status. **Outstanding CSV** lists requests still awaiting a package, grouped by institution code with the oldest requests first. **Full log CSV** also includes received and closed requests. Both files use the selected saved institution across statuses, independent of the public search filters. The separate summaries CSV uses just the displayed rows and excludes private log fields.

The log is private to this browser profile. It stays unencrypted in the saved summaries, accessible to people using this profile and scripts on the same site. Use filenames only and avoid identifying details. The two log CSV files also contain these fields. Official links, citations and drafts omit them. No requests or reminders are sent. **Delete entry** removes the log and keeps the summary. Removing a tracked summary asks for confirmation and removes both. If storage is blocked, full or changed in another tab, edits remain in this tab only and a warning explains the need to export before leaving.

For local checks run `node --test tests/*.test.mjs`, `python3 -m unittest discover -s tests -v` and `python3 tests/search_browser.py` with Python Playwright and Chromium installed. Use `CHROMIUM_PATH` to select an existing Chromium binary. The browser test works with a controlled search worker, including when the public snapshot is unavailable.

## Saved preference compatibility

Saved requests now use coolcode:atip:saved-v1. The first successful storage write copies the previous atip-saved-v1 value before removing its old key; a failed write leaves the saved requests available under the original key.

<!-- schedule-reliability -->
## Schedule reliability

GitHub Actions schedules refreshes through [pages.yml](.github/workflows/pages.yml) and [refresh-popularity.yml](.github/workflows/refresh-popularity.yml). GitHub can disable public schedules after 60 days of inactivity. The weekly [schedule guard](.github/workflows/schedule-guard.yml) asks GitHub to keep the listed workflows and the guard itself enabled. It can restore workflows disabled for inactivity, respects manual disables and never collects data.

The [CoolCode VPS watchdog](https://github.com/jsdyer/jsdyer.github.io/tree/main/services/refresh-watchdog) checks the central registry every five minutes. With GitHub App access, it can request an overdue run through GitHub Actions after a grace period. A dispatch alone does not confirm publication. Compare the [run history](https://github.com/jsdyer/atip/actions) with the [published freshness data](https://coolcode.ca/atip/data/manifest.json).
<!-- /schedule-reliability -->

## Search metadata

The build emits a descriptive page title, canonical URL, social preview metadata and
static `WebApplication` JSON-LD for the free browser tool. The visible application
name stays unchanged. Edit the search title in `web/index.html`; application details
come from `tool.json`. No ratings or reviews are invented.

Dataset JSON-LD and the visible download section use the generated manifest for record counts, coverage and compressed JSON downloads. `dateCreated` is the snapshot preparation timestamp. The upstream CSV does not supply a reliable last-modified date here, so we do not invent `dateModified`.

[Guide: find previously released federal ATIP records](https://coolcode.ca/field-notes/finding-released-atip-records/).
