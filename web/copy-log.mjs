import { csv, recordURL } from './export.mjs';

export const statuses = {waiting:'Awaiting package', received:'Package received', closed:'Closed without package'};

export function localDay(now = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return [now.getFullYear(), pad(now.getMonth()+1), pad(now.getDate())].join('-');
}

// Compare calendar days, including dates on either side of a daylight-saving transition.
export const elapsed = (start, end) => (Date.parse(end) - Date.parse(start)) / 86400000;

export function validate(entry, today = localDay()) {
  const valid = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) &&
    s >= '0001-01-01' && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
  if (!entry || !Object.hasOwn(statuses, entry.status)) return 'Choose a request status.';
  if (!valid(entry.requested) || entry.requested > today) return 'Enter the date you asked for a copy, up to today.';
  if (entry.followed && (!valid(entry.followed) || entry.followed < entry.requested || entry.followed > today)) {
    return 'The follow-up must fall between the request and today.';
  }
  if (entry.status === 'waiting') {
    if (entry.finished) return 'A waiting request cannot have a completion date.';
  } else if (!valid(entry.finished) || entry.finished < (entry.followed || entry.requested) || entry.finished > today) {
    return 'Check the completion date. It must be on or after your last action and no later than today.';
  }
  if (typeof entry.reference !== 'string' || typeof entry.files !== 'string') return 'Review the reference and file names.';
  return '';
}

// Sort by institution first, then by oldest request. A bookmark alone is never a request.
export function tracked(rows, organization = '', status = '') {
  return rows.filter(row => row.copyLog &&
    (!organization || row.owner_org === organization) &&
    (!status || row.copyLog.status === status))
    .sort((a,b) => (a.owner_org || '').localeCompare(b.owner_org || '') ||
      a.copyLog.requested.localeCompare(b.copyLog.requested) ||
      a.request_number.localeCompare(b.request_number));
}

export function logCSV(rows) {
  const columns = ['Institution code','Institution','Original request number','Original completion year',
    'Original completion month','Copy status','Requested on','Last follow-up','Received or closed on',
    'Copy reference','Package filenames','Official record'];
  return csv([columns, ...rows.map(row => {
    const item = row.copyLog;
    return [row.owner_org,row.owner_org_title,row.request_number,row.year,row.month,statuses[item.status],
      item.requested,item.followed,item.finished,item.reference,item.files,recordURL(row)];
  })]);
}
