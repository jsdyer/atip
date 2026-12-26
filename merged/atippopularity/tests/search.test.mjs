import {test} from 'node:test';
import assert from 'node:assert/strict';
import {find, prepare, overview, pair, measure, pageOf, calendar, band} from '../web/search.mjs';

const rows=[
  ['spike','A-1','a','Trees','Arbres',[0,10,2,0],10],
  ['regular','A-2','a','Study','Études',[0,4,1,4,2,4],12],
  ['one','A-3','b','Study','',[2,1],1]
];
const source=prepare(rows,{a:'Agency',b:'Office'});
const ids=filters=>find(source,filters).map(m=>m[0][0]);
test('single month peaks, positive months and totals are distinct',()=>{
  assert.deepEqual(ids({sort:'peak'}),['spike','regular','one']);
  assert.deepEqual(ids({sort:'months'}),['regular','spike','one']);
  assert.deepEqual(ids({}),['regular','spike','one']);
  const [m]=find(source,{query:'arbres'});
  assert.deepEqual(m.slice(1),[10,2,1,10,0]);
  assert.equal(find(source,{})[0][5],0);
});
test('ranking respects bilingual text, institutions, inclusive boundaries and zero rows',()=>{
  assert.deepEqual(ids({query:'etudes agency'}),['regular']);
  assert.deepEqual(ids({organization:'b',from:0,to:1}),[]);
  assert.deepEqual(ids({from:2,to:1}),[]);
  assert.deepEqual(find(source,{from:2,to:2,query:'trees'})[0].slice(1),[0,2,0,0,2]);
});
test('concentration uses all matches even when the leading ten are sorted by recency',()=>{
  const more=Array.from({length:14},(_,i)=>[[String(i)],i+1,0,1,i+1,0]);
  const stats=overview(more);
  assert.equal(stats.total,105);
  assert.equal(stats.top,95);
  assert.equal(stats.singles,1);
});
test('only selected records appear and comparisons survive a different topic search',()=>{
  const index=new Map(source.map(entry=>[entry[0][0],entry]));
  const get=(ids,filters={})=>pair(index,ids,filters).map(m=>m[0][0]);
  assert.deepEqual(get([]),[]);
  assert.deepEqual(get(['regular','regular']),['regular']);
  assert.deepEqual(get(['gone','one']),['one']);
  assert.deepEqual(get(['spike','regular'],{query:'study'}),['spike','regular']);
  assert.deepEqual(get(['one','spike'],{from:0,to:1}),['spike']);
});
test('plain titles are searchable and pagination keeps the ranking units',()=>{
  const labelled=prepare(rows,{}, {regular:'Example topic'});
  assert.equal(find(labelled,{query:'example'})[0][0][0],'regular');
  const matches=find(labelled,{sort:'peak'});
  const second=pageOf(matches,9,2);
  assert.equal(second.start,2);
  assert.equal(second.page,2);
  assert.equal(second.rows.length,1);
  assert.equal(measure(matches[0],'peak'),10);
  assert.equal(measure(matches[0],'popular'),10);
  assert.equal(measure(matches[0],'months'),1);
  assert.equal(pageOf(matches,NaN).page,1);
});
test('calendar inserts missing months, honours clipped ranges and preserves reported zero',()=>{
  const months=['2023-12','2024-02','2024-03'];
  const [a,b]=calendar(months,[0,10,1,0,2,2],0,1);
  assert.deepEqual(a[1].slice(-1)[0],{month:'2023-12',count:10,kind:'many'});
  assert.deepEqual(b[1].slice(0,3).map(x=>x.kind),['absent','zero','outside']);
  assert.deepEqual([1,2,5,10,99,100].map(band),['one','few','some','many','many','burst']);
});
