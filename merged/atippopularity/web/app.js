import {calendar,measure} from "./search.mjs";
const el=id=>document.getElementById(id);
const nf=n=>n.toLocaleString("en-CA");
const df=new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"short",timeZone:"UTC"});
const prettyMonth=value=>df.format(new Date(value+"-01T00:00:00Z"));
const quantity=n=>nf(n)+(n===1?" request":" requests");
const duration=n=>nf(n)+(n===1?" month":" months");
const periodText=()=>el("from").value===el("to").value ? prettyMonth(meta.months[+el("from").value]) :
  prettyMonth(meta.months[+el("from").value])+" – "+prettyMonth(meta.months[+el("to").value]);
const ranks={
  popular:["Which records got the most copy requests?","Each bar adds up all requests in the selected period."],
  months:["Which records kept drawing requests?","Each bar counts months with at least one request. The months can be years apart."],
  peak:["Which records had the busiest month?","Each bar counts requests in that record’s busiest month. For ties we show the first such month."],
  recent:["Which records appear in the latest reports?","The date is the last month with a published count, which can be zero. Ties are ordered by total requests."]
};
let chosen=[],detailId="",focusAfter="",unavailable=false,sort="popular",titles=new Map();
let requestedHash="",meta,worker,seq=0,page=1,timer,failed=false;
const ui={detail:el("detail"),from:el("from"),to:el("to"),q:el("q"),org:el("org")};
const button=(text,fn)=>{
  const b=node("button",text);
  b.type="button";
  b.addEventListener("click",fn);
  return b;
};
function jump(id){
  const item=el(id);
  item.tabIndex=-1;
  item.focus({preventScroll:true});
  item.scrollIntoView({block:"start"});
}
function short(row){
  const text=summary(row).replace(/\s+/g," ").trim();
  return titles.get(row[0]) || (text.length>130 ? text.slice(0,127).trimEnd()+"…" : text);
}
function node(tag, text, className) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function link(text, url) {
  const item = node("a", text);
  item.href = url;
  item.target = "_blank";
  item.rel = "noopener noreferrer";
  return item;
}

function links(row) {
  const [id, reference, org] = row;
  const params = new URLSearchParams({q: reference ? `"${reference.replaceAll('"', "")}"` : id});
  if (org) params.set("institution",org);
  return [
    link("Official summary ↗", "https://open.canada.ca/en/search/ati/reference/" + encodeURIComponent(id)),
    link("Find in ATIP Explorer ↗", "https://coolcode.ca/atip/#" + params)
  ];
}

function summary(row) {
  return row[3] || row[4] || "No summary supplied.";
}

function rankMonth(month){
  history.pushState(null,"",location.href);
  if(ui.detail.open)ui.detail.close();
  reset();
  ui.from.value=ui.to.value=String(meta.months.indexOf(month));
  el("filters").open=true;
  focusAfter="ranking";
  search();
}

function detail(row){
  const [id,reference,org,english,french,series,total]=row;
  detailId=id;
  remember();
  el("detail-title").textContent=short(row);
  const body=el("detail-body");
  const actions=node("p",undefined,"actions");
  const permalink=node("a","Link to this record");
  permalink.href=location.href;
  actions.append(...links(row),permalink);
  body.replaceChildren(node("p",(meta.organizations[org]||"Institution unavailable")+" · "+(reference||id),"description"),
    node("h3","What someone originally asked for"));
  if(english)body.append(node("p",english,"record-text"));
  if(french){
    const text=node("p",french,"record-text");
    text.lang="fr";
    const alternate=node("details");
    alternate.open=!english;
    alternate.append(node("summary","Résumé en français"),text);
    body.append(alternate);
  }
  body.append(actions,node("h3","When did others ask for a copy?"));
  const values=series.filter((_,i)=>i%2);
  const high=Math.max(...values),active=values.filter(n=>n>0).length;
  body.append(node("p","Across the full archive, this record drew "+quantity(total)+" in "+duration(active)+". Only months with a published count appear here. Select a month to see what else people requested then."));
  const timeline=node("ol",undefined,"history");
  for(let i=0;i<series.length;i+=2){
    const month=meta.months[series[i]],n=series[i+1],li=node("li");
    const b=button(prettyMonth(month),()=>rankMonth(month));
    b.setAttribute("aria-label","Explore all records in "+prettyMonth(month));
    li.append(b,bar(n,high),node("strong",quantity(n)));
    timeline.append(li);
  }
  body.append(timeline,node("p","These counts cannot identify individual readers or explain a surge in requests.","limited"));
  if(!ui.detail.open)ui.detail.showModal();
  ui.detail.scrollTop=0;
}

