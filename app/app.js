import * as S from './store.js';

/* ---------- pomôcky ---------- */
const $ = s => document.querySelector(s);
const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(k => k != null && k !== false));
  return el;
};
const ico = name => {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'), use = document.createElementNS(NS, 'use');
  svg.setAttribute('class', 'ico'); svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '#i-' + name); svg.append(use);
  return svg;
};
const MONTHS = ['január', 'február', 'marec', 'apríl', 'máj', 'jún', 'júl', 'august', 'september', 'október', 'november', 'december'];
const MONTHS_G = ['januára', 'februára', 'marca', 'apríla', 'mája', 'júna', 'júla', 'augusta', 'septembra', 'októbra', 'novembra', 'decembra'];
const DAYS = ['nedeľa', 'pondelok', 'utorok', 'streda', 'štvrtok', 'piatok', 'sobota'];
const DAYS_S = ['Ne', 'Po', 'Ut', 'St', 'Št', 'Pi', 'So'];
const cap = s => s[0].toUpperCase() + s.slice(1);
const shortDate = d => { const x = S.parse(d); return `${x.getDate()}. ${x.getMonth() + 1}.`; };
const fullDate = d => { const x = S.parse(d); return `${x.getDate()}. ${x.getMonth() + 1}. ${x.getFullYear()}`; };
const longDate = d => { const x = S.parse(d); return `${DAYS[x.getDay()]} ${x.getDate()}. ${MONTHS_G[x.getMonth()]}`; };
const dayName = d => d === today() ? 'Dnes' : d === S.addDays(today(), -1) ? 'Včera' : cap(longDate(d));
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const num = n => n.toLocaleString('sk-SK');
const fmt = (unit, n) => unit === 'sec' ? (n < 60 ? `${Math.round(n)} s` : clock(Math.round(n))) : num(n);
const nSets = n => `${n} ${S.plural(n, 'séria', 'série', 'sérií')}`;
const nDays = n => `${n} ${S.plural(n, 'deň', 'dni', 'dní')}`;
const unitWord = (unit, n) => unit === 'sec' ? 'výdrž spolu' : S.plural(n, 'opakovanie', 'opakovania', 'opakovaní');

/* ---------- stav ---------- */
const today = () => S.iso(new Date());
let state = load();
const ui = { tab: 'today', day: today(), seen: today(), period: 'week', anchor: today(), filter: 'all', pick: null, newId: null };

function load() {
  try { return S.sanitize(JSON.parse(localStorage.getItem(S.KEY))) ?? S.fresh(); } catch { return S.fresh(); }
}
function save() {
  try { localStorage.setItem(S.KEY, JSON.stringify(state)); } catch { toast('Nepodarilo sa uložiť. Telefón má plnú pamäť.'); }
}
const exOf = id => state.exercises.find(e => e.id === id);
const visible = () => state.exercises.filter(e => !e.hidden);

/* ---------- vykreslenie ---------- */
function render() {
  const view = $('#view');
  view.replaceChildren(...({ today: viewToday, stats: viewStats, more: viewMore })[ui.tab]().filter(Boolean));
  for (const b of document.querySelectorAll('.tabs button'))
    b.dataset.tab === ui.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  const on = view.querySelector('.week.on');
  if (on) on.parentElement.scrollLeft = on.offsetLeft - on.parentElement.offsetLeft;
  const chip = view.querySelector('.chips [aria-pressed=true]');
  if (chip) chip.parentElement.scrollLeft = chip.offsetLeft - chip.parentElement.clientWidth / 2 + chip.offsetWidth / 2;
  tick();
}
function go(tab) { ui.tab = tab; ui.pick = null; render(); scrollTo(0, 0); }

