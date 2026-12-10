/* Huiz – Hungarian words, Serbian meanings.
   Data: words.json (class glossary + the book's glossary, exported by hu-lessons/shared/tools/export_quiz.py).
   A word has: hu, sr, pos, bk (chapter group of the book 1-8), optional end (endings), ex (example
   sentences [hu, sr]), and for words from class: c = 1, d (lesson date), t (topic).
   Progress lives in this browser only (localStorage key "huiz.v1"). */
(() => {
'use strict';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const STORE_KEY = 'huiz.v1';
const DEFAULTS = { deck: 'last', chapters: [], topic: '', mode: 'recall', dir: 'hu-sr', size: 20, timer: 60, phrases: true, classOnly: false };
const POS = { fn: 'noun', mn: 'adjective', ige: 'verb', hsz: 'adverb', kif: 'phrase', tn: 'place name',
  nm: 'pronoun', szn: 'numeral', ksz: 'conjunction', nu: 'postposition', nvl: 'article', 'egyéb': 'other word' };
const MODE_HINT = {
  recall: 'The word alone. Think of the meaning, then show it and say whether you knew it.',
  choice: 'The word alone first. Tap to see four meanings and pick one.',
};

let DATA = null;
let WORDS = [];
let store = loadStore();
let S = Object.assign({}, DEFAULTS, store.settings);
if (!Array.isArray(S.chapters)) S.chapters = [];
if (S.chapter && !S.chapters.length) S.chapters = [String(S.chapter)];             // older versions kept one chapter
delete S.chapter;
let round = null;
let lastRoundWords = null;

/* ---------- storage ---------- */
function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && typeof s === 'object') return { stats: s.stats || {}, settings: s.settings || {} };
    }
  } catch (e) { /* storage unavailable: keep everything in memory */ }
  return { stats: {}, settings: {} };
}
function saveStore() {
  store.settings = S;
  try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* ignore */ }
}
function isMiss(w) {
  const st = store.stats[w.id];
  return !!st && st.w > 0 && st.s < 2;   // missed, and not yet right twice in a row since
}
function record(w, right) {
  const st = store.stats[w.id] || { r: 0, w: 0, s: 0, t: 0 };
  if (right) { st.r++; st.s++; } else { st.w++; st.s = 0; }
  st.t = Date.now();
  store.stats[w.id] = st;
  saveStore();
}

