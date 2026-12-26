import {prepare, find, overview, pair, measure, pageOf} from "./search.mjs";

let entries, index, pending, previousKey, previousRows, stats;

async function request(path) {
  const response = await fetch(new URL(path, import.meta.url), {signal: AbortSignal.timeout(75_000)});
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response;
}

async function load() {
  const manifest = await (await request("./data/manifest.json")).json();
  if (manifest.version !== 1 || !manifest.rows || !manifest.chunks.length) throw new Error("Incomplete manifest");
  const titles = await request("./titles.json").then(r=>r.json()).catch(()=>({}));
  self.postMessage({type:"metadata", manifest, titles});
  let loaded = 0, next = 0;
  const buffers = [];
  async function read() {
    while (next < manifest.chunks.length) {
      const index = next++;
      const chunk = manifest.chunks[index];
      const bytes = new Uint8Array(await (await request(`./data/${chunk.file}`)).arrayBuffer());
      const blob = new Blob([bytes]);
      const json = bytes[0] === 31 && bytes[1] === 139
        ? await new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).json()
        : JSON.parse(await blob.text());
      if (json.length !== chunk.rows) throw new Error("Snapshot package count did not match");
      buffers[index] = json;
      loaded += json.length;
      self.postMessage({type:"progress", loaded});
    }
  }
  await Promise.all(Array.from({length:Math.min(4, manifest.chunks.length)}, read));
  if (loaded !== manifest.rows) throw new Error("Snapshot is incomplete");
  entries = prepare(buffers.flat(), manifest.organizations, titles);
  index=new Map(entries.map(entry=>[entry[0][0],entry]));
  if (pending) search(pending);
}

function search({id, filters, page, a, b, detailId}) {
  const key = JSON.stringify(filters);
  if (previousKey !== key) {
    previousRows = find(entries, filters);
    stats = overview(previousRows);
    previousKey = key;
  }
  const ids=[a,b].filter(Boolean);
  const comparison=pair(index,ids,filters);
  const detail=index.get(detailId)?.[0];
  self.postMessage({type:"results", id, total:previousRows.length, ...pageOf(previousRows,page),
    comparison, detail, missing:comparison.length!==ids.length || Boolean(detailId && !detail),
    counts:{total:stats.total, singles:stats.singles, top:stats.top},
    max:previousRows.length ? measure(previousRows[0],filters.sort) : 0});
}

self.onmessage = ({data}) => {
  if (entries) search(data);
  else pending = data;
};
load().catch(error => self.postMessage({type:"error", message:error.message}));
