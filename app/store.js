// Dáta a výpočty. Bez DOM, aby sa dali testovať samostatne.

export const KEY = 'ciarky.v1';
export const COLORS = 6;
const DAY = 864e5;

const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// Poludnie, aby posun času (letný/zimný) nikdy nepreskočil deň.
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / DAY);
export const weekStart = s => addDays(s, -((parse(s).getDay() + 6) % 7));
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const fresh = () => ({
  v: 1,
  exercises: [
    { id: 'kliky', name: 'Kliky', color: 0, unit: 'reps', goal: null, hidden: false },
    { id: 'zhyby', name: 'Zhyby', color: 1, unit: 'reps', goal: null, hidden: false },
    { id: 'dipy', name: 'Dipy', color: 2, unit: 'reps', goal: null, hidden: false },
  ],
  sets: [],
  backup: null,
});

const isDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parse(s)) === s;
const posInt = (n, max = 9999) => Number.isFinite(+n) && +n >= 1 ? Math.min(max, Math.round(+n)) : null;

// Očistí načítané dáta (z pamäte aj zo zálohy). Vráti null, ak to nie je naša štruktúra.
export function sanitize(raw) {
  if (!raw || !Array.isArray(raw.exercises) || !Array.isArray(raw.sets)) return null;
  const ids = new Set();
  const exercises = raw.exercises.flatMap(e => {
    if (!e || typeof e.id !== 'string' || ids.has(e.id) || typeof e.name !== 'string' || !e.name.trim()) return [];
    ids.add(e.id);
    return [{
      id: e.id, name: e.name.trim().slice(0, 40),
      color: Number.isInteger(e.color) ? ((e.color % COLORS) + COLORS) % COLORS : 0,
      unit: e.unit === 'sec' ? 'sec' : 'reps',
      goal: posInt(e.goal), hidden: !!e.hidden,
    }];
  });
  const seen = new Set();
  const sets = raw.sets.flatMap(s => {
    const n = posInt(s?.n);
    if (!s || typeof s.id !== 'string' || seen.has(s.id) || !ids.has(s.ex) || !n || !isDay(s.d)) return [];
    seen.add(s.id);
    return [{ id: s.id, ex: s.ex, n, d: s.d, t: Number.isFinite(s.t) ? s.t : +parse(s.d) }];
  });
  return { v: 1, exercises, sets, backup: isDay(raw.backup) ? raw.backup : null };
}

// Obnova zo zálohy nič nemaže: pridá len to, čo v telefóne chýba.
export function merge(cur, inc) {
  const exIds = new Set(cur.exercises.map(e => e.id));
  const setIds = new Set(cur.sets.map(s => s.id));
  const sets = inc.sets.filter(s => !setIds.has(s.id));
  return {
    state: {
      ...cur,
      exercises: [...cur.exercises, ...inc.exercises.filter(e => !exIds.has(e.id))],
      sets: [...cur.sets, ...sets],
    },
    added: sets.length,
  };
}

