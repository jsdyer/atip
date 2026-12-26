const wordBoundary = /[^\p{L}\p{N}]+/gu;

export function normalize(value) {
  return value.toLowerCase().normalize("NFKD").replace(/\p{M}+/gu, "").replace(wordBoundary, " ").trim();
}

export function prepare(rows, orgs, titles = {}) {
  return rows.map(row => [row, normalize([row[0], row[1], row[2], row[3], row[4], orgs[row[2]] || "", titles[row[0]] || ""].join(" "))]);
}

// Each match contains the source row, total, latest reported month index,
// count of positive months, maximum monthly count and first month at that peak.
export function find(packages, {query = "", organization = "", from = 0, to = Infinity, sort = "popular"}) {
  const words = Array.from(query.matchAll(/"([^"]*)"?|([^\s"]+)/gu),
    match => normalize(match[1] ?? match[2])).filter(Boolean);
  if (from > to) return [];
  const matches = [];
  for (const [row, index] of packages) {
    if (organization && row[2] !== organization || !words.every(word => index.includes(word))) continue;
    let count = 0, latest = -1, active = 0, peak = -1, firstPeak = -1;
    const series = row[5];
    for (let i = 0; i < series.length; i += 2) {
      const period = series[i], value = series[i+1];
      if (period > to) break;
      if (period >= from) {
        count += value;
        active += Number(value > 0);
        latest = period;
        if (value > peak) {
          peak = value;
          firstPeak = period;
        }
      }
    }
    if (latest >= 0) matches.push([row, count, latest, active, peak, firstPeak]);
  }
  const field = {recent:2, months:3, peak:4}[sort] || 1;
  matches.sort((a,b) => b[field]-a[field] || b[1]-a[1] || b[2]-a[2] || a[0][0].localeCompare(b[0][0]));
  return matches;
}

export function overview(matches) {
  const leaders = [];
  let total = 0, singles = 0;
  for (const m of matches) {
    total += m[1];
    singles += Number(m[1] === 1);
    if (leaders.length < 10 || m[1] > leaders.at(-1)) {
      leaders.push(m[1]);
      leaders.sort((a,b) => b-a);
      if (leaders.length > 10) leaders.pop();
    }
  }
  return {total, singles, top:leaders.reduce((s,n) => s+n,0)};
}

// Keep chosen records across text searches. Both must use the same time window.
export function pair(index, ids, {from,to}) {
  return [...new Set(ids)].slice(0,2).flatMap(id=>{
    const entry=index.get(id);
    return entry ? find([entry],{from,to}) : [];
  });
}

export function measure(match,sort){
  return match[{months:3,peak:4,recent:2}[sort] || 1];
}

export function pageOf(matches,page,limit=10){
  const pages=Math.max(1,Math.ceil(matches.length/limit));
  page=Math.min(pages,Math.max(1,Number.isSafeInteger(page)?page:1));
  const start=(page-1)*limit;
  return {page,pages,start,rows:matches.slice(start,start+limit)};
}

export function band(n) {
  return n === undefined ? 'absent' : n === 0 ? 'zero' : n === 1 ? 'one' :
    n < 5 ? 'few' : n < 10 ? 'some' : n < 100 ? 'many' : 'burst';
}

export function calendar(months, series, from, to) {
  const counts = new Map();
  for (let i=0; i<series.length; i+=2) counts.set(months[series[i]],series[i+1]);
  const years = [];
  for (let year=Number(months[from].slice(0,4)); year<=Number(months[to].slice(0,4)); year++) {
    years.push([year,Array.from({length:12},(_,i) => {
      const month = year+'-'+String(i+1).padStart(2,'0');
      const outside = month < months[from] || month > months[to];
      const count = outside ? undefined : counts.get(month);
      return {month, count, kind:outside ? 'outside' : band(count)};
    })]);
  }
  return years;
}
