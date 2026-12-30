const SUFFIXES = new Set(['private', 'pvt', 'limited', 'ltd']);
const STATUS_RANK = {
  'Active': 0,
  'Amalgamated': 1,
  'Under Liquidation': 2,
  'Strike Off': 3,
};

export const MAX_QUERY = 100;

export function parseCSV(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        cell += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (c !== '\r') {
      cell += c;
    }
  }

  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }

  const [head, ...body] = rows;
  if (!head) return [];
  const keys = head.map(h => h.replace(/^\uFEFF/, '').trim());
  return body
    .filter(r => r.some(v => v !== ''))
    .map(r => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? ''])));
}

export function csvCell(value) {
  const s = String(value ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCSV(headers, rows) {
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map(row => headers.map(h => csvCell(row[h])).join(',')),
  ];
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

const words = s =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter(w => w && !SUFFIXES.has(w));

const prepare = s => {
  const w = words(s);
  return { words: w, joined: w.join('') };
};

// Keeps Private and Limited so a fully typed legal name can rank first
const fullName = s =>
  String(s ?? '')
    .toLowerCase()
    .replace(/\bpvt\b/g, 'private')
    .replace(/\bltd\b/g, 'limited')
    .replace(/[^a-z0-9]/g, '');

export function buildIndex(companies) {
  return companies.map(company => ({
    company,
    number: String(company.company_number ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''),
    full: fullName(company.name),
    name: prepare(company.name),
    old: prepare(company.old_name),
  }));
}

// Damerau-Levenshtein: swapping two neighbouring letters counts as one edit
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

const allowed = length => (length < 4 ? 0 : length < 8 ? 1 : 2);

function wordMatch(q, word) {
  if (q === word) return { score: 1, kind: 'exact', to: word };
  if (word.startsWith(q)) return { score: 0.9, kind: 'prefix', to: word };
  const max = allowed(q.length);
  if (!max) return { score: 0, kind: 'none', to: word };
  const typos = Math.min(distance(q, word), distance(q, word.slice(0, q.length)));
  return typos <= max
    ? { score: 0.8 - typos * 0.15, kind: 'fuzzy', to: word }
    : { score: 0, kind: 'none', to: word };
}

function nameScore(q, target) {
  if (!target.joined) return null;
  if (q.joined === target.joined) {
    return { score: 100, kind: 'exact', matches: [], wordCount: target.words.length };
  }
  if (target.joined.startsWith(q.joined)) {
    return { score: 90, kind: 'partial', matches: [], wordCount: target.words.length };
  }

  const bestPerWord = q.words.map(w => {
    let best = { score: 0, kind: 'none', to: '' };
    for (const t of target.words) {
      const m = wordMatch(w, t);
      if (m.score > best.score) best = m;
    }
    return { from: w, ...best };
  });

  if (bestPerWord.every(m => m.score > 0)) {
    const average = bestPerWord.reduce((a, b) => a + b.score, 0) / bestPerWord.length;
    const matches = bestPerWord
      .filter(m => m.kind === 'fuzzy')
      .map(({ from, to }) => ({ from, to }));
    return {
      score: average * 85,
      kind: matches.length ? 'fuzzy' : 'partial',
      matches,
      wordCount: target.words.length,
    };
  }

  // Catches missing or extra spaces, such as "blue peak" for "Bluepeak"
  const typos = distance(q.joined, target.joined.slice(0, q.joined.length));
  if (typos <= allowed(q.joined.length)) {
    return { score: 60 - typos * 5, kind: 'fuzzy', matches: [], wordCount: target.words.length };
  }
  return null;
}

function numberScore(raw, number) {
  const q = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (q.length < 4 || !/\d/.test(q)) return null;
  if (q === number) {
    return { score: 110, reason: 'Company number', field: 'number', matches: [], wordCount: 0 };
  }
  if (number.includes(q)) {
    return { score: 80, reason: 'Part of company number', field: 'number', matches: [], wordCount: 0 };
  }
  if (q.length >= 19 && distance(q, number) <= 2) {
    return { score: 70, reason: 'Close company number', field: 'number', matches: [], wordCount: 0 };
  }
  return null;
}

const LABELS = { exact: 'Exact', partial: 'Partial', fuzzy: 'Close spelling of' };

export function search(index, query, { state = '', status = '' } = {}) {
  const raw = String(query ?? '').slice(0, MAX_QUERY).trim();
  const q = prepare(raw);
  const results = [];

  for (const entry of index) {
    const { company } = entry;
    if (state && company.state !== state) continue;
    if (status && company.status !== status) continue;

    if (!raw) {
      results.push({ company, score: 0, reason: '', field: '', matches: [], wordCount: 0 });
      continue;
    }

    let best = numberScore(raw, entry.number);
    if (q.joined) {
      for (const [target, label, field, penalty] of [
        [entry.name, 'name', 'name', 0],
        [entry.old, 'old name', 'old', 5],
      ]) {
        const match = nameScore(q, target);
        if (match && (!best || match.score - penalty > best.score)) {
          best = {
            score: match.score - penalty,
            reason: `${LABELS[match.kind]} ${label}`,
            field,
            matches: match.matches,
            wordCount: match.wordCount,
          };
        }
      }
    }

    if (best && best.field === 'name' && fullName(raw) === entry.full) best.score += 5;
    if (best) results.push({ company, ...best });
  }

  return results
    .sort((a, b) => {
      if (Math.abs(b.score - a.score) > 1e-9) return b.score - a.score;
      const statusDiff = (STATUS_RANK[a.company.status] ?? 99) - (STATUS_RANK[b.company.status] ?? 99);
      if (statusDiff !== 0) return statusDiff;
      if (a.wordCount !== b.wordCount) return a.wordCount - b.wordCount;
      return (
        a.company.name.localeCompare(b.company.name) ||
        a.company.company_number.localeCompare(b.company.company_number)
      );
    })
    .map(({ wordCount, ...rest }) => rest);
}