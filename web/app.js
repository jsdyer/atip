import { localDay, elapsed, statuses, validate, tracked, logCSV } from "./copy-log.mjs";
import { readMigrated } from "./storage.mjs";
import { openDraft, draftExisting } from "./draft.js";
import { evidence, evidenceLabel } from "./formats.mjs";
import { summariesCSV } from "./export.mjs";

const $ = id => document.getElementById(id);
const query = $("query");
$("coverage").open = window.matchMedia("(min-width: 651px)").matches;
const filterIds = ["institution", "year", "disposition", "language", "format", "fromYear", "toYear", "releasedOnly"];
const pageSize = 15;
const dates = new Intl.DateTimeFormat("en-CA", { month: "short", year: "numeric", timeZone: "UTC" });
const number = new Intl.NumberFormat("en-CA");
const outcomes = {
  DA: "All disclosed", DP: "Disclosed in part", EC: "All excluded",
  EX: "All exempted", NE: "No records exist"
};
const starterSearches = ["Shag Harbour", "real-time rail", "interchange fees", "data breach", "legacy systems"];
const topics = [
  [/shag|uap|ufo|unidentified|ovni|astronom/i, ["Shag Harbour", "unidentified flying object", "unidentified aerial phenomena", "Project Magnet", "OVNI"]],
  [/rail|interchange|payments?|konek/i, ["real-time rail", "Paiements Canada", "instant payments", "interchange fees", "frais d’interchange"]],
  [/cyber|privacy|breach|incident|intrusion/i, ["privacy breach", "security incident", "unauthorized access", "cyber incident", "atteinte à la vie privée"]],
  [/legacy|mainframe|moderniz|technology/i, ["legacy systems", "mainframe", "IT modernization", "technical debt", "systèmes patrimoniaux"]]
];