function bar(n,max){
  const track=node("span",undefined,"bar-track"),fill=node("span",undefined,"bar-fill");
  fill.style.width=(max ? 100*n/max : 0)+"%";
  if(n>0)fill.classList.add("visible");
  track.append(fill);
  track.setAttribute("aria-hidden","true");
  return track;
}
function remove(id){
  chosen=chosen.filter(x=>x!==id);
  focusAfter=chosen.length?"picked":"ranking";
  search(false);
}
function pick(row){
  const id=row[0],selected=chosen.includes(id);
  const b=button(selected?"Remove from comparison":"Compare",()=>{
    if(selected)return remove(id);
    chosen.push(id);
    focusAfter=chosen.length===2?"patterns":"picked";
    search(false);
  });
  b.disabled=!selected&&chosen.length===2;
  b.setAttribute("aria-pressed",String(selected));
  b.setAttribute("aria-label",b.textContent+" · "+short(row));
  return b;
}

function card(match,index,max){
  const [row,count,latest,active,peak,peakMonth]=match;
  const entry=node("li",undefined,"result");
  const title=button(short(row),()=>detail(row));
  title.className="lead-button";
  const heading=node("h3");
  heading.append(title);
  const identity=node("p",(meta.organizations[row[2]]||"Institution unavailable")+" · "+(row[1]||row[0]),"description");
  const total=quantity(count);
  const high=prettyMonth(meta.months[peakMonth]);
  const metric={popular:total,months:duration(active),peak:quantity(peak),recent:prettyMonth(meta.months[latest])}[sort];
  const context={
    popular:active>1 ? "Most in one month · "+nf(peak)+" in "+high :
      active===1 ? "All in "+high : "No positive count in these months",
    months:total+" in total",
    peak:high+" · "+total+" overall",
    recent:total+" in the selected period"
  }[sort];
  const score=node("div",undefined,"score");
  score.append(node("strong",metric),node("span",context));
  const actions=node("div",undefined,"actions");
  actions.append(button("Read summary and monthly counts",()=>detail(row)),pick(row));
  entry.append(node("span",nf(index+1),"position"),heading,identity,score);
  if(sort!=="recent")entry.append(bar(measure(match,sort),max));
  entry.append(actions);
  return entry;
}