export const byTime = (a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.t - b.t;
export const setsIn = (state, start, end, ex) =>
  state.sets.filter(s => s.d >= start && s.d <= end && (!ex || s.ex === ex)).sort(byTime);

// Súčty podľa cvikov: { id: { sum, count, max } }
export function tally(sets) {
  const out = {};
  for (const s of sets) {
    const t = out[s.ex] ??= { sum: 0, count: 0, max: 0 };
    t.sum += s.n; t.count++; t.max = Math.max(t.max, s.n);
  }
  return out;
}

// Opakovania a sekundy sa nikdy nemiešajú do jedného čísla.
export function sumUnits(state, sets) {
  const unit = Object.fromEntries(state.exercises.map(e => [e.id, e.unit]));
  const out = { reps: 0, sec: 0 };
  for (const s of sets) out[unit[s.ex]] += s.n;
  return out;
}

export function range(period, a) {
  if (period === 'day') return { start: a, end: a };
  if (period === 'week') { const start = weekStart(a); return { start, end: addDays(start, 6) }; }
  const d = parse(a), y = d.getFullYear(), m = d.getMonth();
  if (period === 'month') return { start: iso(new Date(y, m, 1, 12)), end: iso(new Date(y, m + 1, 0, 12)) };
  return { start: `${y}-01-01`, end: `${y}-12-31` };
}

export function shift(period, a, dir) {
  if (period === 'day') return addDays(a, dir);
  if (period === 'week') return addDays(weekStart(a), 7 * dir);
  const d = parse(a);
  return period === 'month'
    ? iso(new Date(d.getFullYear(), d.getMonth() + dir, 1, 12))
    : `${d.getFullYear() + dir}-01-01`;
}

// Stĺpce grafu: dni v týždni a mesiaci, mesiace v roku.
export function buckets(period, a) {
  const { start, end } = range(period, a);
  if (period === 'year') {
    const y = parse(a).getFullYear();
    return Array.from({ length: 12 }, (_, m) => range('month', `${y}-${pad(m + 1)}-01`));
  }
  return Array.from({ length: diffDays(start, end) + 1 }, (_, i) => {
    const d = addDays(start, i);
    return { start: d, end: d };
  });
}

// Predchádzajúce obdobie. Kým aktuálne obdobie beží, porovnáva sa len rovnako dlhá časť.
export function previous(period, a, today) {
  const cur = range(period, a), prev = range(period, shift(period, a, -1));
  const running = today >= cur.start && today < cur.end;
  if (!running) return { ...prev, partial: false };
  let end;
  if (period === 'year') {
    const t = parse(today), y = t.getFullYear() - 1;
    const last = new Date(y, t.getMonth() + 1, 0).getDate();
    end = `${y}-${pad(t.getMonth() + 1)}-${pad(Math.min(t.getDate(), last))}`;
  } else {
    end = addDays(prev.start, diffDays(cur.start, today));
    if (end > prev.end) end = prev.end;
  }
  return { start: prev.start, end, partial: true };
}

// Koľko dní po sebe je aspoň jedna séria. Dnešok bez tréningu ešte šnúru neruší.
export function streaks(state, today) {
  const days = [...new Set(state.sets.map(s => s.d))].filter(d => d <= today).sort();
  let best = 0, run = 0, prev = null;
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  const alive = prev && (prev === today || prev === addDays(today, -1));
  return { now: alive ? run : 0, best };
}

// Osobné rekordy cviku: najlepšia séria a najlepší deň (pri zhode platí prvý dátum).
export function records(state, ex) {
  let set = null;
  const days = {};
  for (const s of state.sets.filter(s => s.ex === ex).sort(byTime)) {
    if (!set || s.n > set.n) set = s;
    days[s.d] = (days[s.d] || 0) + s.n;
  }
  let day = null;
  for (const [d, n] of Object.entries(days)) if (!day || n > day.n) day = { d, n };
  return { set, day };
}

// Posledný tréning cviku pred daným dňom.
export function lastBefore(state, ex, day) {
  const past = state.sets.filter(s => s.ex === ex && s.d < day).sort(byTime);
  if (!past.length) return null;
  const d = past[past.length - 1].d;
  return { d, sets: past.filter(s => s.d === d) };
}

export const plural = (n, one, few, many) => n === 1 ? one : n >= 2 && n <= 4 ? few : many;

// Okrúhle maximum osi, aby sa dali čítať čiary mriežky.
export function niceMax(v) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10]) {
    const c = m * p;
    if (c >= v && c % 2 === 0) return c;
  }
  return 10 * p;
}

export function toCsv(state) {
  const ex = Object.fromEntries(state.exercises.map(e => [e.id, e]));
  const q = s => `"${String(s).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
  const rows = [...state.sets].sort(byTime).map(s => {
    const t = new Date(s.t);
    const time = iso(t) === s.d ? `${pad(t.getHours())}:${pad(t.getMinutes())}` : '';
    return [s.d, time, q(ex[s.ex].name), s.n, ex[s.ex].unit === 'sec' ? 'sekundy' : 'opakovania'].join(';');
  });
  return '\ufeff' + ['Dátum;Čas;Cvik;Počet;Jednotka', ...rows].join('\r\n');
}