/* ---------- helpers ---------- */
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function meaningTokens(sr) {
  return sr.toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/(^|\s)\d+\.\s*/g, ' ')
    .split(/[;,\/]|\s[–-]\s/)
    .map(t => t.replace(/[.!?„”"…]/g, '').trim())
    .filter(t => t.length > 2);          // drops the gender endings of "nov/a/o" and the like
}
function overlap(a, b) {
  for (const t of a.tok) if (b.tok.has(t)) return true;
  return false;
}
function fmtDate(d) {
  const dt = new Date(d + 'T12:00:00');
  return isNaN(dt) ? d : dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
const nf = n => n.toLocaleString('en-GB');
const plural = (n, one, many) => nf(n) + ' ' + (n === 1 ? one : many);
function show(id) {
  for (const s of ['home', 'quiz', 'done']) $('#' + s).hidden = s !== id;
  window.scrollTo(0, 0);
}

/* ---------- decks ---------- */
function eligible(w) { return S.phrases || w.g !== 'kif'; }
function inScope(w) { return !S.classOnly || !!w.c; }      // whole book, or only words from class
function deckWords(deck) {
  const L = DATA.lessons;
  let list;
  switch (deck) {
    case 'last': { const d = L[L.length - 1]; list = WORDS.filter(w => w.d === d); break; }
    case 'recent': { const ds = new Set(L.slice(-5)); list = WORDS.filter(w => ds.has(w.d)); break; }
    case 'chapter': {
      const picked = new Set(S.chapters.map(String));
      list = WORDS.filter(w => picked.has(String(w.bk)) && inScope(w));
      break;
    }
    case 'topic': list = WORDS.filter(w => w.t === S.topic); break;
    case 'misses': list = WORDS.filter(w => isMiss(w) && inScope(w)); break;
    default: list = WORDS.filter(inScope);
  }
  return list.filter(eligible);
}
function pickRound() {
  const stat = w => store.stats[w.id];
  const rank = w => (isMiss(w) ? 0 : stat(w) ? 2 : 1);          // missed first, then new, then known
  const pool = shuffle(deckWords(S.deck).slice());
  pool.sort((a, b) => rank(a) - rank(b) || ((stat(a) ? stat(a).t : 0) - (stat(b) ? stat(b).t : 0)));
  return shuffle(pool.slice(0, S.size));
}

/* ---------- home ---------- */
function chapterInfo(c) { return (DATA.bookChapters || {})[String(c)] || [String(c), '']; }
function fillSelects() {
  const box = $('#chapters');
  box.innerHTML = '';
  const chapters = [...new Set(WORDS.map(w => w.bk))].filter(Boolean).sort((a, b) => a - b);
  for (const c of chapters) {
    const info = chapterInfo(c);
    const label = document.createElement('label');
    label.className = 'chip';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = String(c);
    input.setAttribute('aria-label', (info[0].includes('–') ? 'Chapters ' : 'Chapter ') + info[0] + (info[1] ? ': ' + info[1] : ''));
    const text = document.createElement('span');
    text.textContent = info[0];
    label.append(input, text);
    box.append(label);
  }
  S.chapters = S.chapters.map(String).filter(c => chapters.map(String).includes(c));
  if (!S.chapters.length) {                                     // start on the chapter of the last lesson
    const count = new Map();
    for (const w of WORDS) if (w.d === DATA.lessons[DATA.lessons.length - 1]) count.set(w.bk, (count.get(w.bk) || 0) + 1);
    const top = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
    S.chapters = [String(top ? top[0] : chapters[0] || '')].filter(Boolean);
  }

  const tp = $('#topic');
  tp.innerHTML = '';
  const counts = new Map();
  for (const w of WORDS) counts.set(w.t, (counts.get(w.t) || 0) + 1);
  const topics = [...counts.keys()].filter(Boolean).sort((a, b) => a.localeCompare(b, 'hu'));
  for (const t of topics) {
    const o = document.createElement('option');
    o.value = t;
    o.textContent = DATA.topics[t] ? t + ' – ' + DATA.topics[t] : t;
    tp.append(o);
  }
  if (!topics.includes(S.topic)) S.topic = topics.includes('étel') ? 'étel' : (topics[0] || '');
  tp.value = S.topic;
}
function renderHome() {
  const L = DATA.lessons;
  $('#lastdate').textContent = L.length ? ', ' + fmtDate(L[L.length - 1]) : '';
  const fromClass = WORDS.filter(w => w.c).length;
  $('#dataline').textContent = plural(WORDS.length, 'word', 'words')
    + (fromClass < WORDS.length ? ', ' + nf(fromClass) + ' of them from class' : '');

  let chosenCount = 0;
  for (const el of $$('[data-count]')) {
    const deck = el.dataset.count;
    const n = deckWords(deck).length;
    el.textContent = nf(n);
    el.closest('.deck').classList.toggle('empty', n === 0);
    if (deck === S.deck) chosenCount = n;
  }
  for (const r of $$('input[name=deck]')) r.checked = r.value === S.deck;
  for (const c of $$('#chapters input')) c.checked = S.chapters.includes(c.value);
  const hint = $('#chapterhint');
  hint.innerHTML = '';
  for (const c of S.chapters.slice().sort((a, b) => a - b)) {
    const info = chapterInfo(c);
    const line = document.createElement('span');
    line.textContent = info[0] + (info[1] ? ': ' + info[1] : '');
    hint.append(line);
  }
  for (const r of $$('input[name=mode]')) r.checked = r.value === S.mode;
  for (const r of $$('input[name=dir]')) r.checked = r.value === S.dir;
  $('#size').value = String(S.size);
  $('#timerlen').value = String(S.timer);
  $('#phrases').checked = !!S.phrases;
  $('#classonly').checked = !!S.classOnly;
  $('#modehint').textContent = MODE_HINT[S.mode];

  const inSet = deckWords(S.deck);
  const doneSet = inSet.filter(w => store.stats[w.id]);
  const doneAll = WORDS.filter(w => store.stats[w.id]);
  $('#progress-set').textContent = 'This set has ' + plural(inSet.length, 'word', 'words') + ': '
    + nf(doneSet.length) + ' practised, ' + nf(doneSet.filter(isMiss).length) + ' to repeat.';
  $('#progress-all').textContent = 'All words: ' + nf(doneAll.length) + ' of ' + nf(WORDS.length) + ' practised, '
    + nf(doneAll.filter(isMiss).length) + ' to repeat.';
  $('#reset-set').disabled = !doneSet.length;
  $('#reset-all').disabled = !Object.keys(store.stats).length;

  const n = Math.min(S.size, chosenCount);
  const start = $('#start');
  start.disabled = n === 0;
  start.textContent = n === 0
    ? (S.deck === 'misses' ? 'No missed words to practise' : S.deck === 'chapter' && !S.chapters.length ? 'Pick a chapter first' : 'No words in this set')
    : 'Start with ' + plural(n, 'word', 'words');
}
function readSetup(e) {
  const pick = name => ($('input[name=' + name + ']:checked') || {}).value;
  if (e && e.target && e.target.closest && e.target.closest('#chapters')) {      // ticking a chapter chooses that set
    for (const r of $$('input[name=deck]')) r.checked = r.value === 'chapter';
  }
  S.deck = pick('deck') || S.deck;
  S.mode = pick('mode') || S.mode;
  S.dir = pick('dir') || S.dir;
  S.chapters = $$('#chapters input:checked').map(c => c.value);
  S.topic = $('#topic').value;
  S.size = parseInt($('#size').value, 10) || DEFAULTS.size;
  S.timer = parseInt($('#timerlen').value, 10) || 0;
  S.phrases = $('#phrases').checked;
  S.classOnly = $('#classonly').checked;
  saveStore();
  renderHome();
}

/* ---------- round ---------- */
function startRound(words) {
  if (!words.length) return;
  lastRoundWords = words;
  round = {
    queue: words.map(w => ({ w, retry: false })),
    i: 0, first: words.length, right: 0, missed: [], mode: S.mode, dir: S.dir, phase: 'ask', options: null,
  };
  show('quiz');
  try {
    if (!(history.state && history.state.huizRound)) history.pushState({ huizRound: true }, '');
  } catch (e) { /* ignore */ }
  showCard();
}
function current() { return round.queue[round.i]; }
function posLabel(w) {
  return w.pos.split('/').map(p => POS[p.trim()] || p.trim()).join(' / ');
}
function setWord(el, text, lang) {
  el.textContent = text;
  el.lang = lang;
}
function showCard() {
  const { w, retry } = current();
  round.phase = 'ask';
  round.options = null;
  const huFirst = round.dir === 'hu-sr';
  $('#progress').textContent = (round.i + 1) + ' of ' + round.queue.length;
  $('#pos').textContent = (huFirst ? posLabel(w) : 'in Hungarian?') + (retry ? ', second try' : '');
  const word = $('#word');
  const prompt = huFirst ? w.hu : w.sr;
  setWord(word, prompt, huFirst ? 'hu' : 'sr-Latn');
  word.classList.toggle('long', prompt.length > 13 && prompt.length <= 30);
  word.classList.toggle('longer', prompt.length > 30);
  $('#answer').hidden = true;
  const v = $('#verdict');
  v.textContent = '';
  v.className = 'verdict';
  $('#page').classList.remove('hurry');

  const actions = $('#actions');
  actions.className = 'actions';
  actions.innerHTML = '';
  if (round.mode === 'recall') {
    actions.append(button('Show the meaning', 'btn primary', () => reveal(false), true));
    startTimer(S.timer);
  } else {
    actions.append(button('Show four options', 'btn primary', showOptions, true));
    stopTimer(true);
  }
}
function button(label, cls, onClick, primary) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = label;
  if (primary) b.dataset.primary = '1';
  b.addEventListener('click', onClick);
  return b;
}
function fillAnswer(w) {
  const huFirst = round.dir === 'hu-sr';
  const m = $('#meaning');
  const text = huFirst ? w.sr : w.hu;
  setWord(m, text, huFirst ? 'sr-Latn' : 'hu');
  m.classList.toggle('long', text.length > 34);
  const e = $('#endings');
  e.textContent = w.end ? (huFirst ? '' : posLabel(w) + ': ') + w.end : (huFirst ? '' : posLabel(w));
  e.lang = 'hu';
  const x = $('#example');
  x.innerHTML = '';
  for (const [hu, sr] of (w.ex || []).slice(0, 2)) {
    const a = document.createElement('span'); a.lang = 'hu'; a.textContent = hu;
    const b = document.createElement('span'); b.lang = 'sr-Latn'; b.textContent = sr;
    x.append(a, b);
  }
  x.hidden = !x.childElementCount;
  $('#answer').hidden = false;
}

/* Recall */
function reveal(timeUp) {
  if (!round || round.phase !== 'ask' || round.mode !== 'recall') return;
  stopTimer(false);
  round.phase = 'shown';
  fillAnswer(current().w);
  if (timeUp) {
    const v = $('#verdict');
    v.textContent = 'Time is up.';
    v.className = 'verdict bad';
  }
  const actions = $('#actions');
  actions.className = 'actions pair';
  actions.innerHTML = '';
  actions.append(
    button('Didn’t know', 'btn no', () => answerRecall(false)),
    button('Knew it', 'btn primary', () => answerRecall(true), true));
}
function answerRecall(right) {
  if (!round || round.phase !== 'shown') return;
  settle(right);
  advance();
}

/* Four options */
function distractors(w, dir) {
  const text = x => (dir === 'hu-sr' ? x.sr : x.hu);
  const ok = x => x !== w && text(x) !== text(w) && !overlap(x, w);
  const pool = WORDS.filter(inScope);
  let cands = pool.filter(x => x.g === w.g && ok(x));
  if (cands.length < 3) cands = cands.concat(pool.filter(x => x.g !== w.g && ok(x)));
  const len = text(w).length;
  const scored = cands.map(x => ({
    x,
    s: (w.t && x.t === w.t ? 2 : 0) + (x.bk === w.bk ? 1 : 0) + (x.g === w.g ? 3 : 0)
      - Math.min(1.5, Math.abs(text(x).length - len) / 10) + Math.random() * 1.5,
  })).sort((a, b) => b.s - a.s);
  const out = [];
  for (const { x } of scored) {
    if (out.every(o => text(o) !== text(x) && !overlap(o, x))) out.push(x);
    if (out.length === 3) break;
  }
  return out;
}
function showOptions() {
  if (!round || round.phase !== 'ask' || round.mode !== 'choice') return;
  const { w } = current();
  round.phase = 'options';
  round.options = shuffle([w, ...distractors(w, round.dir)]);
  const huFirst = round.dir === 'hu-sr';
  const actions = $('#actions');
  actions.innerHTML = '';
  round.options.forEach((o, idx) => {
    const b = button(huFirst ? o.sr : o.hu, 'btn opt', () => answerChoice(idx));
    b.lang = huFirst ? 'sr-Latn' : 'hu';
    actions.append(b);
  });
}
function answerChoice(idx) {
  if (!round || round.phase !== 'options') return;
  const { w } = current();
  const picked = round.options[idx];
  const right = picked === w;
  round.phase = 'answered';
  const buttons = $$('#actions .opt');
  buttons.forEach((b, i) => {
    b.disabled = true;
    const o = round.options[i];
    if (o === w) { b.classList.add('right'); b.insertAdjacentHTML('beforeend', '<span class="tick" aria-label="correct">✓</span>'); }
    else if (i === idx) { b.classList.add('wrong'); b.insertAdjacentHTML('beforeend', '<span class="tick" aria-label="your answer, wrong">✗</span>'); }
  });
  fillAnswer(w);
  const v = $('#verdict');
  v.textContent = right ? 'Correct.' : 'Not this one.';
  v.className = 'verdict ' + (right ? 'good' : 'bad');
  settle(right);
  const last = round.i + 1 >= round.queue.length;
  const next = button(last ? 'Finish the round' : 'Next word', 'btn primary', advance, true);
  $('#actions').append(next);
  next.scrollIntoView({ block: 'nearest' });
}

/* shared */
function settle(right) {
  const item = current();
  record(item.w, right);
  if (!item.retry) {
    if (right) round.right++;
    else {
      round.missed.push(item.w);
      round.queue.push({ w: item.w, retry: true });   // comes back once at the end of the round
    }
  }
}
function advance() {
  if (!round) return;
  round.i++;
  if (round.i >= round.queue.length) finish();
  else { showCard(); window.scrollTo(0, 0); }
}
function finish() {
  stopTimer(true);
  const r = round;
  round = null;
  $('#score').textContent = r.right + ' of ' + r.first;
  $('#scoreline').textContent = r.right === r.first
    ? 'All known on the first try.'
    : 'known on the first try. ' + plural(r.missed.length, 'word goes', 'words go') + ' to “Words I missed”.';
  const list = $('#missed');
  list.innerHTML = '';
  for (const w of r.missed) {
    const li = document.createElement('li');
    const b = document.createElement('b'); b.lang = 'hu'; b.textContent = w.hu;
    const s = document.createElement('span'); s.lang = 'sr-Latn'; s.textContent = w.sr;
    li.append(b, s);
    list.append(li);
  }
  const any = r.missed.length > 0;
  list.hidden = !any;
  $('#missedlabel').hidden = !any;
  const am = $('#again-missed');
  am.hidden = !any;
  am.onclick = () => startRound(shuffle(r.missed.slice()));
  $('#again').className = any ? 'btn' : 'btn primary';
  show('done');
}
function goHome() {
  stopTimer(true);
  round = null;
  renderHome();
  show('home');
}

/* ---------- timer (Recall) ---------- */
let tick = null;
let deadline = 0;
const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function fmtClock(sec) { return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
function startTimer(sec) {
  stopTimer(true);
  if (!sec) return;
  const bar = $('#timerbar');
  const clock = $('#clock');
  $('#timer').hidden = reduceMotion;
  clock.hidden = false;
  deadline = Date.now() + sec * 1000;
  clock.textContent = fmtClock(sec);
  bar.style.transition = 'none';
  bar.style.transform = 'scaleX(1)';
  void bar.offsetWidth;
  bar.style.transition = 'transform ' + sec + 's linear';
  bar.style.transform = 'scaleX(0)';
  tick = setInterval(() => {
    const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    clock.textContent = fmtClock(left);
    $('#page').classList.toggle('hurry', left <= 10);
    if (left <= 0) reveal(true);
  }, 250);
}
function stopTimer(hide) {
  if (tick) { clearInterval(tick); tick = null; }
  const bar = $('#timerbar');
  const w = bar.getBoundingClientRect().width;
  const full = bar.parentElement.getBoundingClientRect().width || 1;
  bar.style.transition = 'none';
  bar.style.transform = 'scaleX(' + Math.min(1, w / full) + ')';   // freeze where it was
  if (hide) { $('#timer').hidden = true; $('#clock').hidden = true; }
}

/* ---------- wiring ---------- */
function wire() {
  const setup = $('#setup');
  setup.addEventListener('change', readSetup);
  setup.addEventListener('submit', e => {
    e.preventDefault();
    readSetup();
    startRound(pickRound());
  });
  $('#quit').addEventListener('click', () => {
    if (history.state && history.state.huizRound) history.back(); else goHome();
  });
  window.addEventListener('popstate', () => { if ($('#home').hidden) goHome(); });
  $('#again').addEventListener('click', () => startRound(pickRound()));
  $('#tohome').addEventListener('click', () => {
    if (history.state && history.state.huizRound) history.back(); else goHome();
  });

  // Resetting asks for a second tap, so a slip of the thumb costs nothing.
  function twoTap(button, label, armedLabel, action) {
    let armed = false;
    let timer = null;
    button.addEventListener('click', () => {
      if (!armed) {
        armed = true;
        button.textContent = armedLabel();
        timer = setTimeout(() => { armed = false; button.textContent = label; }, 4000);
        return;
      }
      clearTimeout(timer);
      armed = false;
      button.textContent = label;
      action();
      saveStore();
      renderHome();
    });
  }
  twoTap($('#reset-set'), 'Reset this set',
    () => 'Tap again: forget ' + plural(deckWords(S.deck).filter(w => store.stats[w.id]).length, 'word', 'words'),
    () => { for (const w of deckWords(S.deck)) delete store.stats[w.id]; });
  twoTap($('#reset-all'), 'Reset everything',
    () => 'Tap again: forget all ' + nf(Object.keys(store.stats).length),
    () => { store.stats = {}; });

  document.addEventListener('keydown', e => {
    if (!round || e.target.closest('select, input')) return;
    if (round.phase === 'options' && e.key >= '1' && e.key <= '4') {
      const i = Number(e.key) - 1;
      if (round.options[i]) { e.preventDefault(); answerChoice(i); }
    } else if (round.phase === 'shown' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      answerRecall(e.key === 'ArrowRight');
    } else if (e.key === ' ' && e.target === document.body) {
      const b = $('#actions [data-primary]');
      if (b) { e.preventDefault(); b.click(); }
    }
  });

  let installEvent = null;
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    installEvent = e;
    $('#install').hidden = false;
  });
  $('#install').addEventListener('click', async () => {
    if (!installEvent) return;
    installEvent.prompt();
    try { await installEvent.userChoice; } catch (e) { /* ignore */ }
    installEvent = null;
    $('#install').hidden = true;
  });
  window.addEventListener('appinstalled', () => { $('#install').hidden = true; });
}

async function boot() {
  wire();
  try {
    const res = await fetch('words.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    DATA = await res.json();
  } catch (e) {
    $('#dataline').textContent = '';
    $('#loaderror').hidden = false;
    return;
  }
  WORDS = DATA.words.map(w => Object.assign({}, w, {
    id: w.hu, g: w.pos.split('/')[0].trim(), tok: new Set(meaningTokens(w.sr)),
  }));
  fillSelects();
  if (S.deck === 'misses' && !deckWords('misses').length) S.deck = 'last';
  renderHome();
  $('#setup').hidden = false;

  const servable = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if ('serviceWorker' in navigator && servable) {
    try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) { /* not available here */ }
  }
}

boot();
})();
