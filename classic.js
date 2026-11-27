const classicMode = new URLSearchParams(location.search).has('classic');

const HOUR0 = 6, HOUR1 = 24, ANCHOR = '2026-10-26', CACHE = 'pribor-v1';
const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
// check: можно отметить, count: идёт в счёт недели, flood: цвет экрана, пока блок идёт
const KINDS = {
  code: {label: 'Код без ИИ', check: 1, count: 1, flood: '#1236D6'},
  english: {label: 'Английский', check: 1, count: 1, flood: '#0B6E7F'},
  edit: {label: 'Монтаж', check: 1, count: 1, flood: '#5A2BC2'},
  task: {label: 'Дело', check: 1, count: 1, flood: '#2A4673'},
  people: {label: 'Встреча с людьми', check: 1, count: 1, flood: '#7A45E6'},
  sport: {label: 'Спорт', check: 1, flood: '#0A6B5C'},
  class: {label: 'Пара', flood: '#1A2152'},
  duty: {label: 'ВУЦ', flood: '#1A2152'},
};
const EMPTY = {anchor: ANCHOR, goals: [], deadlines: [], dreams: [], notes: ''};

const S = {plan: {a: {items: []}, b: {items: []}}, days: {}, settings: null, ready: false};
let sel = ymd(new Date()), view = 'day', heroKey = '', centered = '', heroNow = null;

// ?wall: страница работает обоями, панель задач перекрывает низ экрана
if (new URLSearchParams(location.search).has('wall')) {
  document.documentElement.style.setProperty('--taskbar', '48px');
  // Lively передаёт ввод в обои дважды: повтор того же события сразу за первым отбрасываем
  const last = {};
  const once = (stream, id, e) => {
    const t = performance.now(), prev = last[stream];
    last[stream] = {id, t};
    if (prev && prev.id === id && t - prev.t < 60) { e.preventDefault(); e.stopImmediatePropagation(); }
  };
  addEventListener('beforeinput', e => once('input', `${e.inputType}:${e.data}`, e), true);
  addEventListener('keydown', e => { if (!e.repeat) once('key', e.code, e); }, true);
}

const $ = id => document.getElementById(id);
function pad(n) { return String(n).padStart(2, '0'); }
function ymd(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); }
function addDays(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); }
const wd = s => (parse(s).getDay() + 6) % 7;
const monday = s => addDays(s, -wd(s));
const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fromMin = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const short = t => t.replace(/^0/, '');
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const cfg = () => ({...EMPTY, ...S.settings});
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
const num = n => String(Math.round(n * 10) / 10).replace('.', ',');
function plural(n, a, b, c) { const m = Math.abs(n) % 100, k = m % 10; return m > 10 && m < 20 ? c : k > 1 && k < 5 ? b : k === 1 ? a : c; }
const fmt = (s, o) => new Intl.DateTimeFormat('ru', o).format(parse(s));
const cap = s => s.replace(/^./, c => c.toUpperCase());
function timerText(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function weekKey(s, anchor = cfg().anchor || ANCHOR) {
  const n = Math.round((parse(monday(s)) - parse(anchor)) / (7 * 864e5));
  return ((n % 2) + 2) % 2 ? 'b' : 'a';
}

// Блоки дня: своя копия дня важнее шаблона недели
function resolve(date) {
  return PriborSchedule.resolveLegacy(S, date);
}

// Пересекающиеся блоки делят ширину колонки
function layout(list) {
  const res = [];
  let group = [], end = -1;
  const close = () => {
    const lanes = [];
    for (const g of group) {
      const s = toMin(g.it.start);
      let l = lanes.findIndex(e => e <= s);
      if (l < 0) { l = lanes.length; lanes.push(0); }
      lanes[l] = toMin(g.it.end);
      g.lane = l;
    }
    group.forEach(g => { g.lanes = lanes.length; });
    res.push(...group);
    group = [];
  };
  for (const it of list) {
    if (group.length && toMin(it.start) >= end) { close(); end = -1; }
    group.push({it});
    end = Math.max(end, toMin(it.end));
  }
  if (group.length) close();
  return res;
}

function weekStats(any) {
  const m = monday(any), today = ymd(new Date()), now = nowMin(), cells = [];
  let total = 0, done = 0, due = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(m, i);
    if (d < (cfg().since || '')) continue;
    for (const it of resolve(d)) {
      if (!KINDS[it.kind]?.count) continue;
      total++;
      const ok = !!S.days[d]?.done?.[it.id], over = d < today || (d === today && toMin(it.end) <= now);
      if (ok) done++;
      if (over) due++;
      const live = d === today && toMin(it.start) <= now && now < toMin(it.end);
      cells.push(ok ? 'done' : live ? 'now' : over ? 'miss' : '');
    }
  }
  return {total, done, due, behind: Math.max(0, due - done), cells};
}

function monthStats(ym) {
  const r = {code: 0, english: 0, engDays: 0, edit: 0, people: 0, sport: 0, screen: 0, screenDays: 0};
  for (const [d, v] of Object.entries(S.days)) {
    if (!d.startsWith(ym)) continue;
    let eng = false;
    for (const e of Object.values(v.done || {})) {
      if (e.k === 'english') { r.english += e.m; eng = true; }
      else if (e.k in r) r[e.k]++;
    }
    if (eng) r.engDays++;
    if (typeof v.screen === 'number') { r.screen += v.screen; r.screenDays++; }
  }
  return r;
}