/* ---------- zápis ---------- */
function viewToday() {
  const sets = S.setsIn(state, ui.day, ui.day);
  const sum = S.sumUnits(state, sets), t = S.tally(sets);
  const main = sum.reps || !sum.sec ? 'reps' : 'sec';
  const run = S.streaks(state, today()).now;
  const max = { reps: 1, sec: 1 };
  for (const s of sets) { const u = exOf(s.ex).unit; max[u] = Math.max(max[u], s.n); }
  const fresh = ui.newId; ui.newId = null;

  return [
    h('header', { class: 'board' },
      h('div', { class: 'board-top' },
        h('h1', {}, dayName(ui.day)),
        ui.day !== today()
          ? h('button', { class: 'pill', type: 'button', onclick: () => { ui.day = today(); render(); } }, 'Späť na dnes')
          : run > 1 && h('p', { class: 'run' }, `${nDays(run)} po sebe`)),
      weekStrip(),
      h('div', { class: 'hero' },
        h('strong', {}, fmt(main, sum[main])),
        h('span', {}, h('b', {}, unitWord(main, sum[main])),
          sets.length ? nSets(sets.length) : 'zatiaľ bez série',
          main === 'reps' && sum.sec > 0 && ` · výdrž ${fmt('sec', sum.sec)}`)),
      sets.length
        ? h('div', { class: 'strokes' + (sets.length > 16 ? ' many' : '') }, sets.map(s => {
          const e = exOf(s.ex);
          return h('button', { type: 'button', 'aria-label': `${e.name} ${fmt(e.unit, s.n)}, upraviť`, onclick: () => openLog(e.id, s.id) },
            h('i', { class: s.id === fresh && 'new', style: `--v:${s.n / max[e.unit] * 100};background:var(--b${e.color})` }));
        }))
        : h('div', { class: 'strokes ghost', 'aria-hidden': 'true' }, [70, 52, 88, 60, 76].map(v => h('i', { style: `--v:${v}` }))),
      h('div', { class: 'foot' },
        h('span', {}, sets.length ? 'Jedna čiarka je jedna séria' : 'Ťukni na cvik a zapíš prvú sériu'),
        h('span', { 'data-rest': '' }))),
    installHint(),
    h('section', { class: 'list', 'aria-label': 'Cviky' },
      visible().map(e => exerciseRow(e, sets.filter(s => s.ex === e.id), t[e.id]?.sum ?? 0)),
      h('button', { class: 'textbtn', type: 'button', onclick: () => openExercise() }, ico('plus'), 'Pridať vlastný cvik')),
  ];
}

function exerciseRow(e, sets, sum) {
  const last = !sets.length && S.lastBefore(state, e.id, ui.day);
  const sub = sets.length ? sets.map(s => fmt(e.unit, s.n)).join(' · ')
    : last ? `Naposledy ${fmt(e.unit, last.sets.reduce((a, s) => a + s.n, 0))}, ${shortDate(last.d)}` : 'Zatiaľ bez záznamu';
  return h('button', { class: 'row', type: 'button', onclick: () => openLog(e.id) },
    h('span', { class: 'mark', style: `background:var(--c${e.color})` }),
    h('span', {}, h('h2', {}, e.name), h('p', {}, sub)),
    h('span', { class: 'sum' + (sum ? '' : ' zero') }, fmt(e.unit, sum), e.goal && h('small', {}, ` / ${fmt(e.unit, e.goal)}`)),
    h('span', { class: 'add' }, ico(e.goal && sum >= e.goal ? 'check' : 'plus')),
    e.goal && sum > 0 && h('span', { class: 'goal', style: `width:${Math.min(100, sum / e.goal * 100)}%;background:var(--c${e.color})` }));
}

function weekStrip() {
  const now = today(), cur = S.weekStart(now);
  const first = state.sets.reduce((a, s) => s.d < a ? s.d : a, ui.day);
  const weeks = Math.min(53, Math.max(4, S.diffDays(S.weekStart(first), cur) / 7 + 1));
  const from = S.addDays(cur, -7 * (weeks - 1));
  const perDay = {};
  for (const s of S.setsIn(state, from, now)) if (exOf(s.ex).unit === 'reps') perDay[s.d] = (perDay[s.d] || 0) + s.n; else perDay[s.d] ??= 1;
  const max = Math.max(1, ...Object.values(perDay));
  return h('div', { class: 'weeks' }, Array.from({ length: weeks }, (_, w) => {
    const start = S.addDays(from, 7 * w);
    return h('div', { class: 'week' + (S.weekStart(ui.day) === start ? ' on' : '') }, Array.from({ length: 7 }, (_, i) => {
      const d = S.addDays(start, i), v = perDay[d];
      return h('button', {
        class: 'day' + (v ? '' : ' none'), type: 'button', disabled: d > now, 'aria-pressed': String(d === ui.day),
        'aria-current': d === now && 'date', 'aria-label': `${longDate(d)}${v ? '' : ', bez záznamu'}`,
        onclick: () => { ui.day = d; render(); },
      }, DAYS_S[(i + 1) % 7], h('b', {}, String(S.parse(d).getDate())), h('i', { style: `--v:${v ? v / max * 100 : 0}` }));
    }));
  }));
}

// Pauza od poslednej série beží sama, netreba nič zapínať.
function tick() {
  const last = state.sets.reduce((a, s) => s.d === today() && s.t > a ? s.t : a, 0);
  const sec = (Date.now() - last) / 1000;
  const text = last && sec >= 0 && sec < 1200 ? `Pauza ${clock(sec)}` : '';
  for (const el of document.querySelectorAll('[data-rest]')) {
    const t = el.dataset.rest === '' && ui.day !== today() ? '' : text;
    if (el.textContent !== t) el.textContent = t;
  }
}
setInterval(tick, 1000);

function installHint() {
  const ios = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!ios || navigator.standalone || matchMedia('(display-mode: standalone)').matches) return null;
  return h('aside', { class: 'hint' }, h('div', {},
    h('b', {}, 'Najprv si appku daj na plochu'),
    'V Safari ťukni na Zdieľať a potom na Pridať na plochu. Zapisuj až odtiaľ, záznamy zo Safari sa do appky neprenesú.'));
}

