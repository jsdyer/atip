// Only the institution's comments can establish what was in a release. A
// requester asking for Excel in a summary is a much weaker signal.
const fileTerm = /\b(?:spread\s?sheets?|excel|xlsx?|csv|data\s?sets?|tableurs?|feuilles? de calcul|chiffriers?|(?:jeux?|ensembles?) de donn[ée]es)\b/i;
const reported = /\b(?:(?:disclosure|release) package (?:also )?(?:is|was|includ(?:es|ed)|contains?|consist(?:s|ed))|(?:was|were) (?:disclosed|sent)|we disclosed|available in|(?:a [ée]t[ée]|ont [ée]t[ée]) (?:communiqu|divulgu|transmi)|(?:trousse|dossier) de (?:communication|divulgation) (?:comprend|contient))|^\s*(?:\d+\s+)?excel (?:documents?|sheet)\.?\s*(?:$|the information was already public)/i;
const uncertain = /\b(?:no|not|without|requested (?:an? )?(?:excel|csv|a spreadsheet)|unable|only in pdf|aucun[e]?|pas|sans|demand[ée]e?s?)\b/i;
const formatTerms = /\b(?:spread\s?sheets?|xlsx?|csv|tableurs?|feuilles? de calcul|chiffriers?|machine[- ]readable|lisibles? par machine|excel (?:file|document|sheet|format|workbook|table|list)s?|(?:in|as|en|format|fichier|microsoft|ms) (?:an? )?excel)\b/i;
const labels = {
  spreadsheet: 'Spreadsheet or CSV reported',
  dataset: 'Dataset reported · format unspecified',
  mention: 'Format mentioned in summary · file unverified'
};

export function evidence(row) {
  if (row.disposition !== 'DA' && row.disposition !== 'DP') return '';
  let dataset = false;
  for (const comment of [row.comments_en, row.comments_fr]) {
    if (!comment || !fileTerm.test(comment) || !reported.test(comment) || uncertain.test(comment)) continue;
    if (/\b(?:spread\s?sheets?|excel|xlsx?|csv|tableurs?|feuilles? de calcul|chiffriers?)\b/i.test(comment)) return 'spreadsheet';
    dataset = true;
  }
  if (dataset) return 'dataset';
  return formatTerms.test(row.summary_en) || formatTerms.test(row.summary_fr) ? 'mention' : '';
}

export function evidenceLabel(row) {
  return labels[evidence(row)] || '';
}

export function matchesFormat(filter, kind, pages) {
  if (filter === 'reported' || filter === 'zero') {
    return (kind === 'spreadsheet' || kind === 'dataset') &&
      (filter !== 'zero' || pages === 0 || pages === '0');
  }
  return filter === kind;
}