// Что показывать на главном экране: идущий блок, следующий сегодня или первый из будущих дней
function hero() {
  const today = ymd(new Date()), now = nowMin(), list = resolve(today);
  const open = i => !S.days[today]?.done?.[i.id];
  const cur = list.filter(i => toMin(i.start) <= now && now < toMin(i.end) && open(i));
  const it = cur.find(i => KINDS[i.kind]?.check) || cur[0];
  if (it) return {mode: 'now', it, date: today, key: `now${it.id}`};
  const next = list.find(i => toMin(i.start) > now && open(i));
  if (next) return {mode: 'next', it: next, date: today, key: `next${next.id}`};
  for (let n = 1; n <= 7; n++) {
    const d = addDays(today, n), first = resolve(d)[0];
    if (first) return {mode: 'later', it: first, date: d, key: `later${d}${first.id}`};
  }
  return {mode: 'empty', key: 'empty'};
}

// Ближайшее свободное окно для сорванного блока
function findSlot(mins) {
  const today = ymd(new Date());
  for (let n = 0; n < 8; n++) {
    const date = addDays(today, n);
    let cur = n ? 480 : Math.max(480, Math.ceil(nowMin() / 5) * 5), slot = null;
    for (const it of resolve(date)) {
      if (toMin(it.start) - cur >= mins) { slot = cur; break; }
      cur = Math.max(cur, toMin(it.end));
    }
    if (slot === null && 1380 - cur >= mins) slot = cur;
    if (slot !== null) return {date, start: fromMin(slot), end: fromMin(slot + mins)};
  }
  return {date: today, start: '18:00', end: fromMin(1080 + mins)};
}

function selfCheck() {
  console.assert(weekKey('2026-10-26', ANCHOR) === 'a' && weekKey('2026-11-02', ANCHOR) === 'b' && weekKey('2026-11-09', ANCHOR) === 'a' && weekKey('2026-10-19', ANCHOR) === 'b', 'weekKey');
  console.assert(monday('2026-11-01') === '2026-10-26' && addDays('2026-11-30', 1) === '2026-12-01', 'dates');
  const l = layout([{start: '17:00', end: '18:35'}, {start: '17:00', end: '19:00'}, {start: '19:45', end: '20:30'}]);
  console.assert(l[0].lanes === 2 && l[1].lane === 1 && l[2].lanes === 1, 'layout');
  console.assert(plural(1, 'блок', 'блока', 'блоков') === 'блок' && plural(12, 'блок', 'блока', 'блоков') === 'блоков' && plural(3, 'блок', 'блока', 'блоков') === 'блока', 'plural');
  console.assert(timerText(65) === '01:05' && timerText(3725) === '1:02:05' && short('08:20') === '8:20', 'time');
  const fake = 'ghp_' + 'a'.repeat(36);
  const paired = [...fake].map(c => c + c).join('');
  console.assert(cleanToken(fake + fake) === fake && cleanToken(paired) === fake && cleanToken(` ${fake}\n`) === fake && cleanToken('abc') === 'abc', 'cleanToken');
}

/* Данные живут в приватном gist. Правка сразу пишется на устройство, в gist уходит, когда есть связь. */
const SYNC = 'pribor-sync', FILE = 'pribor.json';
let sync = null, dirty = {}, timer = null, pushing = false, widgetSrc = '';
try { sync = JSON.parse(localStorage.getItem(SYNC) || 'null'); } catch {}
const hasDirty = () => Object.keys(dirty).length > 0;
const headers = token => ({Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'});

function cache() {
  try { localStorage.setItem(CACHE, JSON.stringify({plan: S.plan, days: S.days, settings: S.settings, dirty})); } catch {}
}
function write(path) {
  PriborSchedule.invalidate();
  syncRevision++;
  dirty[path] = (dirty[path] || 0) + 1;
  cache();
  clearTimeout(timer);
  if (sync) timer = setTimeout(push, 1200);
}
async function gist(init = {}) {
  const r = await fetch(`https://api.github.com/gists/${sync.gist}`, {cache: 'no-store', ...init, headers: headers(sync.token)});
  if ([401, 403, 404].includes(r.status)) throw {auth: true};
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
const remote = async () => JSON.parse((await gist()).files[FILE].content);
let syncRevision = 0;
function offline(e) {
  banner(e?.auth ? 'GitHub не принял токен. Подключи данные заново в разделе «Важное».' : 'Нет связи с GitHub. Правки сохранены на устройстве и уйдут, когда появится интернет.');
}
async function pull() {
  if (!sync || pushing || hasDirty()) return;
  const connection = sync;
  const revision = ++syncRevision;
  try {
    const j = await remote();
    if (hasDirty() || connection !== sync || revision !== syncRevision) return;
    Object.assign(S, j, {ready: true});
    cache();
    banner('');
    if (!sheet.open) render();
  } catch (e) { offline(e); }
}
async function push() {
  clearTimeout(timer);
  if (!sync || pushing || !hasDirty()) return;
  pushing = true;
  let sent = {}, ok = false;
  const connection = sync;
  try {
    const j = await remote();
    if (sync !== connection) return;
    // Правки с другого устройства не теряем: свои несохранённые документы кладём поверх свежих
    for (const p of Object.keys(dirty)) {
      const [k, id] = p.split('/');
      if (k === 'settings') j.settings = S.settings;
      else j[k][id] = S[k][id];
    }
    Object.assign(S, j);
    sent = {...dirty};
    await gist({method: 'PATCH', body: JSON.stringify({files: {[FILE]: {content: JSON.stringify(j)}}})});
    if (connection !== sync) return;
    for (const [path, version] of Object.entries(sent)) {
      if (dirty[path] === version) delete dirty[path];
    }
    ok = true;
    banner('');
    if (!sheet.open) render();
  } catch (e) {
    offline(e);
  } finally {
    pushing = false;
    cache();
  }
  if (ok && hasDirty()) timer = setTimeout(push, 1200);
}
const syncNow = () => (hasDirty() ? push() : pull());
document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? push() : syncNow()));
addEventListener('online', syncNow);
setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 60000);

