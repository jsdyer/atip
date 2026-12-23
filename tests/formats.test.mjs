import test from 'node:test';
import assert from 'node:assert/strict';
import {evidence, matchesFormat} from '../web/formats.mjs';
import {summariesCSV} from '../web/export.mjs';

test('publisher comments identify the file type or an unspecified dataset', () => {
  const row = {disposition: 'DP', summary_en: 'Please provide a CSV.'};
  assert.equal(evidence({...row, comments_en:'4 Excel Spreadsheets were disclosed.'}), 'spreadsheet');
  assert.equal(evidence({...row, comments_fr:'Une feuille de calcul a été communiquée.'}), 'spreadsheet');
  assert.equal(evidence({...row, comments_en:'The disclosure package also included datasets.'}), 'dataset');
  assert.equal(evidence({...row, comments_en:'The disclosure package did not include an Excel document.'}), 'mention');
  assert.equal(evidence({...row, disposition:'NE', comments_en:'1 Excel document'}), '');
  assert.equal(evidence({disposition:'DA',summary_fr:'Fournir au format Excel.'}), 'mention');
  assert.equal(evidence({disposition:'DA',summary_en:'Excel Energy met with staff.'}), '');
});

test('zero-page results require explicit zero and reported files', () => {
  for (const pages of [0,'0']) assert.ok(matchesFormat('zero', 'spreadsheet', pages));
  for (const pages of ['', null, undefined, 5]) assert.ok(!matchesFormat('zero', 'dataset', pages));
  assert.ok(!matchesFormat('reported', 'mention', 0));
  assert.ok(matchesFormat('reported', 'dataset', 20));
  assert.ok(!matchesFormat('spreadsheet', 'dataset', 1));
});

test('summary exports preserve both public comments and label the inference', () => {
  const csv = summariesCSV([{disposition:'DA', comments_en:'1 Excel document', comments_fr:'+test', privateNote:'secret'}]);
  assert.ok(csv.includes('"1 Excel document","\'+test","Spreadsheet or CSV reported"'));
  assert.ok(!csv.includes('secret'));
});