const savedKey = "coolcode:atip:saved-v1";
let priorSaved = null, storageBlocked = false, editing;
let saved = readSaved();
let showingSaved = false;
let page = 1;
let latestRequest = 0;
let timer;
let activeRecord;
let worker;
let hasLoaded = false;
let unavailable = "";
let initialFilters = new URLSearchParams(location.hash.slice(1));
let pendingRecord = initialFilters.get("record");
let results = { rows: [], total: 0, suggestions: [] };
let institutionTitles = new Map();
let snapshotDate = '';
let copyMonths = [];

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(label, action, className = "ghost") {
  const node = element("button", label, className);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

function officialLink(label, url) {
  const link = element("a", label);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function dateLabel(year, month) {
  if (!year || !month) return String(year || "");
  return dates.format(new Date(Date.UTC(year, month - 1, 1)));
}

function recordKey(row) {
  return [row.owner_org, row.year, row.month, row.request_number].join(",");
}

// Use the complete Explorer key. Institutions can issue the same file number.
const atlasCases = new Map([
  ["ec,2026,8,A-2026-00028", {
    slug: "toronto-weather-stations", title: "What did the Toronto weather station review find?"
  }],
  ["lac-bac,2023,8,A-2023-02381", {
    slug: "atip-retention", title: "Can you still get an old ATIP release?"
  }]
]);

function institutionName(row) {
  return (row.owner_org_title || row.owner_org || "").split("|")[0].trim();
}

function rowSummary(row) {
  return ($("language").value === "fr" ? row.summary_fr : row.summary_en) || row.summary_en || row.summary_fr || "";
}

function govUrl(row) {
  return "https://search.open.canada.ca/ati/record/" +
    [row.owner_org, row.year, row.month, row.request_number].map(encodeURIComponent).join(",");
}

function govSearchUrl(value) {
  const url = new URL("https://search.open.canada.ca/ati/");
  url.searchParams.set("search_text", value);
  return url.href;
}

function draftRecord(row) {
  return {
    id: recordKey(row), number: row.request_number, org: institutionName(row),
    year: row.year, month: row.month, en: row.summary_en, fr: row.summary_fr, url: govUrl(row),
    disposition: row.disposition, pages: row.pages, slug: row.owner_org, fileKind: evidence(row)
  };
}

function hasRelease(row) {
  return row.disposition === "DA" || row.disposition === "DP";
}

function metadata(row) {
  const pages = row.pages === "" || row.pages == null ? "" : `${number.format(row.pages)} ${Number(row.pages) === 1 ? "page" : "pages"}`;
  return [dateLabel(row.year, row.month), outcomes[row.disposition] || row.disposition, pages].filter(Boolean).join(" · ");
}

function appendHighlighted(node, text) {
  const terms = (query.value.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter(s => s.length > 1).slice(0, 14);
  if (!terms.length) { node.textContent = text; return; }
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])(${terms.join("|")})`, "giu");
  let offset = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index + match[1].length;
    node.append(document.createTextNode(text.slice(offset, start)), element("mark", match[2]));
    offset = start + match[2].length;
  }
  node.append(document.createTextNode(text.slice(offset)));
}

function excerpt(row) {
  const text = rowSummary(row).replace(/\s+/g, " ").trim();
  if (text.length <= 430) return text;
  const terms = (query.value.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter(s => s.length > 2);
  const lower = text.toLowerCase();
  const found = terms.map(t => lower.indexOf(t)).filter(i => i >= 0);
  const start = found.length && Math.min(...found) > 340 ? Math.min(...found) - 60 : 0;
  return `${start ? "…" : ""}${text.slice(start, start + 430)}${start + 430 < text.length ? "…" : ""}`;
}

function readSaved() {
  try {
    const text = readMigrated(localStorage, savedKey, "atip-saved-v1");
    priorSaved = text;
    const stored = JSON.parse(text || "[]");
    if (!Array.isArray(stored) || !stored.every(x => x && typeof x.request_number === "string")) throw new Error();
    return stored;
  } catch {
    storageBlocked = true;
    $("save-status").textContent = "Saved records could not be read. Changes will last in this tab only.";
    return [];
  }
}

function persistSaved() {
  try {
    if (storageBlocked || localStorage.getItem(savedKey) !== priorSaved) throw new Error();
    const json = JSON.stringify(saved);
    localStorage.setItem(savedKey, json);
    priorSaved = json;
  } catch {
    storageBlocked = true;
    $("save-status").textContent = "Storage unavailable or changed in another tab. Edits are in this tab only. Export before leaving. Earlier stored entries are unchanged.";
  }
}

function copyFields() {
  const waiting = $("copy-status").value === "waiting";
  $("completion").hidden = waiting;
  $("copy-finished").disabled = waiting;
  $("copy-finished").required = !waiting;
  $("completion-label").textContent = $("copy-status").value === "received" ? "Received on" : "Closed on";
}

function logEditor(row) {
  editing = row;
  const item = row.copyLog;
  $("log-form").reset();
  $("log-heading").textContent = item ? "Edit copy request" : "Log a request";
  $("log-record").textContent = institutionName(row) + " · " + row.request_number;
  $("log-error").textContent = "";
  $("log-remove").hidden = !item;
  $("copy-status").value = item?.status || "waiting";
  for (const key of ["requested","followed","finished","reference","files"]) {
    const input = $("copy-" + key);
    input.value = item?.[key] || "";
    if (input.type === "date") input.max = localDay();
  }
  copyFields();
  $("log-dialog").showModal();
}

function finishEdit(entry) {
  if (entry) editing.copyLog = entry;
  else delete editing.copyLog;
  persistSaved();
  $("log-dialog").close();
  renderResults();
  const edits = document.querySelectorAll("[data-edit-key]");
  const edited = [...edits].find(node => node.dataset.editKey === recordKey(editing));
  (edited || $("log-status")).focus();
  if (!storageBlocked) $("save-status").textContent = entry ?
    "Copy log updated in this browser. No request sent." : "Log entry removed. The saved summary is still available.";
  editing = null;
}

function copyPanel(row) {
  const panel = element("div", undefined, "copy-panel");
  const item = row.copyLog;
  if (item) {
    const elapsedDays = elapsed(item.requested, item.finished || localDay());
    const label = item.status === 'waiting' ? 'days waiting' : 'days elapsed';
    const status = element("strong", statuses[item.status], "log-pill " + item.status);
    panel.append(status);
    if (elapsedDays >= 0) panel.append(' · ' + elapsedDays + ' ' + (elapsedDays === 1 ? label.replace('days','day') : label));
    const fields = element('dl');
    for (const [name,value] of [['Requested',item.requested],['Last follow-up',item.followed],
      [item.status === 'received' ? 'Received' : 'Closed',item.finished],['Reference',item.reference],['Files',item.files]]) {
      if (value) fields.append(element('dt',name),element('dd',value));
    }
    panel.append(fields);
  }
  const edit = button(item ? "Edit copy request" : "Log a request", () => logEditor(row), "secondary");
  edit.dataset.editKey = recordKey(row);
  edit.setAttribute('aria-label',edit.textContent+' · '+row.request_number);
  panel.append(edit);
  return panel;
}

function savedResults() {
  const org = $("log-org");
  const code = org.value;
  const institutions = new Map(saved.map(row => [row.owner_org,institutionName(row)]));
  org.replaceChildren(new Option("All institutions",""));
  for (const [key, title] of [...institutions].sort((a,b) => a[1].localeCompare(b[1]))) {
    if (key) option(org, key, title);
  }
  if (institutions.has(code)) org.value = code;
  const status = $("log-status").value;
  const scoped = saved.filter(row => !org.value || row.owner_org === org.value);
  const logs = tracked(scoped);
  const outstanding = logs.filter(row => row.copyLog.status === "waiting").length;
  $("log-totals").textContent = outstanding + " awaiting a package · " +
    logs.filter(row => row.copyLog.status === "received").length + " received · " +
    logs.filter(row => row.copyLog.status === "closed").length + " closed · " + (scoped.length - logs.length) + " untracked";
  $("export-waiting").disabled = !outstanding;
  $("export-log").disabled = !logs.length;
  return status && status !== "untracked" ? tracked(scoped, "", status) :
    scoped.filter(row => !status || !row.copyLog).reverse();
}

function downloadCSV(csv, name) {
  const href = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'}));
  Object.assign(document.createElement('a'), {href,download:name}).click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

$("copy-status").onchange = copyFields;
$("log-form").onsubmit = event => {
  event.preventDefault();
  const item = Object.fromEntries(["status","requested","followed","finished","reference","files"].map(key => {
    const input = $("copy-" + key);
    return [key, input.disabled ? "" : input.value.trim()];
  }));
  const message = validate(item);
  if (message) $("log-error").textContent = message;
  else finishEdit(item);
};
$("log-cancel").onclick = () => $("log-dialog").close();
$("log-dialog").onclose = () => {
  $("log-form").reset();
  editing = null;
};
$("log-remove").onclick = () => {
  if (confirm("Delete this copy log entry and keep the saved summary?")) finishEdit(null);
};
$("back-search").onclick = () => setSavedView(false);
$("log-org").onchange = $("log-status").onchange = renderResults;
for (const [id, status] of [["export-log",""],["export-waiting","waiting"]]) {
  $(id).onclick = () => {
    const items = tracked(saved,$("log-org").value,status);
    if (items.length) downloadCSV(logCSV(items),status ? 'atip-outstanding.csv' : 'atip-copy-log.csv');
  };
}

function updateSavedCount() {
  $("saved-count").textContent = number.format(saved.length);
  $("saved").setAttribute("aria-pressed", String(showingSaved));
}

function toggleSaved(row) {
  const key = recordKey(row);
  const exists = saved.find(item => recordKey(item) === key);
  if (exists?.copyLog && !confirm("Remove this saved summary and permanently delete its copy log entry?")) return true;
  if (!storageBlocked) $("save-status").textContent = "";
  // An open summary or old search result can outlive its deleted log entry.
  // Save a fresh public copy so a later bookmark never restores private details.
  const clean = {...row};
  delete clean.copyLog;
  // A later edition can have different month indexes or corrected counts.
  delete clean.repeat;
  saved = exists ? saved.filter(item => recordKey(item) !== key) : [...saved, clean];
  persistSaved();
  updateSavedCount();
  if (showingSaved) renderResults();
  for (const control of document.querySelectorAll("[data-save-key]")) {
    if (control.dataset.saveKey === key) {
      control.textContent = exists ? "Save" : "Saved ✓";
      control.setAttribute("aria-pressed", String(!exists));
    }
  }
  return !exists;
}

function renderSaveButton(row) {
  const isSaved = () => saved.some(item => recordKey(item) === recordKey(row));
  const save = button(isSaved() ? "Saved ✓" : "Save", () => {
    const checked = toggleSaved(row);
    save.textContent = checked ? "Saved ✓" : "Save";
    save.setAttribute("aria-pressed", String(checked));
  });
  save.dataset.saveKey = recordKey(row);
  save.setAttribute("aria-pressed", String(isSaved()));
  save.setAttribute("aria-label", `Save ${row.request_number || "this record"}`);
  return save;
}

function copyHistory([uid, total, series]) {
  const panel = element("details", undefined, "copy-history");
  const periods = series.length / 2;
  panel.append(element("summary", `${number.format(total)} copy request${total === 1 ? "" : "s"} · ${periods} month${periods === 1 ? "" : "s"} reported`));
  const list = element("ul");
  for (let i = 0; i < series.length; i += 2) {
    const date = copyMonths[series[i]];
    const [year, month] = date.split("-").map(Number);
    const item = element("li");
    const link = element("a", dateLabel(year, month));
    link.href = "./atippopularity/#" + new URLSearchParams({ from: date, to: date });
    link.title = "Explore all packages that month";
    item.append(link, element("strong", number.format(series[i + 1])));
    list.append(item);
  }
  const link = element("a", "Open this package in the ATIP Popularity Index");
  link.href = "./atippopularity/#" + new URLSearchParams({ record: uid });
  panel.append(element("p", "One person can request several copies. Only months with published counts appear here."), list, link);
  return panel;
}

function renderRecord(row) {
  const card = element("article", undefined, "result-card");
  const header = element("div", undefined, "card-top");
  const heading = element("div");
  heading.append(element("div", institutionName(row), "org"), element("span", row.request_number || "No request number", "record-id"));
  header.append(heading, renderSaveButton(row));
  const body = element("p", undefined, "card-copy");
  appendHighlighted(body, excerpt(row));
  const footer = element("div", undefined, "card-bottom");
  const actions = element("div", undefined, "card-actions");
  actions.append(button("Open summary", () => openRecord(row), "secondary"));
  if (hasRelease(row)) actions.append(button("Request a copy", () => draftExisting(draftRecord(row))));
  footer.append(element("div", metadata(row), "metadata"), actions);
  card.append(header, body);
  const kind = evidence(row);
  if (kind) {
    const note = element("p", undefined, "file-evidence " + kind);
    note.append(element("strong", evidenceLabel(row)));
    if (kind !== "mention") {
      const comment = $("language").value === "fr" ? row.comments_fr : row.comments_en;
      note.append((comment || row.comments_en || row.comments_fr).trim());
    }
    card.append(note);
  }
  if (row.repeat && copyMonths.length) card.append(copyHistory(row.repeat));
  card.append(footer);
  if (showingSaved) card.append(copyPanel(row));
  return card;
}

function selectedOrganization() {
  const institution = $("institution");
  return institution.value ? institution.selectedOptions[0]?.textContent || "" : "";
}

function startDraft(row) {
  const search = query.value.trim().replace(/^"|"$/g, "");
  const topic = row && (!search || search === row.request_number)
    ? rowSummary(row).replace(/\s+/g, " ").trim().slice(0, 180)
    : search;
  openDraft({ topic, organization: row ? institutionName(row) : selectedOrganization(), reference: row ? draftRecord(row) : "" });
}

async function copyCitation(row) {
  const citation = `${institutionName(row)}, completed ATI request ${row.request_number}, ${dateLabel(row.year, row.month)} (${metadata(row).split(" · ").slice(1).join(", ")}). Open Government Portal: ${govUrl(row)}`;
  try { await navigator.clipboard.writeText(citation); $("record-status").textContent = "Citation copied."; }
  catch { $("record-status").textContent = citation; }
}

function openRecord(row) {
  activeRecord = row;
  $("record-org").textContent = institutionName(row);
  $("record-heading").textContent = row.request_number || "Request summary";
  $("record-meta").textContent = metadata(row);
  $("record-status").textContent = "";
  const english = element("p");
  appendHighlighted(english, row.summary_en || "No English summary supplied.");
  const french = element("p");
  appendHighlighted(french, row.summary_fr || "No French summary supplied.");
  const blocks = $("language").value === "fr"
    ? [element("h3", "Résumé officiel"), french, element("h3", "Official summary"), english]
    : [element("h3", "Official summary"), english, element("h3", "Résumé officiel"), french];
  if (row.repeat && copyMonths.length) blocks.unshift(copyHistory(row.repeat));
  if (evidence(row)) blocks.push(element("strong", evidenceLabel(row)));
  if (row.comments_en) blocks.push(element("h3", "Dataset comment"), element("p", row.comments_en));
  if (row.comments_fr) blocks.push(element("h3", "Commentaire"), element("p", row.comments_fr));
  if (row.umd_number) blocks.push(element("p", `Dataset reference: ${row.umd_number}`, "muted"));
  const note = hasRelease(row)
    ? "This is the published request summary. Use the options below to get the released documents."
    : "This is the published request summary. The institution lists no released package for this entry.";
  const article = atlasCases.get(recordKey(row));
  if (article) {
    const analysis = element("aside", undefined, "atlas-case");
    const link = element("a", article.title);
    link.href = "https://coolcode.ca/disclosureatlas/records/" + article.slug + "/";
    analysis.append(element("strong", "CoolCode analysis · Disclosure Atlas"), link);
    blocks.unshift(analysis);
  }
  $("record-text").replaceChildren(element("p", note, "muted"), ...blocks);
  const showDraft = action => { $("record-dialog").close(); action(); };
  $("record-actions").replaceChildren(
    button("Draft a follow-up", () => showDraft(() => startDraft(row)), hasRelease(row) ? "secondary" : "primary"),
    renderSaveButton(row),
    button("Copy citation", () => copyCitation(row)),
    button("Copy explorer link", async () => {
      const url = new URL(location.href);
      url.hash = new URLSearchParams({ q: row.request_number, institution: row.owner_org, year: row.year, record: recordKey(row) }).toString();
      try { await navigator.clipboard.writeText(url.href); $("record-status").textContent = "Explorer link copied."; }
      catch { $("record-status").textContent = url.href; }
    })
  );
  if (hasRelease(row)) {
    $("record-actions").prepend(button("Request a copy", () => showDraft(() => draftExisting(draftRecord(row))), "primary"));
    // Only offer a direct archive page when the official comment names this exact request.
    if (row.owner_org === "lac-bac" && /^A-\d{4}-\d+$/.test(row.request_number)) {
      const url = "https://telechargerdemandesaicompletees-downloadcompletedatirequests.bac-lac.gc.ca/eng/search/details/" + row.request_number;
      if ((row.comments_en || "").split(/\s+/).includes(url)) {
        $("record-actions").prepend(officialLink("Open the archive’s release package ↗", url));
      }
    }
  } else {
    $("record-actions").append(officialLink("Check the government listing ↗", govSearchUrl(row.request_number)));
  }
  $("record-dialog").showModal();
}

function renderSuggestions(extra = []) {
  const current = query.value.trim().toLowerCase().replaceAll('"', "");
  const topic = topics.find(([test]) => test.test(current));
  const candidates = current ? [...(topic?.[1] || []), ...extra] : starterSearches;
  const options = [...new Map(candidates.map(item => [item.toLowerCase(), item])).values()]
    .filter(item => item.toLowerCase() !== current).slice(0, 7);
  $("suggestions").replaceChildren();
  if (!options.length) return;
  $("suggestions").append(element("span", current ? "Try also" : "Try a search", "suggest-label"));
  for (const option of options) {
    $("suggestions").append(button(option, () => {
      query.value = option;
      showSearchResults();
    }, "chip"));
  }
}

function renderResults() {
  $("copy-log").hidden = !showingSaved || !saved.length;
  const items = showingSaved ? savedResults() : results.rows;
  $("export-summaries").disabled = !items.length;
  $("format-help").hidden = !$("format").value || showingSaved;
  $("export-summaries").textContent = showingSaved ? "Export shown summaries CSV" :
    results.canExport ? `Export all ${number.format(results.total)} matches CSV` : "Export this page CSV";
  $("result-kicker").textContent = showingSaved ? "RESEARCH SHORTLIST" : "COMPLETED REQUESTS";
  $("result-title").textContent = showingSaved ? "Saved records" : (query.value.trim() ? "Search results" : "Browse the archive");
  $("sort-label").hidden = showingSaved;
  const ranked = !showingSaved && $("sort").value === "copies" && copyMonths.length > 0;
  $("copy-coverage").hidden = !ranked;
  if (ranked) {
    $("result-title").textContent = "Most requested again";
    $("copy-matches").textContent = `${number.format(results.withCounts || 0)} of ${number.format(results.total)} summaries have copy counts.`;
  }
  const facets = $("institution-facets");
  facets.replaceChildren();
  if (!showingSaved && query.value.trim() && !$("institution").value && results.facets?.institutions?.length) {
    facets.append(element("span", "Matching institutions", "suggest-label"));
    for (const [slug, count] of results.facets.institutions.slice(0, 6)) {
      const title = institutionTitles.get(slug) || slug;
      facets.append(button(`${title} (${number.format(count)})`, () => {
        $("institution").value = slug;
        scheduleSearch();
      }, "chip"));
    }
  }
  if (showingSaved) {
    $("count").textContent = `${number.format(items.length)} of ${number.format(saved.length)} saved records shown`;
  } else {
    const total = number.format(results.total);
    $("count").textContent = `${total} ${results.total === 1 ? "match" : "matches"}${results.ms == null ? "" : ` · ${Math.round(results.ms)} ms search`}`;
  }
  const fragment = document.createDocumentFragment();
  for (const row of items) fragment.append(renderRecord(row));
  if (!items.length) {
    const empty = element("div", undefined, "empty");
    if (showingSaved && saved.length) {
      empty.append(element("h3", "No matching saved records"), button("Show all saved records", () => {
        $("log-org").value = $("log-status").value = "";
        renderResults();
        $("log-status").focus();
      }, "secondary"));
    } else if (showingSaved) {
      empty.append(element("h3", "Start a shortlist"), element("p", "Save a result to keep its summary and request number here."), button("Back to search", () => setSavedView(false), "secondary"));
    } else {
      empty.append(element("h3", "No matches in this snapshot"));
      empty.append(element("p", "Try a shorter phrase, an alternate spelling, a French term, or fewer filters. If you still need the records, use your search as the starting point for a new request."));
      empty.append(button("Draft a request from this search", () => startDraft(), "primary"), " ", officialLink("Check the live portal ↗", govSearchUrl(query.value.trim())));
    }
    fragment.append(empty);
  }
  $("result-list").replaceChildren(fragment);
  const pages = Math.ceil(results.total / pageSize);
  $("pagination").hidden = showingSaved || pages < 2;
  $("page-info").textContent = `Page ${number.format(page)} of ${number.format(pages)}`;
  $("previous").disabled = page <= 1;
  $("next").disabled = page >= pages;
}

function setSavedView(value) {
  showingSaved = value;
  updateSavedCount();
  if (showingSaved) {
    $("log-org").value = $("log-status").value = "";
    renderResults();
  } else scheduleSearch();
  $("result-title").focus({preventScroll:true});
  $("result-title").scrollIntoView({block:"start"});
}

function serializeSearch() {
  const params = new URLSearchParams();
  if (query.value.trim()) params.set("q", query.value.trim());
  for (const id of [...filterIds, "sort"]) {
    if ($(id).value && $(id).value !== "relevance") params.set(id, $(id).value);
  }
  const hash = params.toString();
  history.replaceState(null, "", hash ? `#${hash}` : location.pathname + location.search);
}

// Keep the first results close to the filters. Leave the collection open
// when following one of its links so another request is easy to choose.
function fitExamples() {
  const examples = document.querySelector(".finds");
  if (examples && !pendingRecord) {
    examples.open = $("sort").value !== "copies" && !query.value.trim() && filterIds.every(id => !$(id).value);
  }
}

function sendSearch() {
  $("format-help").hidden = !$("format").value || showingSaved;
  if (showingSaved || !worker) return;
  const filters = Object.fromEntries(filterIds.map(id => [id, $(id).value]));
  if (filters.fromYear && filters.toYear && Number(filters.fromYear) > Number(filters.toYear)) {
    results = { rows: [], total: 0, suggestions: [] };
    renderResults();
    $("count").textContent = "Choose a start year that is no later than the end year.";
    $("result-list").replaceChildren();
    return;
  }
  $("count").textContent = hasLoaded ? "Searching…" : "Loading the searchable snapshot…";
  worker.postMessage({ type: "search", id: ++latestRequest, query: query.value.trim(), filters, sort: $("sort").value, page, limit: pageSize });
}

function showSearchResults() {
  scheduleSearch();
  const heading = $("result-title");
  heading.textContent = query.value.trim() ? "Search results" : "Browse the archive";
  heading.focus({preventScroll: true});
  heading.scrollIntoView({block: "start"});
}

// Invalidate the old page synchronously. Otherwise a quick click can export
// the previous query under the new search heading or page number.
function clearSearchPage() {
  $("copy-log").hidden = true;
  $("copy-coverage").hidden = true;
  if (!storageBlocked) $("save-status").textContent = "";
  results = {rows: [], total: 0, suggestions: []};
  $("result-kicker").textContent = "COMPLETED REQUESTS";
  $("result-title").textContent = query.value.trim() ? "Search results" : "Browse the archive";
  $("sort-label").hidden = false;
  $("export-summaries").disabled = true;
  $("export-summaries").textContent = "Export this page CSV";
  $("pagination").hidden = true;
  $("institution-facets").replaceChildren();
  $("result-list").replaceChildren();
}

function scheduleSearch(keepPage = false) {
  clearTimeout(timer);
  if (!keepPage) page = 1;
  showingSaved = false;
  updateSavedCount();
  $("clear-query").hidden = !query.value;
  $("reset-filters").hidden = filterIds.every(id => !$(id).value);
  ++latestRequest;
  fitExamples();
  serializeSearch();
  if (unavailable) return searchError(unavailable);
  clearSearchPage();
  $("count").textContent = hasLoaded ? "Searching…" : "Loading the searchable snapshot…";
  timer = setTimeout(sendSearch, 65);
}

function option(select, value, label) {
  select.append(new Option(label, value));
}

function configure(meta) {
  snapshotDate = meta.generatedAtUtc || '';
  copyMonths = meta.repeatRequests?.months || [];
  if (copyMonths.length) {
    const label = date => dateLabel(...date.split("-").map(Number));
    $("copy-dates").textContent = `from ${label(copyMonths[0])} through ${label(copyMonths.at(-1))}`;
  }
  $("dataset-count").textContent = number.format(meta.total);
  const distinct = new Map();
  for (const item of meta.institutions) if (!distinct.has(item[0])) distinct.set(item[0], item);
  $("dataset-orgs").textContent = number.format(distinct.size);
  $("dataset-dates").textContent = `Completion years ${meta.minYear}–${meta.maxYear}`;
  const generated = $("dataset-generated");
  generated.hidden = !meta.generatedAtUtc;
  if (meta.generatedAtUtc) generated.textContent = `Snapshot generated ${meta.generatedAtUtc.slice(0, 10)} UTC`;
  const institutions = [...distinct.values()].sort((a, b) => a[1].localeCompare(b[1], "en-CA"));
  institutionTitles = new Map(institutions.map(([slug, title]) => [slug, title]));
  for (const [slug, title] of institutions) option($("institution"), slug, title);
  for (let year = meta.maxYear; year >= meta.minYear; year--) {
    for (const id of ["year", "fromYear", "toYear"]) option($(id), year, year);
  }
  for (const code of meta.dispositions) option($("disposition"), code, outcomes[code] || code);
  for (const id of [...filterIds, "sort"]) {
    const item = initialFilters.get(id);
    if (item && [...$(id).options].some(o => o.value === item)) $(id).value = item;
  }
  if (filterIds.slice(-3).some(id => $(id).value)) document.querySelector(".advanced-filters").open = true;
  initialFilters = new URLSearchParams();
  fitExamples();
  $("reset-filters").hidden = filterIds.every(id => !$(id).value);
  sendSearch();
}

function searchError(message, fatal = false) {
  if (fatal) {
    unavailable = message || "The snapshot could not be read.";
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
  }
  if (showingSaved) return;
  clearSearchPage();
  $("count").textContent = "Search index unavailable";
  const panel = element("div", undefined, "empty");
  panel.append(element("h3", "Couldn’t load the search"), element("p", message || "The snapshot could not be read."), button("Retry", () => location.reload(), "primary"), " ", officialLink("Open government search ↗", govSearchUrl(query.value.trim())));
  $("result-list").replaceChildren(panel);
}

query.value = (initialFilters.get("q") || "").slice(0, 240);
$("clear-query").hidden = !query.value;
// Follow record links without loading the full archive a second time.
function followSearchLink() {
  if (location.hash && !/^#(?:q|institution|year|record|disposition|language|format|fromYear|toYear|releasedOnly|sort)=/.test(location.hash)) return;
  const params = new URLSearchParams(location.hash.slice(1));
  query.value = (params.get("q") || "").slice(0, 240);
  pendingRecord = params.get("record");
  if ($("record-dialog").open) $("record-dialog").close();
  activeRecord = null;
  if (!institutionTitles.size) { initialFilters = params; return; }
  for (const id of [...filterIds, "sort"]) {
    const select = $(id);
    select.selectedIndex = 0;
    if ([...select.options].some(o => o.value === params.get(id))) select.value = params.get(id);
  }
  scheduleSearch();
  if (pendingRecord) history.replaceState(null, "", "#" + params);
}
window.addEventListener("hashchange", followSearchLink);
for (const link of document.querySelectorAll(".find-grid a")) {
  link.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || link.hash !== location.hash) return;
    event.preventDefault();
    followSearchLink();
  });
}
query.addEventListener("input", () => { pendingRecord = null; scheduleSearch(); });
$("rank-copies").addEventListener("click", () => {
  pendingRecord = null;
  $("sort").value = "copies";
  if (!institutionTitles.size) initialFilters.set("sort", "copies");
  showSearchResults();
});
$("search-form").addEventListener("submit", event => { event.preventDefault(); showSearchResults(); });
$("clear-query").addEventListener("click", () => { query.value = ""; query.focus(); scheduleSearch(); });
for (const id of [...filterIds, "sort"]) $(id).addEventListener("change", () => scheduleSearch());
$("reset-filters").addEventListener("click", () => { for (const id of filterIds) $(id).value = ""; scheduleSearch(); });
$("draft").addEventListener("click", () => startDraft());
$("side-draft").addEventListener("click", () => startDraft());
$("saved").addEventListener("click", () => setSavedView(!showingSaved));
$("previous").addEventListener("click", () => { if (page > 1) { page--; scheduleSearch(true); $("result-title").focus(); } });
$("next").addEventListener("click", () => { if (page * pageSize < results.total) { page++; scheduleSearch(true); $("result-title").focus(); } });
$("record-dialog").addEventListener("close", () => { activeRecord = null; });
$("export-summaries").addEventListener("click", () => {
  if (!showingSaved && results.canExport && results.id === latestRequest) {
    worker.postMessage({ type: "export", id: latestRequest });
    return;
  }
  const rows = showingSaved ? savedResults() : results.rows;
  if (rows.length) downloadCSV(summariesCSV(rows, snapshotDate),showingSaved ? 'atip-saved-summaries.csv' : 'atip-results-page-' + page + '.csv');
});
updateSavedCount();
renderSuggestions();

try {
  worker = new Worker(new URL("./search-worker.js", import.meta.url), { type: "module" });
  worker.addEventListener("error", () => searchError("The browser could not start the search worker.", true));
  worker.addEventListener("message", ({ data }) => {
    if (unavailable) return;
    if (data.type === "ready") configure(data.meta);
    if (data.type === "export" && data.id === latestRequest && !showingSaved && results.canExport) {
      downloadCSV(summariesCSV(data.rows, snapshotDate), "atip-data-files.csv");
    }
    if (data.type === "progress" && !hasLoaded && !showingSaved) {
      $("count").textContent = `Preparing search · ${number.format(data.loaded)} of ${number.format(data.total)} summaries loaded`;
    }
    if (data.type === "error" && (data.id == null || data.id === latestRequest)) searchError(data.message, data.id == null);
    if (data.type === "results" && data.id === latestRequest) {
      hasLoaded = true;
      results = data;
      renderSuggestions(data.suggestions);
      if (!showingSaved) renderResults();
      if (pendingRecord && !activeRecord) {
        const row = results.rows.find(item => recordKey(item) === pendingRecord);
        pendingRecord = null;
        if (row) openRecord(row);
      }
    }
  });
} catch {
  searchError("This browser could not start the local search index.", true);
}