/* ---------- spodný panel ---------- */
const sheet = $('#sheet');
function openSheet(title, color, body, doneLabel = 'Hotovo') {
  const grab = h('div', { class: 'grab' }, h('div', {},
    h('h2', { id: 'sheet-title' }, color != null && h('span', { class: 'mark', style: `background:var(--c${color})` }), title),
    h('button', { class: 'done', type: 'button', onclick: closeSheet }, doneLabel)));
  sheet.classList.remove('out');
  sheet.style.cssText = '';
  sheet.replaceChildren(h('div', { class: 'sheet-in' }, grab, body));
  if (!sheet.open) { sheet.showModal(); document.body.classList.add('locked'); }
  sheet.scrollTop = 0;
  document.activeElement?.blur?.();

  let y0 = null, t0 = 0;
  grab.onpointerdown = e => { if (e.target.closest('button')) return; y0 = e.clientY; t0 = e.timeStamp; grab.setPointerCapture(e.pointerId); };
  grab.onpointermove = e => { if (y0 != null) sheet.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`; };
  grab.onpointerup = grab.onpointercancel = e => {
    if (y0 == null) return;
    const dy = e.clientY - y0, fast = dy > 30 && dy / (e.timeStamp - t0) > .5; y0 = null;
    if (e.type === 'pointerup' && (dy > 110 || fast)) closeSheet();
    else { sheet.style.transition = 'transform .25s'; sheet.style.transform = ''; setTimeout(() => sheet.style.transition = '', 260); }
  };
}
function closeSheet() {
  if (!sheet.open || sheet.classList.contains('out')) return;
  sheet.classList.add('out');
  const note = sheet.querySelector('.toast'); // nech sa dá zmazanie vrátiť aj po zavretí
  if (note) document.body.append(note);
  setTimeout(() => {
    sheet.classList.remove('out'); sheet.close(); sheet.replaceChildren(); sheet.style.cssText = '';
    document.body.classList.remove('locked'); render();
  }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 190);
}
sheet.addEventListener('cancel', e => { e.preventDefault(); closeSheet(); });
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });

/* ---------- zápis série ---------- */
function openLog(exId, editId = null) {
  const e = exOf(exId), step = e.unit === 'sec' ? 5 : 1, ticks = e.unit === 'sec' ? 120 : 200, day = ui.day;
  const mine = () => state.sets.filter(s => s.ex === exId && s.d === day).sort(S.byTime);
  const last = S.lastBefore(state, exId, day);
  let value = mine().at(-1)?.n ?? last?.sets[0].n ?? (e.unit === 'sec' ? 30 : 10);
  let editing = editId, touching = false;

  const input = h('input', { type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '4', autocomplete: 'off', id: 'reps', 'aria-label': e.unit === 'sec' ? 'Počet sekúnd' : 'Počet opakovaní' });
  const ruler = h('div', { class: 'ruler', 'aria-hidden': 'true' }, Array.from({ length: ticks }, (_, i) => {
    const n = (i + 1) * step, k = i + 1;
    return h('i', { class: k % 5 === 0 && 'five', 'data-n': k % 10 === 0 && String(n) });
  }));
  const chips = h('div', { class: 'setchips' }), actions = h('div');
  const place = () => { ruler.scrollLeft = (Math.min(ticks, Math.max(1, Math.round(value / step))) - 1) * 14; };
  const set = (v, move = true) => {
    value = Math.min(9999, Math.max(1, v)); input.value = value;
    if (move) { touching = false; place(); }
  };

  for (const ev of ['pointerdown', 'touchstart', 'wheel']) ruler.addEventListener(ev, () => touching = true, { passive: true });
  ruler.addEventListener('scroll', () => {
    if (!touching) return;
    const k = Math.min(ticks, Math.max(1, Math.round(ruler.scrollLeft / 14) + 1));
    if (k * step !== value) set(k * step, false);
  }, { passive: true });
  // ťahanie myšou v počítači
  let drag = null;
  ruler.addEventListener('pointerdown', ev => { if (ev.pointerType === 'mouse') { drag = { x: ev.clientX, s: ruler.scrollLeft }; ruler.setPointerCapture(ev.pointerId); ruler.style.scrollSnapType = 'none'; } });
  ruler.addEventListener('pointermove', ev => { if (drag) ruler.scrollLeft = drag.s - (ev.clientX - drag.x); });
  ruler.addEventListener('pointerup', () => { if (drag) { drag = null; ruler.style.scrollSnapType = ''; } });

  const commit = () => set(parseInt(input.value.replace(/\D/g, ''), 10) || value);
  // hodnota platí už počas písania, pole sa prepíše až po odchode z neho
  input.addEventListener('input', () => {
    const n = parseInt(input.value.replace(/\D/g, ''), 10);
    if (n > 0) { value = Math.min(9999, n); touching = false; place(); }
  });
  input.addEventListener('focus', () => setTimeout(() => input.select()));
  input.addEventListener('blur', commit);
  input.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); commit(); submit(); input.blur(); } });

  function submit() {
    input.value = value;
    if (editing) {
      state.sets.find(s => s.id === editing).n = value;
      editing = null; save(); paint(); toast('Séria upravená');
      return;
    }
    const before = S.records(state, exId).set;
    const firstDay = !state.sets.some(s => s.ex === exId && s.d !== day);
    const s = { id: S.newId(), ex: exId, n: value, d: day, t: day === today() ? Date.now() : +S.parse(day) + mine().length * 1000 };
    state.sets.push(s); save(); ui.newId = s.id;
    paint(s.id); tick();
    $('#live').textContent = `Zapísané: ${e.name} ${fmt(e.unit, value)}`;
    if (before && !firstDay && value > before.n) toast(`Osobný rekord: ${fmt(e.unit, value)}`);
  }
  function remove() {
    const i = state.sets.findIndex(s => s.id === editing), [gone] = state.sets.splice(i, 1);
    editing = null; save(); paint(); tick();
    toast('Séria zmazaná', 'Vrátiť', () => {
      state.sets.push(gone); save();
      if (sheet.contains(chips)) paint(); else render();
      tick();
    });
  }
  function paint(newId) {
    const sets = mine(), sum = sets.reduce((a, s) => a + s.n, 0);
    chips.replaceChildren(...(sets.length ? [
      ...sets.map(s => h('button', {
        type: 'button', class: s.id === newId && 'new', 'aria-pressed': String(s.id === editing), 'aria-label': `Séria ${fmt(e.unit, s.n)}, upraviť`,
        onclick: () => { editing = editing === s.id ? null : s.id; if (editing) set(s.n); paint(); },
      }, fmt(e.unit, s.n))),
      h('span', { class: 'tot' }, 'spolu ', h('b', {}, fmt(e.unit, sum)), e.goal && ` / ${fmt(e.unit, e.goal)}`),
    ] : [h('p', {}, day === today() ? 'Dnes ešte bez série' : `${dayName(day)}, zatiaľ bez série`)]));
    const active = chips.querySelector('[aria-pressed=true]');
    chips.scrollLeft = active ? active.offsetLeft - 60 : chips.scrollWidth;
    actions.replaceChildren(editing
      ? h('div', { class: 'pair' },
        h('button', { class: 'btn danger', type: 'button', onclick: remove }, 'Zmazať'),
        h('button', { class: 'btn main', type: 'button', onclick: submit }, 'Uložiť zmenu'))
      : h('button', { class: 'btn main', type: 'button', onclick: submit }, 'Pridať sériu'));
  }

  openSheet(e.name, e.color, h('div', {},
    chips,
    h('div', { class: 'dial' },
      h('button', { type: 'button', 'aria-label': 'Menej', onclick: () => set(value - step) }, ico('minus')),
      input,
      h('button', { type: 'button', 'aria-label': 'Viac', onclick: () => set(value + step) }, ico('plus')),
      h('p', { class: 'unit' }, e.unit === 'sec' ? 'sekúnd' : 'opakovaní')),
    h('div', { class: 'ruler-wrap' }, ruler, h('span', { class: 'needle', style: `background:var(--c${e.color})` })),
    actions,
    h('div', { class: 'last' },
      h('span', {}, last && `Naposledy ${shortDate(last.d)}: ${last.sets.map(s => fmt(e.unit, s.n)).join(' · ')}`),
      h('span', { 'data-rest': 'sheet' }))));
  if (editing) value = state.sets.find(s => s.id === editing).n;
  set(value); paint(); tick();
}

/* ---------- cvik: nový a úprava ---------- */
function openExercise(id) {
  const e = id ? exOf(id) : null;
  const count = e ? state.sets.filter(s => s.ex === id).length : 0;
  const used = new Set(visible().map(x => x.color));
  const color = e?.color ?? [0, 1, 2, 3, 4, 5].find(c => !used.has(c)) ?? state.exercises.length % S.COLORS;
  const unit = e?.unit ?? 'reps';
  const names = ['oranžová', 'modrá', 'tyrkysová', 'žltá', 'fialová', 'ružová'];
  const name = h('input', { type: 'text', id: 'ex-name', maxlength: '40', autocomplete: 'off', placeholder: 'napríklad Drepy', value: e?.name });
  const goal = h('input', { type: 'text', id: 'ex-goal', inputmode: 'numeric', maxlength: '4', autocomplete: 'off', placeholder: 'bez cieľa', value: e?.goal });
  const err = h('p', { class: 'err', role: 'alert' });
  name.addEventListener('input', () => { err.textContent = ''; name.classList.remove('bad'); });
  const radio = (group, v, on, off) => { const r = h('input', { type: 'radio', name: group, value: v, disabled: off }); r.checked = on; return r; };

  const form = h('form', { class: 'form', novalidate: true, onsubmit: ev => {
    ev.preventDefault();
    const n = name.value.trim();
    const clash = state.exercises.some(x => x !== e && x.name.toLocaleLowerCase('sk') === n.toLocaleLowerCase('sk'));
    if (!n || clash) {
      err.textContent = n ? 'Cvik s týmto názvom už máš.' : 'Napíš názov cviku.';
      name.classList.add('bad'); name.focus(); return;
    }
    const data = {
      name: n, color: +form.elements.color.value, unit: form.elements.unit.value,
      goal: parseInt(goal.value.replace(/\D/g, ''), 10) || null,
    };
    if (e) Object.assign(e, data); else state.exercises.push({ id: S.newId(), hidden: false, ...data });
    save(); closeSheet(); toast(e ? 'Cvik uložený' : 'Cvik pridaný');
  } },
    h('label', {}, h('span', {}, 'Názov'), name, err),
    h('fieldset', {}, h('legend', {}, 'Farba čiarky'), h('div', { class: 'swatches' }, names.map((t, i) =>
      h('label', {}, radio('color', i, i === color), h('i', { style: `background:var(--c${i})` }), h('span', { class: 'sr' }, t))))),
    h('fieldset', {}, h('legend', {}, 'Čo sa počíta'), h('div', { class: 'two' },
      h('label', {}, radio('unit', 'reps', unit === 'reps', count > 0), 'Opakovania'),
      h('label', {}, radio('unit', 'sec', unit === 'sec', count > 0), 'Sekundy'))),
    h('label', {}, h('span', {}, 'Denný cieľ ', h('small', {}, '(nepovinné)')), goal),
    h('button', { class: 'btn main', type: 'submit' }, e ? 'Uložiť' : 'Pridať cvik'),
    e && h('div', { class: 'stack' },
      h('button', { class: 'btn', type: 'button', onclick: () => {
        e.hidden = !e.hidden; save(); closeSheet(); toast(e.hidden ? 'Cvik je skrytý, záznamy ostali' : 'Cvik je späť v zápise');
      } }, e.hidden ? 'Vrátiť do zápisu' : 'Skryť zo zápisu'),
      h('button', { class: 'btn danger', type: 'button', onclick: ev => {
        const b = ev.currentTarget;
        if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = count ? `Naozaj zmazať aj ${count} ${S.plural(count, 'sériu', 'série', 'sérií')}?` : 'Naozaj zmazať?'; return; }
        state.exercises = state.exercises.filter(x => x !== e);
        state.sets = state.sets.filter(s => s.ex !== e.id);
        if (ui.filter === e.id) ui.filter = 'all';
        save(); closeSheet(); toast('Cvik zmazaný');
      } }, 'Zmazať cvik')));
  openSheet(e ? 'Upraviť cvik' : 'Nový cvik', null, form, 'Zrušiť');
  if (!e) name.focus();
}

/* ---------- štatistiky ---------- */
const PERIODS = [['day', 'Deň'], ['week', 'Týždeň'], ['month', 'Mesiac'], ['year', 'Rok']];
function periodName(p, a) {
  const { start, end } = S.range(p, a), now = S.range(p, today()).start, x = S.parse(a);
  if (p === 'day') return dayName(a);
  if (p === 'week') return start === now ? 'Tento týždeň' : start === S.addDays(now, -7) ? 'Minulý týždeň' : `${shortDate(start)} – ${shortDate(end)}`;
  return p === 'month' ? `${cap(MONTHS[x.getMonth()])} ${x.getFullYear()}` : String(x.getFullYear());
}

function viewStats() {
  const now = today(), { period: p, anchor: a } = ui, r = S.range(p, a);
  const ex = ui.filter === 'all' ? null : exOf(ui.filter), unit = ex?.unit ?? 'reps';
  const sets = S.setsIn(state, r.start, r.end, ex?.id);
  const counted = ex ? sets : sets.filter(s => exOf(s.ex).unit === 'reps');
  const total = counted.reduce((n, s) => n + s.n, 0);
  const withData = state.exercises.filter(e => !e.hidden || state.sets.some(s => s.ex === e.id));

  // porovnanie
  const inRange = (s, e) => { const u = S.sumUnits(state, S.setsIn(state, s, e, ex?.id)); return u[unit]; };
  let note = '';
  if (p === 'day') {
    const days = new Set(S.setsIn(state, S.addDays(a, -30), S.addDays(a, -1), ex?.id).filter(s => exOf(s.ex).unit === unit).map(s => s.d));
    if (days.size && total) {
      const avg = Math.round(inRange(S.addDays(a, -30), S.addDays(a, -1)) / days.size), d = total - avg;
      note = d === 0 ? 'Presne tvoj bežný deň' : `O ${fmt(unit, Math.abs(d))} ${d > 0 ? 'viac' : 'menej'} ako tvoj bežný deň`;
    }
  } else {
    const pr = S.previous(p, a, now), before = inRange(pr.start, pr.end), d = total - before;
    const who = { week: 'týždeň', month: 'mesiac', year: 'rok' }[p];
    const ref = pr.partial ? `minulý ${who} v rovnakom čase` : `${who} predtým`;
    if (before) note = d === 0 ? `Rovnako ako ${ref}` : `O ${fmt(unit, Math.abs(d))} ${d > 0 ? 'viac' : 'menej'} ako ${ref}`;
  }

  // stĺpce
  const order = state.exercises.map(e => e.id);
  const cols = p === 'day'
    ? counted.map(s => ({ parts: [s], label: fmt(unit, s.n), set: s }))
    : S.buckets(p, a).map((b, i) => {
      const t = S.tally(counted.filter(s => s.d >= b.start && s.d <= b.end));
      const d = S.parse(b.start).getDate();
      return {
        ...b, parts: order.filter(id => t[id]).map(id => ({ ex: id, n: t[id].sum })),
        label: p === 'week' ? DAYS_S[(i + 1) % 7] : p === 'month' ? (d % 7 === 1 ? `${d}.` : '') : cap(MONTHS[i]).slice(0, 1),
        now: now >= b.start && now <= b.end,
      };
    });
  const value = c => c.parts.reduce((n, x) => n + x.n, 0);
  const top = S.niceMax(Math.max(0, ...cols.map(value)));

  const big = h('strong'), line = h('p'), more = h('div', { class: 'more' });
  const plot = h('div', { class: 'plot' + (p === 'day' ? ' sets' : '') });
  const paint = () => {
    const c = cols[ui.pick];
    plot.classList.toggle('picked', !!c);
    [...plot.querySelectorAll('.col')].forEach((el, i) => { el.classList.toggle('on', i === ui.pick); el.setAttribute('aria-pressed', String(i === ui.pick)); });
    big.textContent = fmt(unit, c ? value(c) : total);
    if (!c) { line.textContent = unitWord(unit, total); more.textContent = note; return; }
    if (p === 'day') {
      const t = new Date(c.set.t), timed = S.iso(t) === c.set.d && t.getHours() + t.getMinutes() + t.getSeconds() > 0;
      line.textContent = `${exOf(c.set.ex).name}, ${ui.pick + 1}. séria`;
      more.textContent = timed ? `Zapísané o ${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')}` : '';
      return;
    }
    line.textContent = p === 'year' ? cap(MONTHS[S.parse(c.start).getMonth()]) : cap(longDate(c.start));
    more.replaceChildren(
      !ex && c.parts.length > 0 && h('span', {}, c.parts.map(x => `${exOf(x.ex).name} ${num(x.n)}`).join(' · ')) || '',
      c.start <= now && h('button', { type: 'button', onclick: () => {
        if (p === 'year') { ui.period = 'month'; ui.anchor = c.start; ui.pick = null; render(); } else { ui.day = c.start; go('today'); }
      } }, p === 'year' ? 'Otvoriť mesiac' : 'Otvoriť deň') || '');
  };
  plot.append(
    ...[0, .5, 1].map(f => h('div', { class: 'grid', style: `bottom:${f * 100}%` }, h('span', {}, f ? fmt(unit, top * f) : ''))),
    ...cols.map((c, i) => h('button', {
      class: 'col', type: 'button', 'aria-label': `${p === 'day' ? exOf(c.set.ex).name : p === 'year' ? MONTHS[i] : longDate(c.start)}: ${fmt(unit, value(c))}`,
      onclick: ev => { if (ev.detail === 0) { ui.pick = ui.pick === i ? null : i; paint(); } },
    }, [...c.parts].reverse().map(x => h('i', { style: `height:calc(${x.n / top * 100}% - ${c.parts.length > 1 ? 2 : 0}px);background:var(--b${exOf(x.ex).color})` })))));
  if (!total) plot.append(h('p', { class: 'nodata' }, 'V tomto období nie je žiadny záznam'));

  // výber stĺpca ťuknutím alebo prejdením prsta
  let was = null, moved = false, down = false;
  const hit = ev => { const b = plot.querySelector('.col'); if (!b) return null; const i = Math.floor((ev.clientX - plot.getBoundingClientRect().left) / b.offsetWidth); return i >= 0 && i < cols.length ? i : null; };
  plot.onpointerdown = ev => { down = true; moved = false; was = ui.pick; const i = hit(ev); if (i != null) { ui.pick = i; paint(); } };
  plot.onpointermove = ev => { if (!down) return; const i = hit(ev); if (i != null && i !== ui.pick) { moved = true; ui.pick = i; paint(); } };
  plot.onpointerup = () => { if (down && !moved && was === ui.pick) { ui.pick = null; paint(); } down = false; };
  plot.onpointercancel = plot.onpointerleave = () => { down = false; };

  const set = patch => { Object.assign(ui, { pick: null }, patch); render(); };
  const board = h('header', { class: 'board' },
    h('h1', { class: 'sr' }, 'Štatistiky'),
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Obdobie' }, PERIODS.map(([k, t]) =>
      h('button', { type: 'button', 'aria-pressed': String(k === p), onclick: () => set({ period: k, anchor: a > now ? now : S.range(p, a).start <= now && S.range(p, a).end >= now ? now : a }) }, t))),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Cvik' },
      h('button', { type: 'button', 'aria-pressed': String(!ex), onclick: () => set({ filter: 'all' }) }, 'Všetko'),
      withData.map(e => h('button', { type: 'button', 'aria-pressed': String(e === ex), onclick: () => set({ filter: e.id }) }, h('i', { style: `background:var(--b${e.color})` }), e.name))),
    h('div', { class: 'period' },
      h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Predchádzajúce obdobie', onclick: () => set({ anchor: S.shift(p, a, -1) }) }, ico('left')),
      h('h2', {}, periodName(p, a)),
      h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Nasledujúce obdobie', disabled: r.end >= now, onclick: () => set({ anchor: S.shift(p, a, 1) }) }, ico('right'))),
    h('div', { class: 'stat-hero', 'aria-live': 'polite' }, big, line, more),
    h('div', { class: 'chart' }, plot,
      h('div', { class: 'axis' + (p === 'day' ? ' sets' : ''), 'aria-hidden': 'true' }, cols.map(c => h('span', { class: c.now && 'now' }, p === 'day' && cols.length > 12 ? '' : c.label)))));
  paint();

  // tabuľka
  const t = S.tally(sets), rows = state.exercises.filter(e => t[e.id]);
  const mark = e => h('i', { style: `background:var(--c${e.color})` });
  const out = [board];
  if (rows.length) out.push(h('section', { class: 'block' }, h('h2', {}, 'Podľa cvikov'),
    h('table', {}, h('thead', {}, h('tr', {}, ['Cvik', 'Série', 'Najviac', 'Priemer', 'Spolu'].map(x => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, rows.map(e => h('tr', {},
        h('td', {}, mark(e), e.name), h('td', {}, String(t[e.id].count)), h('td', {}, fmt(e.unit, t[e.id].max)),
        h('td', {}, e.unit === 'sec' ? fmt('sec', t[e.id].sum / t[e.id].count) : (t[e.id].sum / t[e.id].count).toLocaleString('sk-SK', { maximumFractionDigits: 1 })),
        h('td', {}, h('b', {}, fmt(e.unit, t[e.id].sum))))))),
    !ex && rows.some(e => e.unit === 'sec') && rows.some(e => e.unit === 'reps') && h('p', { class: 'note', style: 'margin-top:10px' }, 'Cviky na čas sa do súčtu opakovaní ani do grafu nerátajú. Ich graf uvidíš, keď ich vyberieš hore.')));

  if (p !== 'day' && total) {
    const perDay = {};
    for (const s of counted) perDay[s.d] = (perDay[s.d] || 0) + s.n;
    const days = Object.keys(perDay), best = days.reduce((m, d) => perDay[d] > perDay[m] ? d : m);
    const possible = S.diffDays(r.start, r.end < now ? r.end : now) + 1, st = S.streaks(state, now);
    const fact = (k, v, s) => h('div', {}, h('dt', {}, k), h('dd', {}, v, s && h('small', {}, ' ' + s)));
    out.push(h('section', { class: 'block' }, h('h2', {}, 'Ako ti to ide'), h('dl', { class: 'facts' },
      fact('Dni s tréningom', String(days.length), `z ${possible}`),
      fact('Priemer na tréning', fmt(unit, Math.round(total / days.length))),
      fact('Najlepší deň', fmt(unit, perDay[best]), shortDate(best)),
      fact('Najdlhšia šnúra', String(st.best), `${S.plural(st.best, 'deň', 'dni', 'dní')} po sebe`))));
  }

  const rec = withData.filter(e => !ex || e === ex).map(e => [e, S.records(state, e.id)]).filter(([, x]) => x.set);
  if (rec.length) out.push(h('section', { class: 'block' }, h('h2', {}, 'Osobné rekordy'),
    h('table', {}, h('thead', {}, h('tr', {}, ['Cvik', 'V jednej sérii', 'Za deň'].map(x => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, rec.map(([e, x]) => h('tr', {}, h('td', {}, mark(e), e.name),
        h('td', {}, h('b', {}, fmt(e.unit, x.set.n)), h('small', {}, fullDate(x.set.d))),
        h('td', {}, h('b', {}, fmt(e.unit, x.day.n)), h('small', {}, fullDate(x.day.d)))))))));
  return out;
}

/* ---------- nastavenia ---------- */
function viewMore() {
  const pick = h('input', { type: 'file', accept: '.json,application/json', hidden: true, id: 'restore', onchange: restore });
  const list = [...state.exercises.filter(e => !e.hidden), ...state.exercises.filter(e => e.hidden)];
  return [
    h('header', { class: 'board' }, h('div', { class: 'board-top' }, h('h1', {}, 'Nastavenia'))),
    h('section', { class: 'block' }, h('h2', {}, 'Cviky'),
      list.map((e, i) => h('div', { class: 'set-row' + (e.hidden ? ' off' : '') },
        h('button', { class: 'iconbtn', type: 'button', 'aria-label': `Posunúť ${e.name} vyššie`, disabled: i === 0 || e.hidden, onclick: () => {
          const above = list[i - 1], rest = state.exercises.filter(x => x !== e);
          rest.splice(rest.indexOf(above), 0, e); state.exercises = rest; save(); render();
        } }, ico('up')),
        h('button', { type: 'button', onclick: () => openExercise(e.id) }, h('span', { class: 'mark', style: `background:var(--c${e.color})` }),
          h('span', {}, h('b', {}, e.name), h('small', {}, [e.hidden ? 'skrytý' : e.unit === 'sec' ? 'na čas' : 'opakovania', e.goal && `cieľ ${fmt(e.unit, e.goal)} denne`].filter(Boolean).join(' · ')))),
        ico('right'))),
      h('button', { class: 'textbtn', type: 'button', onclick: () => openExercise() }, ico('plus'), 'Pridať vlastný cvik')),
    h('section', { class: 'block' }, h('h2', {}, 'Záloha'),
      h('p', { class: 'note' }, `Všetko je uložené len v tomto telefóne. Zálohu si občas odlož do Súborov, pri výmene telefónu ju obnovíš.${state.backup ? ` Posledná záloha: ${fullDate(state.backup)}.` : ''}`),
      h('div', { class: 'stack' },
        h('button', { class: 'btn main', type: 'button', onclick: backup }, 'Uložiť zálohu'),
        h('button', { class: 'btn', type: 'button', onclick: () => pick.click() }, 'Obnoviť zo zálohy'),
        h('button', { class: 'btn', type: 'button', disabled: !state.sets.length, onclick: () => give(`ciarky-${today()}.csv`, S.toCsv(state), 'text/csv') }, 'Exportovať do tabuľky'), pick)),
  ];
}

// V iPhone otvorí ponuku Zdieľať (Súbory, AirDrop, mail), inde súbor stiahne.
async function give(name, text, type) {
  const file = new File([text], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(file);
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}
async function backup() {
  const day = today();
  if (await give(`ciarky-zaloha-${day}.json`, JSON.stringify({ ...state, backup: day }), 'application/json')) { state.backup = day; save(); render(); }
}
async function restore(ev) {
  const file = ev.target.files[0]; if (!file) return;
  let data = null;
  try { data = S.sanitize(JSON.parse(await file.text())); } catch { /* nie je to JSON */ }
  if (!data) { toast('Toto nie je záloha z Čiarok'); return; }
  const m = S.merge(state, data);
  state = m.state; save(); render();
  toast(m.added ? `Pridané zo zálohy: ${nSets(m.added)}` : 'Zo zálohy už máš všetko');
}

/* ---------- hlásenie ---------- */
let toastTimer;
function toast(text, action, fn) {
  document.querySelector('.toast')?.remove(); clearTimeout(toastTimer);
  const el = h('div', { class: 'toast', role: 'status' }, h('span', {}, text),
    action && h('button', { type: 'button', onclick: () => { el.remove(); fn(); } }, action));
  const host = () => sheet.open && !sheet.classList.contains('out') ? sheet : document.body;
  host().append(el);
  toastTimer = setTimeout(() => el.remove(), action ? 6000 : 2600);
}

/* ---------- štart ---------- */
document.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if (!b) return;
  // ťuknutie v spodnom menu vráti zápis aj štatistiky na aktuálny deň
  if (b.dataset.tab === 'stats' || ui.tab === 'today') ui.anchor = today();
  if (b.dataset.tab === 'today' && ui.tab === 'today') ui.day = today();
  go(b.dataset.tab);
});
// po polnoci sa appka sama prepne na nový deň
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const now = today();
  if (now !== ui.seen) {
    if (ui.day === ui.seen) ui.day = now;
    if (ui.anchor === ui.seen) ui.anchor = now;
    ui.seen = now;
    if (!sheet.open) render();
  }
  tick();
});
addEventListener('storage', e => { if (e.key === S.KEY) { state = load(); if (!sheet.open) render(); } });
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