// В обоях Lively ввод задваивается целиком или по символам: восстанавливаем исходный токен
function cleanToken(raw) {
  let t = raw.replace(/\s/g, '');
  if (t.length % 2 === 0 && /^(?:(.)\1)+$/.test(t)) t = t.replace(/(.)\1/g, '$1');
  const m = t.match(/ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{82}/);
  return m ? m[0] : t;
}
async function connect(token) {
  const r = await fetch('https://api.github.com/gists?per_page=100', {cache: 'no-store', headers: headers(token)}).catch(() => null);
  if (!r) return 'Нет связи с GitHub. Проверь интернет.';
  if (r.status === 401) return `GitHub не принял токен. Символов в нём: ${token.length}, у обычного токена их 40. Вставь его ещё раз или создай новый.`;
  if (!r.ok) return `GitHub ответил ошибкой ${r.status}. Попробуй ещё раз через пару минут.`;
  const g = (await r.json()).find(x => x.files[FILE]);
  if (!g) return 'Токен рабочий, но хранилища pribor.json в твоём GitHub нет.';
  sync = {token, gist: g.id, owner: g.owner.login};
  try { localStorage.setItem(SYNC, JSON.stringify(sync)); } catch {}
  await pull();
}
function connectForm() {
  form({
    title: sync ? 'Синхронизация' : 'Подключи свои данные',
    hint: sync ? `Устройство подключено к GitHub ${esc(sync.owner)}.` : 'Токен нужен один раз на устройство. <a href="https://github.com/settings/tokens/new?scopes=gist&amp;description=Pribor" target="_blank" rel="noopener">Создать токен</a>: выбери срок No expiration, нажми Generate token и вставь его сюда.',
    fields: [{id: 'f-token', key: 'token', label: 'Токен GitHub', type: 'password', value: ''}],
    extra: sync ? {label: 'Отключить устройство', run: () => {
      sync = null;
      try { localStorage.removeItem(SYNC); } catch {}
      render();
    }} : null,
    onSave: async v => {
      const token = cleanToken(v.token);
      if (!token) return 'Вставь токен.';
      const err = await connect(token);
      // Новая вставка не должна дописаться к старому значению
      if (err) $('f-token').value = '';
      return err;
    },
  });
}
function widgetCode() {
  return widgetSrc.replace('__RAW__', `https://gist.githubusercontent.com/${sync.owner}/${sync.gist}/raw/${FILE}`).replace('__SITE__', location.origin + location.pathname);
}

function dayDoc(date) {
  const d = structuredClone(S.days[date] || {});
  d.done ||= {};
  return d;
}
function putDay(date, d) { S.days[date] = d; write('days/' + date); }
function setSettings(fn) {
  const s = structuredClone(cfg());
  fn(s);
  S.settings = s;
  write('settings/main');
  render();
}

function toggle(date, id) {
  const it = resolve(date).find(i => i.id === id);
  if (!it) return;
  const d = dayDoc(date);
  if (d.done[id]) delete d.done[id];
  else d.done[id] = {k: it.kind, m: toMin(it.end) - toMin(it.start)};
  putDay(date, d);
  render();
  document.querySelector(`#rows [data-tick="${id}"]`)?.focus();
}

/* Главный экран */
function secondsLeft() {
  const d = new Date(), now = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
  const target = heroNow.mode === 'now' ? heroNow.it.end : heroNow.it.start;
  return Math.max(0, toMin(target) * 60 - now);
}
function paintTimer() {
  const show = heroNow.mode === 'now' || heroNow.mode === 'next';
  const t = $('timer');
  t.hidden = !show;
  if (!show) return;
  const sec = secondsLeft();
  t.textContent = timerText(sec);
  t.classList.toggle('long', sec >= 3600);
}
function renderHero() {
  const h = hero(), today = ymd(new Date());
  heroNow = h;
  heroKey = h.key;
  const it = h.it, kind = it ? KINDS[it.kind] || KINDS.task : null, doing = h.mode === 'now';
  document.documentElement.style.setProperty('--flood', doing ? kind.flood : KINDS.class.flood);
  $('heroDate').textContent = fmt(today, {weekday: 'long', day: 'numeric', month: 'long'}).replace(/^./, c => c.toUpperCase());
  $('heroTime').textContent = !it ? '' : doing ? `${short(it.start)}–${short(it.end)}` : h.mode === 'next' ? `Начало в ${short(it.start)}` : `${fmt(h.date, {weekday: 'short', day: 'numeric', month: 'long'})}, ${short(it.start)}`;
  const kick = $('heroKick');
  kick.hidden = doing;
  kick.textContent = h.mode === 'next' ? 'Сейчас свободно, дальше' : h.mode === 'later' ? 'На сегодня всё, дальше' : '';
  $('heroTitle').textContent = it ? it.title : 'Блоков нет';
  const task = it?.task || (it && S.days[h.date]?.tasks?.[it.id]);
  const btn = $('heroTask');
  btn.hidden = !it;
  btn.textContent = task || (it && (kind.check ? 'Запиши задачу на этот блок' : it.note)) || '';
  $('heroRule').hidden = !(doing && (it.kind === 'code' || it.kind === 'edit'));
  $('heroActs').hidden = !(doing && kind.check);
  paintTimer();
}

