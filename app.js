import { parseCSV, buildIndex, search, toCSV, MAX_QUERY } from './search.js';

const $ = id => document.getElementById(id);
const PAGE = 20;

let index = [];
let allCompanies = [];
let headers = [];
let lastResults = [];
let limit = PAGE;
const sameName = new Map();

// Builds elements with textContent only, so CSV or search text is never run as HTML
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function highlight(text, query, fuzzyTerms = []) {
  const str = String(text ?? '');
  const exactSet = new Set(String(query ?? '').toLowerCase().match(/[a-z0-9]{2,}/g) || []);
  const fuzzySet = new Set(
    fuzzyTerms.map(t => t.toLowerCase()).filter(t => t.length >= 2 && !exactSet.has(t))
  );
  const terms = [...new Set([...exactSet, ...fuzzySet])].sort((a, b) => b.length - a.length);
  if (!terms.length) return [str];
  const re = new RegExp(`(${terms.join('|')})`, 'gi');
  return str.split(re).map((part, i) => {
    if (i % 2 === 0) return part;
    if (exactSet.has(part.toLowerCase())) return el('mark', { textContent: part });
    return el('mark', {
      className: 'fuzzy',
      title: 'Close spelling match',
      textContent: part,
    });
  });
}

function money(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  if (n < 1e5) return `₹${n.toLocaleString('en-IN')}`;
  const [size, unit] = n >= 1e7 ? [1e7, 'crore'] : [1e5, 'lakh'];
  return `₹${(n / size).toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${unit}`;
}

