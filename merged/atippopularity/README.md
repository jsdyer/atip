# ATIP Popularity Index

<!-- coolcode:guide -->
Pick Halifax or ransomware to see which federal records people asked to read again. Open a title to read the original request summary and see how many copies people requested each month. Select **Compare** on two records for side-by-side calendars. One person can make multiple requests.
<!-- /coolcode:guide -->

A browser-only search and ranking tool for the Treasury Board of Canada Secretariat's [ATI informal requests per summary](https://open.canada.ca/data/en/dataset/2916fad5-ebcc-4c86-b0f3-4f619b29f412/resource/e664cf3d-6cb7-4aaa-adfa-e459c2552e3e) dataset. Published at <https://coolcode.ca/atip/atippopularity/> when GitHub Pages deployment succeeds.

Search titles, request references and institutions, select a period, see package counts and follow links to the government summary or the CoolCode ATIP Explorer. The reporting periods are the months when copies of completed records were requested. They are distinct from the dates those records were first released. The counts do not identify distinct requesters and only represent the informal-request channel covered by the published resource. Untabulated periods and packages are unavailable.

## Explore the rankings

The [illustrated comparison](https://coolcode.ca/atip/atippopularity/request-patterns/) works without JavaScript. Its numbers stay tied to the October 7, 2026 source edition. The main explorer opens with one ranked list. Try [ransomware](https://coolcode.ca/atip/atippopularity/#q=ransomware), [records requested across many months](https://coolcode.ca/atip/atippopularity/#sort=months), or [the Port Hope tree plan](https://coolcode.ca/atip/atippopularity/#record=3c1be26542a25dbff394488d5d1d5368). Open a title for the government summary and monthly totals. Select a month to see the whole archive for that month. The browser Back button restores your previous view.

Choose **Compare** on two records for calendars. Your first choice follows you across topics, institutions and result pages. Both calendars use the same dates. Narrowing the dates can remove a selection with no count in that range. Share the current address to preserve your filters, page, pair or open summary. Linked queries use the latest published data and can change as Treasury Board revises counts.

Search covers identifiers, references, bilingual summaries, institution names and short editorial titles. Add titles to `web/titles.json` by stable package identifier after checking the full summary. Missing titles fall back to an excerpt. Edit the topic buttons in `web/index.html` to change suggestions. The search accepts other terms directly. Each page shows ten results. Bars use the largest matching score across all pages as their reference. Dates in the latest-first ranking appear without bars.

- **Most requests overall** sums counts in the selected months.
- **Most months with requests** counts months with a positive published figure. They need not be consecutive.
- **Most in one month** uses the largest count for any one month. The first month at that high appears beside the count.
- **Latest reports first** sorts by the last row, which can include an explicit zero.
- The share calculation always takes the ten largest totals among the filtered matches, or all matches when fewer than ten qualify. A package with one request contributes to the single-request count only if its selected total equals one.
- A dash means no package count was tabulated. Months before or after the selected range are blank. A reported zero has its own outlined cell. Both calendars use the same fixed colour bands with exact counts printed. Opening a summary shows the full available history, including months outside the comparison.

## Build

```sh
python3 scripts/build.py
python3 -m http.server -d dist 8080
```

Use `python3 scripts/build.py --csv /path/to/ati-informal-requests-analytics.csv` to build from a saved official file. The importer groups one count per package identifier and month, removes exact count duplicates, validates results and creates compressed shards in `dist/data/`. The browser loads the published snapshot and searches in a Web Worker. No data entries are created if the upstream CSV cannot be fetched or validated.

Run `python3 -m unittest discover -s tests` and `node --test tests/*.test.mjs`. With a full build and Playwright for Python installed, run `python3 tests/browser.py` for phone, desktop, deep-link and no-script checks. Set `CHROMIUM` to a local browser executable if needed.

To reproduce the dated example from a saved copy of the December 4, 2026 published data folder, run `python3 scripts/capture_example.py /path/to/data` and compare the output with `web/examples.json`. That file contains the reviewed monthly values and archive totals used in the permanent guide. For a different example, change the identifiers and short editorial labels in the capture script, inspect the counts against the source, update the saved example, guide text, tests and linked facts together, and preserve the dated example if links still cite it. The everyday build keeps this example separate from the automatically updated rankings.

Push changes to web or build files on main for the standard Pages deployment. The builder publishes a sitemap with the canonical explorer and worked example. Verify both URLs and the selected record links after deployment.

The daily refresh retains validated data under `snapshot/`. The parent build publishes the complete app at `/atip/atippopularity/` and joins verified copy counts to the original ATIP Explorer search. A failed build keeps the last successful published snapshot.

Contains information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada).

<!-- schedule-reliability -->
## Schedule reliability

GitHub Actions schedules refreshes through [refresh-popularity.yml](../../.github/workflows/refresh-popularity.yml) and publishes through [pages.yml](../../.github/workflows/pages.yml). GitHub can disable public schedules after 60 days of inactivity. The weekly [schedule guard](../../.github/workflows/schedule-guard.yml) asks GitHub to keep the listed workflows and the guard itself enabled. It can restore workflows disabled for inactivity, respects manual disables and never collects data.

The [CoolCode VPS watchdog](https://github.com/jsdyer/jsdyer.github.io/tree/main/services/refresh-watchdog) checks the central registry every five minutes. With GitHub App access, it can request an overdue run through GitHub Actions after a grace period. A dispatch alone does not confirm publication. Compare the [run history](https://github.com/jsdyer/atip/actions) with the [published freshness data](https://coolcode.ca/atip/atippopularity/data/manifest.json).
<!-- /schedule-reliability -->