/* Расписание выбранного дня */
function dayRows(date) {
  const today = ymd(new Date()), now = nowMin(), since = cfg().since || '', rows = [];
  let cursor = 0;
  const free = (time, from, note) => rows.push({gap: true, time, from, note});
  for (const it of resolve(date)) {
    const s = toMin(it.start), e = toMin(it.end), kind = KINDS[it.kind] || KINDS.task;
    if (cursor && s - cursor >= 60) {
      const len = s - cursor, h = Math.floor(len / 60), m = len % 60;
      free(`${short(fromMin(cursor))}–${short(it.start)}`, fromMin(cursor), `${h ? `${h} ч ` : ''}${m ? `${m} мин` : ''}`.trim());
    }
    const past = date < today || (date === today && e <= now);
    const done = !!S.days[date]?.done?.[it.id];
    const live = date === today && s <= now && now < e && !done;
    const task = it.task || S.days[date]?.tasks?.[it.id];
    const miss = kind.check && !done && past && date >= since;
    rows.push({it, kind, done, live, past, miss, note: miss ? 'Пропущен' : task || it.note || ''});
    cursor = Math.max(cursor, e);
  }
  if (cursor && cursor < 1380) free(`с ${short(fromMin(cursor))}`, fromMin(cursor), 'До отбоя');
  if (!cursor) free('Весь день', '10:00', 'Блоков нет, нажми, чтобы добавить');
  return rows;
}

function renderRows() {
  $('rows').innerHTML = dayRows(sel).map(r => {
    if (r.gap) return `<div class="r gap"><button type="button" class="r-open" data-gap="${r.from}"><span class="r-time">${r.time}</span><span class="r-text"><b>Свободно</b><small>${esc(r.note)}</small></span></button></div>`;
    const cls = r.live ? 'now' : r.past ? 'past' : r.kind.check ? 'block' : 'plain';
    return `<div class="r ${cls}${r.miss ? ' miss' : ''}">
      <button type="button" class="r-open" data-open="${esc(r.it.id)}"><span class="r-time">${short(r.it.start)}–${short(r.it.end)}</span><span class="r-text"><b>${esc(r.it.title)}</b><small>${esc(r.note)}</small></span></button>
      ${r.kind.check ? `<button type="button" class="r-tick${r.done ? ' done' : ''}" data-tick="${esc(r.it.id)}" aria-pressed="${r.done}" aria-label="${esc(r.it.title)}: ${r.done ? 'сделано' : 'отметить сделанным'}">✓</button>` : ''}
    </div>`;
  }).join('');
}

function renderStrip() {
  const today = ymd(new Date());
  let start = addDays(monday(today), -14);
  if (sel < start || sel >= addDays(start, 112)) start = addDays(monday(sel), -14);
  let html = '';
  for (let n = 0; n < 112; n++) {
    const d = addDays(start, n);
    html += `<button type="button" class="chip${n && n % 7 === 0 ? ' wk' : ''}${d === today ? ' today' : ''}${d === sel ? ' sel' : ''}" data-day="${d}" aria-pressed="${d === sel}" aria-label="${esc(fmt(d, {weekday: 'long', day: 'numeric', month: 'long'}))}">${WD[n % 7]}<b>${parse(d).getDate()}</b></button>`;
  }
  $('strip').innerHTML = html;
}
function centerStrip(smooth) {
  const s = $('strip'), el = s.querySelector('.sel');
  if (!el || !s.clientWidth) return;
  centered = sel;
  s.scrollTo({left: el.offsetLeft - s.clientWidth / 2 + el.offsetWidth / 2, behavior: smooth ? 'smooth' : 'auto'});
}

function renderDay() {
  const today = ymd(new Date());
  const delta = Math.round((parse(sel) - parse(today)) / 864e5);
  $('dayLabel').textContent = delta === 0 ? 'Сегодня' : delta === 1 ? 'Завтра' : delta === -1 ? 'Вчера' : cap(fmt(sel, {weekday: 'long'}));
  $('daySub').textContent = `${fmt(sel, {weekday: 'long', day: 'numeric', month: 'long'})}, ${weekKey(sel) === 'a' ? '1-я' : '2-я'} неделя`;
  $('quick').textContent = delta === 0 ? 'Завтра' : 'Сегодня';
  renderStrip();
  renderRows();
  const w = weekStats(sel);
  $('wkText').textContent = `Неделя: ${w.done} из ${w.total}`;
  $('wkDebt').textContent = w.behind ? `Долг: ${w.behind} ${plural(w.behind, 'блок', 'блока', 'блоков')}` : '';
  $('cells').innerHTML = w.cells.map(c => `<i class="${c}"></i>`).join('');
  if (centered !== sel) centerStrip(!!centered);
}

function go(date) {
  if (date === sel) return;
  const dir = date > sel ? 'slide-n' : 'slide-p';
  sel = date;
  render();
  const r = $('rows');
  r.classList.remove('slide-n', 'slide-p');
  void r.offsetWidth;
  r.classList.add(dir);
  r.scrollTop = 0;
}
function setView(v) {
  view = v;
  $('dayView').hidden = v !== 'day';
  $('weekView').hidden = v !== 'week';
  $('statsView').hidden = v !== 'stats';
  $('infoView').hidden = v !== 'info';
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-current', b.dataset.go === v));
  scrollTo(0, 0);
  if (v === 'day') { render(); centerStrip(false); }
  if (v === 'stats') sweepGauge();
}