function date(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

const fact = (label, value) =>
  el('div', {}, el('dt', { textContent: label }), el('dd', { textContent: value }));

function downloadCSV(rows, filename) {
  if (!headers.length || !rows.length) return;
  const blob = new Blob([toCSV(headers, rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function bindTempCopy(button, getText, defaultLabel, okLabel) {
  let timer;
  button.onclick = async () => {
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(getText());
      button.textContent = okLabel;
    } catch {
      button.textContent = 'Copy manually from address/card';
    }
    timer = setTimeout(() => { button.textContent = defaultLabel; }, 2000);
  };
}

function card({ company: c, reason, field, matches = [] }, query) {
  const copy = el('button', { type: 'button', className: 'copy', textContent: 'Copy number' });
  bindTempCopy(copy, () => c.company_number, 'Copy number', 'Copied');

  const fuzzyWords = matches.map(m => m.to);
  const shared = sameName.get(c.name);
  const statusSlug = String(c.status ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-');

  let whyText = '';
  if (reason) {
    whyText = `Matched: ${reason.toLowerCase()}`;
    if (matches.length) {
      whyText += ` (${matches.map(m => `"${m.from}" → "${m.to}"`).join(', ')})`;
    }
  }

  return el('li', {},
    el('div', { className: 'top' },
      el('h2', {}, ...highlight(c.name, query, field === 'name' ? fuzzyWords : [])),
      el('span', { className: `status ${statusSlug}`, textContent: c.status })),
    ...(c.old_name
      ? [el('p', { className: 'old' },
          'Formerly ',
          ...highlight(c.old_name, query, field === 'old' ? fuzzyWords : []))]
      : []),
    ...(shared > 1
      ? [el('p', {
          className: 'same',
          textContent: `${shared} companies share this exact name. Check the state, incorporation date and company number.`,
        })]
      : []),
    el('dl', {},
      fact('State', c.state),
      fact('Incorporated', date(c.incorporated)),
      fact('Paid-up capital', money(c.paid_up_capital_inr))),
    el('div', { className: 'number' },
      el('span', { className: 'cin' }, ...highlight(c.company_number, query)),
      copy),
    ...(whyText ? [el('p', { className: 'why', textContent: whyText })] : [])
  );
}

function suggestion(label, action) {
  const button = el('button', { type: 'button', textContent: label });
  button.onclick = () => { action(); limit = PAGE; render(); };
  return button;
}

function showEmpty(query, filters) {
  const trimmed = query.trim();
  const hasAlnum = /[a-z0-9]/i.test(trimmed);
  let hint = 'Try fewer words, an old name, or part of the company number.';
  if (trimmed && !hasAlnum) {
    hint = 'Symbols alone cannot match a company. Try letters from the name or digits from the company number.';
  } else if (query.length >= MAX_QUERY) {
    hint = 'Only the first 100 characters are searched. Try the main words of the company name.';
  }

  const box = $('empty');
  box.replaceChildren(
    el('h2', { textContent: 'No company matches' }),
    el('p', { textContent: hint })
  );

  let foundByDroppingOne = false;
  for (const key of ['state', 'status']) {
    if (!filters[key]) continue;
    const n = search(index, query, { ...filters, [key]: '' }).length;
    if (n) {
      foundByDroppingOne = true;
      box.append(suggestion(`Remove ${key} filter (${n} found)`, () => { $(key).value = ''; }));
    }
  }

  if (!foundByDroppingOne && filters.state && filters.status) {
    const n = search(index, query, { state: '', status: '' }).length;
    if (n) {
      box.append(suggestion(`Remove both filters (${n} found)`, () => {
        $('state').value = '';
        $('status').value = '';
      }));
    }
  }

  const first = trimmed.split(/\s+/)[0];
  if (first && first !== trimmed) {
    const n = search(index, first, filters).length;
    if (n) {
      box.append(suggestion(`Search only the first word (${n} found)`, () => { $('q').value = first; }));
    }
  }

  box.append(suggestion('Clear all', reset));
}

function reset() {
  $('q').value = '';
  $('state').value = '';
  $('status').value = '';
}

function render() {
  const query = $('q').value;
  const filters = { state: $('state').value, status: $('status').value };
  lastResults = search(index, query, filters);
  const active = Boolean(query.trim() || filters.state || filters.status);

  $('results').replaceChildren(...lastResults.slice(0, limit).map(r => card(r, query)));
  $('results').hidden = !lastResults.length;
  $('empty').hidden = lastResults.length > 0;
  if (!lastResults.length) showEmpty(query, filters);

  const noun = lastResults.length === 1 ? 'company' : 'companies';
  $('count').textContent = `${lastResults.length} ${noun}${active ? ' found' : '. Type to search, or choose a filter.'}`;
  $('more').hidden = lastResults.length <= limit;
  $('clear').hidden = !active;
  $('share').hidden = !active;
  $('limit').hidden = query.length < MAX_QUERY;

  if (active && lastResults.length > 0) {
    $('dl-filtered').hidden = false;
    $('dl-filtered').textContent = `Download matches (${lastResults.length})`;
    $('dl-all').textContent = `Download all (${allCompanies.length})`;
  } else {
    $('dl-filtered').hidden = true;
    $('dl-all').textContent = `Download CSV (${allCompanies.length})`;
  }

  const params = new URLSearchParams(Object.entries({ q: query, ...filters }).filter(([, v]) => v));
  history.replaceState(null, '', params.size ? `?${params}` : location.pathname);
}

function fill(select, key, all) {
  const values = [...new Set(index.map(e => e.company[key]))].sort();
  select.append(
    new Option(all, ''),
    ...values.map(v => new Option(`${v} (${index.filter(e => e.company[key] === v).length})`, v))
  );
}

async function start() {
  try {
    const response = await fetch('companies.csv');
    if (!response.ok) throw new Error(response.status);
    allCompanies = parseCSV(await response.text());
    headers = allCompanies.length ? Object.keys(allCompanies[0]) : [];
    index = buildIndex(allCompanies);
  } catch {
    $('count').textContent = 'Could not load companies.csv. Run a local server (python3 -m http.server 8000) and refresh.';
    return;
  }

  for (const { company } of index) {
    sameName.set(company.name, (sameName.get(company.name) || 0) + 1);
  }
  fill($('state'), 'state', 'All states');
  fill($('status'), 'status', 'All statuses');

  const params = new URLSearchParams(location.search);
  for (const key of ['q', 'state', 'status']) $(key).value = (params.get(key) || '').slice(0, MAX_QUERY);
  for (const key of ['state', 'status']) if ($(key).selectedIndex < 0) $(key).value = '';

  $('dl-all').disabled = !allCompanies.length;
  $('dl-all').onclick = () => downloadCSV(allCompanies, 'companies.csv');
  $('dl-filtered').onclick = () => downloadCSV(lastResults.map(r => r.company), 'companies-filtered.csv');
  bindTempCopy($('share'), () => location.href, 'Copy share link', 'Link copied');

  let timer;
  $('q').oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { limit = PAGE; render(); }, 150);
  };
  $('state').onchange = $('status').onchange = () => { limit = PAGE; render(); };
  $('clear').onclick = () => { reset(); limit = PAGE; render(); };
  $('more').onclick = () => { limit += PAGE; render(); };

  document.querySelectorAll('.chip').forEach(chip => {
    chip.onclick = () => {
      clearTimeout(timer);
      $('q').value = chip.dataset.query;
      limit = PAGE;
      render();
    };
  });

  document.addEventListener('keydown', e => {
    if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) {
      e.preventDefault();
      $('q').focus();
    } else if (e.key === 'Escape' && document.activeElement === $('q') && $('q').value) {
      clearTimeout(timer);
      $('q').value = '';
      limit = PAGE;
      render();
    }
  });

  render();
}

start();