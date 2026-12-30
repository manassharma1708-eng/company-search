# Company search

Live demo: [https://manassharma1708-eng.github.io/company-search/](https://company-search-chi-livid.vercel.app)

Search across 600 made-up Indian company records (10 states, 4 statuses, 90 old names, and 132 names shared by 2–5 companies). Built for CAs, lawyers, and business owners to find the right entity despite spelling mistakes, missing punctuation, old names, or partial company numbers.

## Key decisions
- **Zero-framework static site (HTML, CSS, JS):** 600 rows search directly in the browser (~11–49 ms per single query in `node:test`, 608 ms for the full 16-test suite), avoiding unnecessary servers, databases, or build steps.
- **Disambiguating shared names:** Because 132 names appear multiple times, every card shows state, incorporation date, colour-coded status, paid-up capital (lakh/crore), and monospace company number, plus a warning when a name is shared.
- **Status-aware tie-breaking:** Equal scores sort `Active` → `Amalgamated` → `Under Liquidation` → `Strike Off`, then fewer extra words, then name and company number. This fixed an issue in the initial test suite where `chandika textiles pvt ltd` ranked a `Strike Off` company (`U63241UP2023PTC100000`) #1 simply because it sat on row 1 of `companies.csv`, ahead of two `Active` companies with the exact same name.
- **Explainable matching:** Results label exact, partial, old-name, and close-spelling matches, explain which word fuzzy-matched (e.g. `"logo" → "logistics"`), and apply a subtle dashed underline to fuzzy words.
- **Recovery, sharing, and CSV export:** Zero-result states suggest removing filters or searching the first word; queries and filters persist in the URL with a **Copy share link** button; users can download either filtered matches or the full 600-row CSV (RFC 4180 quoted, round-trip tested).
- **Safety:** DOM elements are built with `textContent` only (no HTML injection from CSV or search input), invalid URL filter parameters are ignored, and queries are capped at 100 characters with a clear user hint.

## Scoring order
| Match type | Score |
| --- | --- |
| Exact company number | 110 |
| Exact current name (`Pvt`/`Ltd` ignored) | 100 (+5 if full legal suffix matches) |
| Exact old name | 95 (−5 penalty vs. current name) |
| Partial prefix match | 90 |
| All words matched / prefix / fuzzy (Damerau-Levenshtein) | up to 85 |
| Part of company number | 80 |
| Close company number (19+ chars, ≤2 edits) | 70 |
| Space-insensitive fuzzy fallback | 60 − 5 × edits |

Short words (<4 characters) get zero typo allowance to avoid noisy false matches.

## Run locally
- App: `python3 -m http.server 8000` (open `http://localhost:8000`)
- Tests: `node --test` (16 passing tests)

## Limits & next steps
- Larger datasets (lakhs or millions of MCA filings) would require server-side search and indexing (e.g. SQLite FTS5 or Postgres `pg_trgm`).
- Same-status exact-name ties currently break alphabetically by company number; ranking by paid-up capital or incorporation date would be a practical next improvement.
- Reordered words match, but are not separately boosted.
- Phonetic matching for Indian name variants (e.g. `Chaudhary`/`Chowdhury`) would be the next high-value upgrade.
- All company data is synthetic demonstration data.

## AI use
Built with AI assistance (Claude and Gemini). Full, unedited Markdown chat exports are in `ai-chats/`.