/* Неделя */
function renderWeek() {
  const m = monday(sel), today = ymd(new Date()), now = nowMin(), since = cfg().since || '';
  let head = '<span></span>', cols = '<div class="hours">';
  for (let h = HOUR0; h < HOUR1; h++) cols += `<span style="top:calc(var(--ppm)*${(h - HOUR0) * 60}px)">${h}:00</span>`;
  cols += '</div>';
  for (let i = 0; i < 7; i++) {
    const d = addDays(m, i), cls = d === today ? ' today' : '';
    head += `<button type="button" class="dh${cls}" data-sel="${d}" aria-label="Открыть ${esc(fmt(d, {weekday: 'long', day: 'numeric', month: 'long'}))}">${WD[i]}<b>${parse(d).getDate()}</b></button>`;
    cols += `<div class="day${cls}" data-date="${d}">`;
    for (const {it, lane, lanes} of layout(resolve(d))) {
      const s = Math.max(toMin(it.start), HOUR0 * 60), mins = toMin(it.end) - s;
      const kind = KINDS[it.kind] || KINDS.task, done = !!S.days[d]?.done?.[it.id];
      const late = kind.check && !done && d >= since && (d < today || (d === today && toMin(it.end) <= now));
      const box = `top:calc(var(--ppm)*${s - HOUR0 * 60}px);height:calc(var(--ppm)*${mins}px);left:calc(${lane * 100 / lanes}% + 2px);width:calc(${100 / lanes}% - 4px)`;
      const tall = mins >= 60;
      cols += `<article class="b k-${esc(it.kind)}${kind.check ? ' can' : ''}${lanes > 1 ? ' narrow' : ''}${done ? ' done' : ''}${late ? ' late' : ''}" style="${box}">
        <button type="button" class="open" data-open="${esc(it.id)}" data-date="${d}" title="${esc(it.title)}"><strong>${esc(it.title)}</strong>${tall ? `<span>${short(it.start)}–${short(it.end)}</span>` : ''}</button>
        ${kind.check ? `<button type="button" class="tick" data-tick="${esc(it.id)}" data-date="${d}" aria-pressed="${done}" aria-label="${esc(it.title)}: ${done ? 'сделано' : 'отметить сделанным'}">✓</button>` : ''}
      </article>`;
    }
    if (d === today && now >= HOUR0 * 60) cols += `<div class="nowline" style="top:calc(var(--ppm)*${now - HOUR0 * 60}px)"></div>`;
    cols += '</div>';
  }
  if (!S.plan.a.items.length && !S.plan.b.items.length) cols += `<p id="empty">${S.ready ? 'Расписание пустое. Нажми на время в сетке, чтобы добавить блок.' : 'Загружаю расписание.'}</p>`;
  $('head').innerHTML = head;
  $('cols').innerHTML = cols;
  $('range').textContent = `${fmt(m, {day: 'numeric', month: 'long'})} – ${fmt(addDays(m, 6), {day: 'numeric', month: 'long'})}`;
}

