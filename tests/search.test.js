import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCSV, buildIndex, search, toCSV } from '../search.js';

const companies = parseCSV(readFileSync(new URL('../companies.csv', import.meta.url), 'utf8'));
const index = buildIndex(companies);
const top = q => search(index, q)[0];

test('loads all 600 companies', () => assert.equal(companies.length, 600));

test('handles a spelling mistake', () => {
  assert.match(top('manthn logistcs').company.name, /^Manthan Logistics/);
});

test('ignores Pvt and Ltd and ranks Active matches above Strike Off', () => {
  const byPvtLtd = search(index, 'chandika textiles pvt ltd');
  const byBare = search(index, 'chandika textiles');
  const numbers = byPvtLtd.map(r => r.company.company_number);

  assert.deepEqual(
    new Set(numbers),
    new Set(byBare.map(r => r.company.company_number))
  );
  assert.equal(byPvtLtd[0].reason, 'Exact name');
  assert.equal(byPvtLtd[0].company.status, 'Active');
  assert.equal(byPvtLtd[1].company.status, 'Active');
  assert.ok(numbers.indexOf('U63241UP2023PTC100000') > 1);
});

test('finds by old name', () => {
  const result = top('everline foods');
  assert.equal(result.company.company_number, 'U91543WB1991PTC100411');
  assert.equal(result.reason, 'Exact old name');
});

test('handles a missing or extra space', () => {
  assert.match(top('blue peak infra').company.name, /^Bluepeak Infra/);
});

test('finds a number typed with spaces in lowercase', () => {
  assert.equal(top('u63241 up 2023 ptc 100000').company.company_number, 'U63241UP2023PTC100000');
});

test('returns every company sharing a name', () => {
  const numbers = search(index, 'kaveriya trading').map(r => r.company.company_number);
  assert.ok(numbers.length >= 5);
});

test('applies state and status filters', () => {
  const results = search(index, 'manthan', { state: 'Telangana', status: 'Active' });
  assert.ok(results.length > 0);
  assert.ok(results.every(r => r.company.state === 'Telangana' && r.company.status === 'Active'));
});

test('empty input lists everything', () => assert.equal(search(index, ' ').length, 600));

test('nonsense, symbols and very long input do not break it', () => {
  for (const q of ['zzzzqqqq', '@@@', 'ltd', 'x'.repeat(5000)]) {
    assert.deepEqual(search(index, q), []);
  }
});

test('ranks the fully typed name first', () => {
  assert.equal(top('manthan logistics pvt ltd').company.name, 'Manthan Logistics Private Limited');
  assert.equal(top('manthan logistics limited').company.name, 'Manthan Logistics Limited');
});

test('breaks score ties with Active companies above Amalgamated', () => {
  assert.equal(top('manthan logo').company.status, 'Active');
});

test('explains which query word fuzzy-matched', () => {
  const match = search(index, 'manthan logo').find(r => /^Manthan Logistics/.test(r.company.name));
  assert.ok(match.matches.some(m => m.from === 'logo' && m.to === 'logistics'));
});

test('matches reordered words', () => {
  const results = search(index, 'logistics manthan');
  assert.ok(results.length > 0);
  assert.match(results[0].company.name, /^Manthan Logistics/);
});

test('round-trips CSV values with commas, quotes and newlines', () => {
  const headers = ['company_number', 'name', 'notes'];
  const sample = [{ company_number: 'U12345', name: 'Acme, "India" Ltd', notes: 'Line 1\nLine 2' }];
  assert.deepEqual(parseCSV(toCSV(headers, sample)), sample);
});

test('handles unknown filter values safely', () => {
  assert.deepEqual(search(index, '', { state: 'NonExistent' }), []);
  assert.ok(search(index, 'kaveriya trading', { state: '' }).length >= 5);
});