function calendarCard([row,count,,active,peak,peakMonth]) {
  const card = node("article",undefined,"calendar-card");
  const heading = node("h3",short(row));
  const org = node("p",meta.organizations[row[2]] || "Institution unavailable","description");
  const ref = button("Read summary",()=>detail(row));
  const stats = node("p",undefined,"totals");
  stats.append(node("strong",quantity(count)), " · "+active+" month"+(active===1?"":"s")+" with requests");
  const table = node("table",undefined,"calendar");
  table.setAttribute("aria-label",short(row)+" · monthly requests");
  const head = table.createTHead().insertRow();
  for (const month of ["Year","Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]) {
    const th=node("th",month);
    th.scope="col"; head.append(th);
  }
  const body = table.createTBody();
  const note = node("div",undefined,"readout");
  note.setAttribute("aria-live","polite");
  function inspect(month,n) {
    note.replaceChildren(node("strong",prettyMonth(month)+" · "+quantity(n)),
      button("See all records that month",()=>rankMonth(month)));
  }
  for (const [year,cells] of calendar(meta.months,row[5],+ui.from.value,+ui.to.value)) {
    const tr=body.insertRow(), th=node("th",year);
    th.scope="row"; tr.append(th);
    for (const {month,count:n,kind} of cells) {
      const td=tr.insertCell();
      td.className=kind;
      if (n===undefined) {
        td.textContent=kind==="absent" ? "–" : "";
        td.title=kind==="absent" ? "No count supplied" : "Outside selection";
      } else {
        const b=button(nf(n),()=>inspect(month,n));
        b.title=prettyMonth(month)+" · "+quantity(n);
        b.setAttribute("aria-label",b.title);
        td.append(b);
      }
    }
  }
  inspect(meta.months[peakMonth],peak);
  const actions=node("div",undefined,"actions");
  actions.append(ref,button("Replace this record",()=>remove(row[0])));
  card.append(heading,org,stats,actions,table,note);
  return card;
}

function comparison(matches){
  chosen=matches.map(([row])=>row[0]);
  el("picked").hidden=!matches.length;
  el("patterns").hidden=matches.length!==2;
  el("pair").replaceChildren();
  if(matches.length===1){
    el("selection").textContent="You picked “"+short(matches[0][0])+"”. Choose Compare on a second record below. You can search another topic or turn the page.";
  }else if(matches.length===2){
    el("selection").textContent="Comparing two records over the same dates. Replace either one to try a different pair.";
    el("period").textContent=periodText();
    el("pair").append(...matches.map(calendarCard));
  }
}
function ranking(data){
  const {counts,total,start,rows,max}=data;
  el("jump-list").hidden=el("ranking").hidden=!total;
  if(!total)return;
  el("rank-period").textContent=[periodText(),ui.org.selectedOptions[0].textContent,ui.q.value.trim()].filter(Boolean).join(" · ");
  el("rank-heading").textContent=ranks[sort][0];
  el("scale").textContent=ranks[sort][1]+" Open a title to read the request or pick Compare on two records to see their calendars.";
  const size=Math.min(10,total);
  const pct=counts.total ? (100*counts.top/counts.total).toLocaleString("en-CA",{maximumFractionDigits:2}) : "";
  el("concentration").textContent=counts.total ?
    "The "+size+" highest totals account for "+nf(counts.top)+" of "+quantity(counts.total)+" ("+pct+"%) among these matches. Exactly one request was recorded for "+nf(counts.singles)+" of the "+nf(total)+" matching records." :
    "Every matching record has a reported zero.";
  el("results").start=start+1;
  el("results").replaceChildren(...rows.map((match,i)=>card(match,start+i,max)));
  el("status").textContent=nf(start+1)+"–"+nf(start+rows.length)+" of "+nf(total)+(total===1?" record":" records")+" · "+quantity(counts.total);
  el("pagination").hidden=data.pages<=1;
  el("page").textContent="Page "+nf(page)+" of "+nf(data.pages);
  el("previous").disabled=page<=1;
  el("next").disabled=page>=data.pages;
}

function remember(){
  const params=new URLSearchParams();
  if(ui.q.value.trim())params.set("q",ui.q.value.trim());
  if(ui.org.value)params.set("institution",ui.org.value);
  params.set("from",meta.months[+ui.from.value]);
  params.set("to",meta.months[+ui.to.value]);
  if(sort!=="popular")params.set("sort",sort);
  if(page>1)params.set("page",page);
  if(chosen[0])params.set("a",chosen[0]);
  if(chosen[1])params.set("b",chosen[1]);
  if(detailId)params.set("record",detailId);
  const href=location.pathname+location.search+"#"+params;
  history.replaceState(null,"",href);
  el("share").href=el("pair-link").href=href;
}

function search(first=true){
  clearTimeout(timer);
  if(!worker||failed||!meta)return;
  if(first)page=1;
  const filters={query:ui.q.value.trim(),organization:ui.org.value,from:+ui.from.value,to:+ui.to.value,sort};
  el("compact-sort").value=sort;
  for(const b of document.querySelectorAll("[data-rank]"))b.setAttribute("aria-pressed",String(b.dataset.rank===sort));
  for(const b of document.querySelectorAll("[data-query]"))b.setAttribute("aria-pressed",String(b.dataset.query===filters.query));
  el("message").textContent="Finding records…";
  el("jump-list").hidden=el("ranking").hidden=el("patterns").hidden=el("picked").hidden=true;
  requestedHash=location.hash;
  worker.postMessage({id:++seq,filters,page,a:chosen[0],b:chosen[1],detailId});
}

function restore(){
  if(!meta)return;
  const hash=new URLSearchParams(location.hash.slice(1));
  unavailable=["from","to"].some(key=>hash.has(key)&&!meta.months.includes(hash.get(key))) ||
    Boolean(hash.get("institution")&&!Object.hasOwn(meta.organizations,hash.get("institution")));
  ui.q.value=hash.get("q")||"";
  ui.org.value=Object.hasOwn(meta.organizations,hash.get("institution"))?hash.get("institution"):"";
  ui.from.value=String(Math.max(0,meta.months.indexOf(hash.get("from"))));
  ui.to.value=String(meta.months.includes(hash.get("to"))?meta.months.indexOf(hash.get("to")):meta.months.length-1);
  sort=Object.hasOwn(ranks,hash.get("sort"))?hash.get("sort"):"popular";
  page=Number(hash.get("page"))||1;
  chosen=[hash.get("a"),hash.get("b")].filter(Boolean);
  detailId=hash.get("record")||"";
  if(!detailId&&ui.detail.open)ui.detail.close();
  el("filters").open=Boolean(ui.org.value||+ui.from.value||+ui.to.value!==meta.months.length-1);
  focusAfter=chosen.length===2&&!detailId?"patterns":"";
  search(false);
}

function configured(data){
  meta=data.manifest;
  titles=new Map(Object.entries(data.titles));
  el("metric-requests").textContent=nf(meta.count);
  el("metric-packages").textContent=nf(meta.rows);
  el("metric-period").textContent=nf(meta.months.length);
  for(const [code,name] of Object.entries(meta.organizations).sort((a,b)=>a[1].localeCompare(b[1]))){
    if(code)ui.org.add(new Option(name,code));
  }
  meta.months.forEach((month,index)=>{
    ui.from.add(new Option(prettyMonth(month),index));
    ui.to.add(new Option(prettyMonth(month),index));
  });
  el("latest").textContent="Show only "+prettyMonth(meta.months.at(-1))+" (latest month)";
  const coverage=prettyMonth(meta.months[0])+"–"+prettyMonth(meta.months.at(-1));
  el("source-dates").textContent="Reporting period · "+coverage+". Snapshot built "+(meta.built?.slice(0,10)||"on an unknown date")+"."+
    (meta.sourceUpdated?" Source file last modified "+meta.sourceUpdated+".":"");
  restore();
  el("controls").disabled=false;
}

function errorState(){
  failed=true;
  el("controls").disabled=el("jump-list").hidden=el("ranking").hidden=el("patterns").hidden=el("picked").hidden=true;
  el("message").replaceChildren("The interactive records could not load. You can still read the Port Hope example above. ",button("Reload",()=>location.reload()));
}

function reset(){
  ui.q.value=ui.org.value="";
  ui.from.value="0";
  ui.to.value=String(meta.months.length-1);
  sort="popular";
  chosen=[];
  detailId="";
  unavailable=false;
  el("filters").open=false;
}
ui.q.addEventListener("input",()=>{
  clearTimeout(timer);
  seq++;
  unavailable=false;
  timer=setTimeout(search,150);
});
for(const key of ["org","from","to"])ui[key].addEventListener("change",()=>{unavailable=false;search();});
for(const chip of document.querySelectorAll("[data-query]"))chip.onclick=()=>{
  ui.q.value=ui.q.value===chip.dataset.query?"":chip.dataset.query;
  if(matchMedia("(max-width:680px)").matches)focusAfter="ranking";
  search();
};
for(const chip of document.querySelectorAll("[data-rank]"))chip.onclick=()=>{
  sort=chip.dataset.rank;
  search();
};
el("compact-sort").onchange=()=>{sort=el("compact-sort").value;focusAfter="ranking";search();};
el("edit-search").onclick=()=>jump("controls");
el("latest").onclick=()=>{ui.from.value=ui.to.value=String(meta.months.length-1);search();};
el("reset").onclick=()=>{reset();search();};
el("clear-pair").onclick=()=>{chosen=[];focusAfter="ranking";search(false);};
el("jump-list").onclick=el("jump-ranking").onclick=()=>jump("ranking");
el("previous").onclick=()=>{page--;focusAfter="ranking";search(false);};
el("next").onclick=()=>{page++;focusAfter="ranking";search(false);};
ui.detail.addEventListener("close",()=>{
  if(detailId&&!ui.detail.open){detailId="";remember();}
});
window.addEventListener("hashchange",restore);
try{
  worker=new Worker(new URL("./worker.mjs",import.meta.url),{type:"module"});
  worker.addEventListener("error",errorState);
  worker.onmessage=({data})=>{
    if(data.type==="metadata")configured(data);
    else if(data.type==="progress")el("message").textContent="Loading "+nf(data.loaded)+" of "+nf(meta.rows)+" records…";
    else if(data.type==="error")errorState();
    else if(data.type==="results"&&data.id===seq&&location.hash===requestedHash){
      page=data.page;
      comparison(data.comparison);
      ranking(data);
      if(!data.detail)detailId="";
      remember();
      if(data.detail)detail(data.detail);
      el("message").textContent=+ui.from.value>+ui.to.value?"Choose a first month on or before the last month.":
        !data.total?"No records match. Try a shorter search or choose Start over.":
        data.missing||unavailable?"A linked record or filter is unavailable in this selection. Check the dates and try again.":"";
      if(focusAfter&&!el(focusAfter).hidden)jump(focusAfter);
      focusAfter="";
    }
  };
}catch{errorState();}