/* Приборы */
function buildGauge(n) {
  const c = 130, pol = (p, r) => { const a = (135 + 270 * p) * Math.PI / 180; return [c + r * Math.cos(a), c + r * Math.sin(a)]; };
  const arc = (p0, p1, r) => { const [x0, y0] = pol(p0, r), [x1, y1] = pol(p1, r); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${(p1 - p0) * 270 > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
  buildGauge.arc = arc;
  let ticks = '';
  const step = Math.max(1, Math.ceil(n / 8));
  for (let i = 0; i <= n; i++) {
    const p = n ? i / n : 0, major = i % step === 0, [x0, y0] = pol(p, major ? 104 : 109), [x1, y1] = pol(p, 116), [tx, ty] = pol(p, 90);
    ticks += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="var(--soft)" stroke-width="${major ? 2.5 : 1.5}"/>`;
    if (major) ticks += `<text class="g-num" x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" dominant-baseline="central">${i}</text>`;
  }
  const [nx, ny] = pol(0, 100), [tx, ty] = pol(0, -16);
  $('gauge').innerHTML = `<svg viewBox="0 0 260 244" role="img" aria-labelledby="gLabel"><title id="gLabel"></title>
    <path d="${arc(0, 1, 118)}" fill="none" stroke="var(--line)" stroke-width="3"/>
    <path id="gFill" fill="none" stroke="#7FB0FF" stroke-width="6"/>
    <path id="gBehind" fill="none" stroke="var(--red)" stroke-width="6"/>
    ${ticks}
    <g id="needle" style="transform-origin:130px 130px"><line x1="${tx.toFixed(1)}" y1="${ty.toFixed(1)}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="var(--red)" stroke-width="3" stroke-linecap="round"/></g>
    <circle cx="130" cy="130" r="9" fill="var(--raise)" stroke="var(--line)"/>
    <text id="gRead" class="g-read" x="130" y="198" text-anchor="middle"></text>
    <text id="gSub" class="g-sub" x="130" y="220" text-anchor="middle"></text>
  </svg>`;
}
function setNeedle(p) { const e = $('needle'); if (e) e.style.transform = `rotate(${270 * p}deg)`; }

let gTotal = -1, swept = false, sweeping = false;
function renderGauge() {
  const w = weekStats(sel), m = monday(sel), since = cfg().since || '';
  if (w.total !== gTotal) { gTotal = w.total; buildGauge(w.total); }
  const p = w.total ? Math.min(1, w.done / w.total) : 0, q = w.total ? Math.min(1, w.due / w.total) : 0;
  const arc = buildGauge.arc;
  $('gRange').textContent = `Неделя ${fmt(m, {day: 'numeric', month: 'long'})} – ${fmt(addDays(m, 6), {day: 'numeric', month: 'long'})}`;
  $('gFill').setAttribute('d', p > 0 ? arc(0, p, 118) : '');
  $('gBehind').setAttribute('d', q > p ? arc(p, q, 118) : '');
  $('gRead').textContent = `${w.done} из ${w.total}`;
  const sub = $('gSub');
  sub.classList.toggle('bad', w.behind > 0);
  sub.textContent = !w.total ? (addDays(m, 6) < since ? `План стартует ${fmt(since, {day: 'numeric', month: 'long'})}` : 'На неделе нет блоков') : w.behind ? `Отстаёшь на ${w.behind} ${plural(w.behind, 'блок', 'блока', 'блоков')}` : w.done === w.total ? 'Неделя закрыта' : 'Идёшь по плану';
  $('gLabel').textContent = `Закрыто ${w.done} блоков из ${w.total}. ${sub.textContent}.`;
  if (!sweeping) setNeedle(p);
}
// При первом открытии стрелка делает прогазовку, как при включении зажигания
function sweepGauge() {
  if (swept || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  swept = sweeping = true;
  setNeedle(0);
  setTimeout(() => setNeedle(1), 40);
  setTimeout(() => { sweeping = false; renderGauge(); }, 800);
}

function renderBars() {
  const r = monthStats(sel.slice(0, 7)), month = fmt(sel, {month: 'long'});
  $('bars').innerHTML = cfg().goals.map(g => {
    let v = g.value || 0, shown;
    if (g.auto === 'screen') {
      v = r.screenDays ? r.screen / r.screenDays : 0;
      shown = `${num(v)} из ${num(g.target)} ${g.unit}`;
    } else {
      if (g.auto) v = r[g.auto];
      shown = g.unit === '$' ? `$${v} из $${g.target}` : `${v} из ${g.target} ${g.unit}`;
    }
    const over = g.auto === 'screen' && v > g.target;
    const pct = Math.min(100, g.auto === 'screen' ? v / (g.target * 2) * 100 : g.target ? v / g.target * 100 : 0);
    return `<button type="button" class="bar${over ? ' over' : ''}" data-goal="${esc(g.id)}"><span class="bar-top"><span>${esc(g.title)}${g.auto && g.auto !== 'screen' ? `, ${month}` : ''}</span><span>${shown}</span></span><span class="seg"><i style="width:${pct.toFixed(1)}%"></i></span></button>`;
  }).join('');
  $('scrVal').textContent = `${num(S.days[ymd(new Date())]?.screen || 0)} ч`;
}

function renderSide() {
  const today = ymd(new Date());
  $('deadlines').innerHTML = [...cfg().deadlines].sort((a, b) => a.date.localeCompare(b.date)).map(d => {
    const n = Math.round((parse(d.date) - parse(today)) / 864e5);
    const left = n === 0 ? 'сегодня' : n < 0 ? `просрочено на ${-n} ${plural(-n, 'день', 'дня', 'дней')}` : `через ${n} ${plural(n, 'день', 'дня', 'дней')}`;
    return `<button type="button" class="row${n < 0 ? ' over' : n <= 7 ? ' soon' : ''}" data-deadline="${esc(d.id)}"><span>${esc(d.title)}</span><span>${left}</span></button>`;
  }).join('') || '<p>Сроков нет.</p>';
  $('dreams').innerHTML = `<ol class="dreams">${cfg().dreams.map(d => `<li>${esc(d)}</li>`).join('')}</ol>`;
  if (document.activeElement !== $('notes')) $('notes').value = cfg().notes || '';
  $('syncBtn').textContent = sync ? `Подключено: ${sync.owner}` : 'Подключить данные';
  $('widgetBtn').hidden = !sync;
  $('report').textContent = `Скопировать отчёт за ${fmt(sel, {month: 'long'})}`;
}

function render() {
  if (!classicMode) {
    window.dispatchEvent(new Event('pribor:data'));
    return;
  }
  renderHero();
  renderDay();
  renderWeek();
  renderGauge();
  renderBars();
  renderSide();
}

/* Универсальная форма в диалоге */
const sheet = $('sheet'), sheetForm = $('sheetForm');
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });

function field(f) {
  if (f.type === 'radio') return `<fieldset class="f"><legend>${f.label}</legend>${f.options.map(([v, l]) => `<label class="radio"><input type="radio" name="${f.key}" value="${v}"${v === f.value ? ' checked' : ''}>${esc(l)}</label>`).join('')}</fieldset>`;
  const a = `id="${f.id}" name="${f.key}"`;
  let c;
  if (f.type === 'select') c = `<select ${a}>${f.options.map(([v, l]) => `<option value="${v}"${v === f.value ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  else if (f.type === 'textarea') c = `<textarea ${a} rows="${f.rows || 5}">${esc(f.value)}</textarea>`;
  else c = `<input ${a} type="${f.type || 'text'}" value="${esc(f.value)}"${f.step ? ` step="${f.step}"` : ''}>`;
  return `<div class="f"><label for="${f.id}">${f.label}</label>${c}</div>`;
}

function form({title, hint, fields, onSave, onDelete, extra}) {
  sheetForm.innerHTML = `<h2>${esc(title)}</h2>${hint ? `<p class="hint">${hint}</p>` : ''}${fields.map(field).join('')}<p class="err" role="alert"></p>
    <div class="actions">
      ${onDelete ? '<button type="button" class="btn danger" data-act="del">Удалить</button>' : ''}
      ${extra ? `<button type="button" class="btn" data-act="extra">${esc(extra.label)}</button>` : ''}
      <button type="button" class="btn" data-act="close">Закрыть</button>
      <button type="submit" class="btn main-act">Сохранить</button>
    </div>`;
  const values = () => Object.fromEntries(new FormData(sheetForm));
  sheetForm.onsubmit = async e => {
    e.preventDefault();
    const err = await onSave(values());
    if (err) sheetForm.querySelector('.err').textContent = err;
    else sheet.close();
  };
  sheetForm.onclick = e => {
    const act = e.target.dataset?.act;
    if (act === 'close') sheet.close();
    if (act === 'extra') { sheet.close(); extra.run(); }
    if (act === 'del') {
      if (e.target.dataset.sure) { onDelete(values()); sheet.close(); }
      else { e.target.dataset.sure = '1'; e.target.textContent = 'Точно удалить?'; }
    }
  };
  sheet.showModal();
}

function blockForm(date, orig, start, move) {

  const target = new URL(location.href);
  target.searchParams.delete('classic');
  target.searchParams.set('editDate',date);
  if (orig) target.searchParams.set('block',orig.id);
  if (start) target.searchParams.set('start',start);
  if (move) target.searchParams.set('move','1');
  location.assign(target.href);
}

function goalForm(g) {
  const fields = [{id: 'f-target', key: 'target', label: `Цель, ${g.unit}`, type: 'number', step: 'any', value: g.target}];
  if (!g.auto) fields.unshift({id: 'f-value', key: 'value', label: `Сейчас, ${g.unit}`, type: 'number', step: 'any', value: g.value});
  form({title: g.title, fields, onSave: v => {
    if (!(+v.target > 0)) return 'Цель должна быть больше нуля.';
    setSettings(s => {
      const x = s.goals.find(i => i.id === g.id);
      x.target = +v.target;
      if (!g.auto) x.value = +v.value || 0;
    });
  }});
}

function deadlineForm(d) {
  form({
    title: d ? 'Срок' : 'Новый срок',
    fields: [
      {id: 'f-dt', key: 'title', label: 'Что нужно сделать', value: d?.title || ''},
      {id: 'f-dd', key: 'date', label: 'Дата', type: 'date', value: d?.date || addDays(ymd(new Date()), 7)},
    ],
    onSave: v => {
      if (!v.title.trim() || !v.date) return 'Заполни название и дату.';
      setSettings(s => {
        const x = {id: d?.id || uid(), title: v.title.trim(), date: v.date};
        s.deadlines = s.deadlines.filter(i => i.id !== x.id).concat(x);
      });
    },
    onDelete: d ? () => setSettings(s => { s.deadlines = s.deadlines.filter(i => i.id !== d.id); }) : null,
  });
}

function reportText() {
  const ym = sel.slice(0, 7), r = monthStats(ym), g = id => cfg().goals.find(x => x.id === id);
  return [
    `# Отчёт за ${fmt(sel, {month: 'long', year: 'numeric'})}`,
    `- Блоков кода без ИИ: ${r.code} из ${g('code')?.target ?? '?'}`,
    `- Английский: ${r.engDays} ${plural(r.engDays, 'день', 'дня', 'дней')}, ${r.english} минут`,
    `- Блоков монтажа: ${r.edit}`,
    `- Встреч с людьми: ${r.people}`,
    `- Тренировок: ${r.sport}`,
    `- Сериалы и манхва: ${r.screenDays ? num(r.screen / r.screenDays) : '0'} ч в день, записано дней: ${r.screenDays}`,
    `- Заработано на монтаже: $${g('earn')?.value ?? 0}`,
    `- Накопления: $${g('save')?.value ?? 0}`,
  ].join('\n');
}

function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { t.hidden = true; }, 3500);
}

