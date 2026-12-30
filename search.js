const SUFFIXES = new Set(['private', 'pvt', 'limited', 'ltd']);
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

// Keeps Private and Limited, so a fully typed legal name can be ranked first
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

function wordScore(q, word) {
  if (q === word) return 1;
  if (word.startsWith(q)) return 0.9;
  const max = allowed(q.length);
  if (!max) return 0;
  // Compare with the whole word, and with its prefix for half-typed words
  const typos = Math.min(distance(q, word), distance(q, word.slice(0, q.length)));
  return typos <= max ? 0.8 - typos * 0.15 : 0;
}

function nameScore(q, target) {
  if (!target.joined) return null;
  if (q.joined === target.joined) return { score: 100, kind: 'exact' };
  if (target.joined.startsWith(q.joined)) return { score: 90, kind: 'partial' };

  const scores = q.words.map(w => Math.max(...target.words.map(t => wordScore(w, t))));
  if (scores.every(s => s > 0)) {
    const average = scores.reduce((a, b) => a + b, 0) / scores.length;
    const fuzzy = scores.some(s => s < 0.9);
    return { score: average * 85, kind: fuzzy ? 'fuzzy' : 'partial' };
  }

  // Catches missing or extra spaces, such as "blue peak" for "Bluepeak"
  const typos = distance(q.joined, target.joined.slice(0, q.joined.length));
  if (typos <= allowed(q.joined.length)) return { score: 60 - typos * 5, kind: 'fuzzy' };
  return null;
}

function numberScore(raw, number) {
  const q = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (q.length < 4 || !/\d/.test(q)) return null;
  if (q === number) return { score: 110, reason: 'Company number' };
  if (number.includes(q)) return { score: 80, reason: 'Part of company number' };
  if (q.length >= 19 && distance(q, number) <= 2) {
    return { score: 70, reason: 'Close company number' };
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
      results.push({ company, score: 0, reason: '' });
      continue;
    }

    let best = numberScore(raw, entry.number);
    if (q.joined) {
      for (const [target, label, penalty] of [
        [entry.name, 'name', 0],
        [entry.old, 'old name', 5],
      ]) {
        const match = nameScore(q, target);
        if (match && (!best || match.score - penalty > best.score)) {
          best = {
            score: match.score - penalty,
            reason: `${LABELS[match.kind]} ${label}`,
          };
        }
      }
    }

    if (best && fullName(raw) === entry.full) best.score += 5;
    if (best) results.push({ company, ...best });
  }

  return results.sort(
    (a, b) => b.score - a.score || a.company.name.localeCompare(b.company.name)
  );
}