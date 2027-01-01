import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../app/store.js';

const mk = rows => ({ ...S.fresh(), sets: rows.map(([ex, n, d], i) => ({ id: 's' + i, ex, n, d, t: i })) });

test('týždeň začína pondelkom, aj cez prelom roka', () => {
  assert.deepEqual(S.range('week', '2027-01-01'), { start: '2026-12-28', end: '2027-01-03' });
  assert.equal(S.weekStart('2027-01-03'), '2026-12-28');
  assert.equal(S.weekStart('2027-01-04'), '2027-01-04');
});
test('mesiac a rok, priestupný február, posuny', () => {
  assert.deepEqual(S.range('month', '2028-02-10'), { start: '2028-02-01', end: '2028-02-29' });
  assert.equal(S.shift('month', '2027-01-31', 1), '2027-02-01');
  assert.equal(S.shift('month', '2027-01-15', -1), '2026-12-01');
  assert.equal(S.buckets('month', '2027-01-15').length, 31);
  assert.equal(S.buckets('year', '2027-01-15').length, 12);
  assert.equal(S.buckets('week', '2027-03-28').length, 7); // zmena času
});
test('porovnanie berie rovnako dlhú časť minulého obdobia', () => {
  assert.deepEqual(S.previous('week', '2027-01-01', '2027-01-01'), { start: '2026-12-21', end: '2026-12-25', partial: true });
  assert.deepEqual(S.previous('week', '2026-12-25', '2027-01-01'), { start: '2026-12-14', end: '2026-12-20', partial: false });
  assert.equal(S.previous('month', '2027-03-30', '2027-03-30').end, '2027-02-28');
  assert.equal(S.previous('year', '2028-02-29', '2028-02-29').end, '2027-02-28');
});
test('súčty cvikov a oddelené sekundy', () => {
  const st = mk([['kliky', 10, '2027-01-01'], ['kliky', 15, '2027-01-01'], ['zhyby', 5, '2027-01-01']]);
  st.exercises.push({ id: 'plank', name: 'Plank', color: 3, unit: 'sec', goal: null, hidden: false });
  st.sets.push({ id: 'p', ex: 'plank', n: 90, d: '2027-01-01', t: 9 });
  assert.deepEqual(S.tally(st.sets).kliky, { sum: 25, count: 2, max: 15 });
  assert.deepEqual(S.sumUnits(st, st.sets), { reps: 30, sec: 90 });
});
test('dni po sebe', () => {
  const st = mk([['kliky', 1, '2026-12-28'], ['kliky', 1, '2026-12-29'], ['kliky', 1, '2026-12-30'], ['kliky', 1, '2026-12-31'], ['kliky', 1, '2026-12-20']]);
  assert.deepEqual(S.streaks(st, '2027-01-01'), { now: 4, best: 4 });
  assert.deepEqual(S.streaks(st, '2027-01-02'), { now: 0, best: 4 });
  assert.deepEqual(S.streaks(S.fresh(), '2027-01-02'), { now: 0, best: 0 });
});
test('rekordy a posledný tréning', () => {
  const st = mk([['kliky', 20, '2026-12-28'], ['kliky', 20, '2026-12-29'], ['kliky', 18, '2026-12-29'], ['zhyby', 9, '2026-12-30']]);
  const r = S.records(st, 'kliky');
  assert.equal(r.set.d, '2026-12-28'); assert.deepEqual(r.day, { d: '2026-12-29', n: 38 });
  assert.equal(S.lastBefore(st, 'kliky', '2026-12-29').d, '2026-12-28');
  assert.equal(S.lastBefore(st, 'dipy', '2026-12-29'), null);
});
test('obnova zo zálohy nič nezdvojí ani nezmaže', () => {
  const a = mk([['kliky', 10, '2027-01-01']]);
  const b = S.sanitize(JSON.parse(JSON.stringify({ ...a, sets: [...a.sets, { id: 'x', ex: 'dipy', n: 7, d: '2027-01-02', t: 1 }] })));
  const m = S.merge(a, b);
  assert.equal(m.added, 1); assert.equal(m.state.sets.length, 2); assert.equal(S.merge(m.state, b).added, 0);
});
test('poškodené dáta sa odfiltrujú', () => {
  assert.equal(S.sanitize({ foo: 1 }), null);
  const c = S.sanitize({ exercises: [{ id: 'a', name: ' X ', color: 99, unit: '?' }, null, { id: 'a', name: 'dup' }], sets: [{ id: '1', ex: 'a', n: -5, d: '2027-01-01' }, { id: '2', ex: 'a', n: 5, d: '2027-13-41' }, { id: '3', ex: 'nie', n: 5, d: '2027-01-01' }, { id: '4', ex: 'a', n: '12', d: '2027-01-01' }] });
  assert.equal(c.exercises.length, 1); assert.equal(c.exercises[0].name, 'X');
  assert.deepEqual(c.sets.map(s => [s.id, s.n]), [['4', 12]]);
});
test('os grafu a skloňovanie', () => {
  for (let v = 0; v < 3000; v++) { const m = S.niceMax(v); assert.ok(m >= v && m % 2 === 0, `${v} -> ${m}`); }
  assert.deepEqual([1, 2, 4, 5, 0].map(n => S.plural(n, 'séria', 'série', 'sérií')), ['séria', 'série', 'série', 'sérií', 'sérií']);
});
test('CSV', () => {
  const st = mk([['kliky', 10, '2027-01-01']]); st.exercises[0].name = '=A1;"x"';
  assert.match(S.toCsv(st), /2027-01-01;;"'=A1;""x""";10;opakovania/);
});