/* События */
$('finishBtn').onclick = () => { if (heroNow?.it) toggle(heroNow.date, heroNow.it.id); };
$('moveBtn').onclick = () => {
  const {it, date} = heroNow;
  blockForm(date, it, null, findSlot(toMin(it.end) - toMin(it.start)));
};
$('heroTask').onclick = () => { if (heroNow?.it) blockForm(heroNow.date, heroNow.it); };

$('strip').addEventListener('click', e => {
  const b = e.target.closest('[data-day]');
  if (b) go(b.dataset.day);
});
// На ПК колесо мыши крутит ленту дат
$('strip').addEventListener('wheel', e => {
  if (!e.deltaY) return;
  e.preventDefault();
  $('strip').scrollLeft += e.deltaY;
}, {passive: false});
$('prevDay').onclick = () => go(addDays(sel, -1));
$('nextDay').onclick = () => go(addDays(sel, 1));
$('quick').onclick = () => { const t = ymd(new Date()); go(sel === t ? addDays(t, 1) : t); };
$('add').onclick = () => blockForm(sel, null);

$('rows').addEventListener('animationend', e => e.currentTarget.classList.remove('slide-n', 'slide-p'));
$('rows').addEventListener('click', e => {
  const tick = e.target.closest('[data-tick]');
  if (tick) return toggle(sel, tick.dataset.tick);
  const gap = e.target.closest('[data-gap]');
  if (gap) return blockForm(sel, null, gap.dataset.gap);
  const open = e.target.closest('[data-open]');
  if (open) blockForm(sel, resolve(sel).find(i => i.id === open.dataset.open));
});

