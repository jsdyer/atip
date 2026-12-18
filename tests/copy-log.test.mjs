import test from 'node:test';
import assert from 'node:assert/strict';
import { validate, elapsed, localDay, tracked, logCSV } from '../web/copy-log.mjs';
import { summariesCSV } from '../web/export.mjs';

const entry = {requested:'2026-02-18',followed:'2026-03-17',status:'waiting',
  finished:'',reference:' =1+4',files:'one.pdf\n"two".zip'};
const today='2026-04-01';
const row = {owner_org:'org',year:2026,month:1,request_number:'ATI-1',copyLog:entry};

test('the requested, follow-up and response dates must be real and in order', () => {
  assert.equal(validate(entry,today),'');
  assert.equal(validate({...entry,followed:''},today),'');
  for (const override of [{status:'sent'},{requested:'2026-02-29'},{requested:'2027-02-01'},
    {requested:'2026-03-19'},{requested:''},{followed:'2026-04-02'},{status:'received'},
    {status:'closed',finished:'2026-03-01'},{finished:'2026-03-30'}]) {
    assert.ok(validate({...entry,...override},today));
  }
  assert.equal(validate({...entry,status:'received',finished:today},today),'');
  assert.equal(localDay(new Date(2026,1,4,23,45)),'2026-02-04');
  assert.equal(elapsed('2027-03-13','2027-03-15'),2);
});

test('outstanding requests exclude saved-only rows, closed entries and other institutions', () => {
  const list = [
    {owner_org:'org',request_number:'untracked'},
    {...row,request_number:'received',copyLog:{...entry,status:'received',finished:today}},
    {...row,request_number:'closed',copyLog:{...entry,status:'closed',finished:today}},
    row,
    {...row,request_number:'older',copyLog:{...entry,requested:'2025-12-01'}},
    {...row,owner_org:'abc',request_number:'other'}
  ];
  assert.deepEqual(tracked(list,'org','waiting').map(r=>r.request_number),['older','ATI-1']);
  assert.deepEqual(tracked(list,'','waiting').map(r=>r.request_number),['other','older','ATI-1']);
  assert.equal(tracked(list).length,5);
  assert.equal(list[0].request_number,'untracked');
});

test('private fields stay out of public exports and URLs, and log CSV escapes formulas and quotes', () => {
  const full=logCSV([row]);
  assert.ok(full.includes('"\' =1+4"'));
  assert.ok(full.includes('one.pdf\n""two"".zip'));
  assert.ok(full.includes('/org,2026,1,ATI-1"'));
  const portable=summariesCSV([row]);
  assert.doesNotMatch(portable,/\.zip|1\+4|2026-02-18/);
});
