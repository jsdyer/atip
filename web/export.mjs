import {evidenceLabel} from './formats.mjs';
const fields = ['owner_org_title','request_number','year','month','disposition','pages','summary_en','summary_fr'];
export function recordURL(row) {
  return 'https://search.open.canada.ca/ati/record/' +
    [row.owner_org,row.year,row.month,row.request_number].map(encodeURIComponent).join(',');
}

export function csv(rows) {
  const cell = value => {
    let text = String(value ?? '');
    if (/^[\s\u0000-\u001f]*[=+@\-]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  return '\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function summariesCSV(records, snapshot = '') {
  // Explicit public fields only. A saved record may also hold a private request log.
  return csv([['Institution','Request number','Completion year','Completion month','Outcome code','Pages','English summary','French summary','Official record','Snapshot UTC','English comment','French comment','Data file evidence (CoolCode)'],
    ...records.map(row => [...fields.map(key => row[key]), recordURL(row), snapshot, row.comments_en, row.comments_fr, evidenceLabel(row)])]);
}