// Свайп по расписанию листает дни, вертикальная прокрутка остаётся за браузером
let swipeX = 0, swipeY = 0, swiped = false;
$('swipe').addEventListener('pointerdown', e => { swipeX = e.clientX; swipeY = e.clientY; swiped = false; });
$('swipe').addEventListener('pointerup', e => {
  const dx = e.clientX - swipeX, dy = e.clientY - swipeY;
  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
  swiped = true;
  go(addDays(sel, dx < 0 ? 1 : -1));
});
$('swipe').addEventListener('click', e => {
  if (!swiped) return;
  swiped = false;
  e.stopPropagation();
  e.preventDefault();
}, true);

document.addEventListener('keydown', e => {
  if (view !== 'day' || sheet.open || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  if (e.key === 'ArrowLeft') go(addDays(sel, -1));
  if (e.key === 'ArrowRight') go(addDays(sel, 1));
});

$('cols').addEventListener('click', e => {
  const tick = e.target.closest('[data-tick]');
  if (tick) return toggle(tick.dataset.date, tick.dataset.tick);
  const open = e.target.closest('[data-open]');
  if (open) return blockForm(open.dataset.date, resolve(open.dataset.date).find(i => i.id === open.dataset.open));
  const day = e.target.closest('.day');
  if (!day) return;
  const ppm = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ppm'));
  const m = Math.round(((e.clientY - day.getBoundingClientRect().top) / ppm + HOUR0 * 60) / 15) * 15;
  sel = day.dataset.date;
  blockForm(sel, null, fromMin(Math.min(m, 1380)));
});
$('head').addEventListener('click', e => {
  const b = e.target.closest('[data-sel]');
  if (!b) return;
  sel = b.dataset.sel;
  setView('day');
});
$('prev').onclick = () => { sel = addDays(sel, -7); render(); };
$('next').onclick = () => { sel = addDays(sel, 7); render(); };
$('todayBtn').onclick = () => { sel = ymd(new Date()); render(); };

$('bars').addEventListener('click', e => {
  const b = e.target.closest('[data-goal]');
  if (b) goalForm(cfg().goals.find(g => g.id === b.dataset.goal));
});
$('deadlines').addEventListener('click', e => {
  const b = e.target.closest('[data-deadline]');
  if (b) deadlineForm(cfg().deadlines.find(d => d.id === b.dataset.deadline));
});
$('addDeadline').onclick = () => deadlineForm(null);
$('syncBtn').onclick = connectForm;
$('widgetBtn').onclick = async () => {
  if (!widgetSrc) { toast('Виджет ещё загружается. Попробуй снова через секунду.'); return; }
  try {
    await navigator.clipboard.writeText(widgetCode());
    toast('Виджет скопирован, вставь его в Scriptable');
  } catch {
    form({title: 'Виджет', fields: [{id: 'f-widget', key: 'widget', label: 'Выдели и скопируй', type: 'textarea', rows: 10, value: widgetCode()}], onSave: () => {}});
  }
};
function setScreen(delta) {
  const t = ymd(new Date()), d = dayDoc(t);
  d.screen = Math.max(0, (d.screen || 0) + delta);
  putDay(t, d);
  render();
}
$('scrPlus').onclick = () => setScreen(.5);
$('scrMinus').onclick = () => setScreen(-.5);
$('dreams').onclick = () => form({
  title: 'Пять мечт',
  fields: [{id: 'f-dreams', key: 'dreams', label: 'Каждая с новой строки', type: 'textarea', rows: 7, value: cfg().dreams.join('\n')}],
  onSave: v => setSettings(s => { s.dreams = v.dreams.split('\n').map(x => x.trim()).filter(Boolean); }),
});
$('notes').addEventListener('input', e => {
  const s = structuredClone(cfg());
  s.notes = e.target.value;
  S.settings = s;
  write('settings/main');
});
$('report').onclick = async () => {
  const text = reportText();
  try {
    await navigator.clipboard.writeText(text);
    toast('Отчёт скопирован');
  } catch {
    form({title: 'Отчёт', fields: [{id: 'f-report', key: 'report', label: 'Выдели и скопируй', type: 'textarea', rows: 10, value: text}], onSave: () => {}});
  }
};
document.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-go]');
  if (b) setView(b.dataset.go);
});

// Таймер идёт каждую секунду, расписание обновляется раз в минуту и при смене блока
setInterval(() => {
  if (!classicMode || !heroNow) return;
  if (hero().key !== heroKey && !sheet.open) render();
  else paintTimer();
}, 1000);
setInterval(() => { if (classicMode && !sheet.open) render(); }, 60000);

/* Старт: копия с устройства, потом gist */
function banner(text) { const b = $('banner'); b.textContent = text || ''; b.hidden = !text; }

async function start() {
  selfCheck();
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) || 'null');
    if (c) { S.plan = c.plan; S.days = c.days; S.settings = c.settings; dirty = c.dirty || {}; S.ready = true; }
  } catch {}
  render();
  document.querySelector('#rows .now')?.scrollIntoView({block: 'center'});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  Promise.all(['schedule-store.js', 'widget.js'].map(async path => {
    const response = await fetch(path);
    if (!response.ok) throw new Error(response.status);
    return response.text();
  })).then(parts => { widgetSrc = parts.join('\n'); }).catch(() => {});
  if (!sync) {
    S.ready = true;
    render();
    return;
  }
  syncNow();
}
start();
