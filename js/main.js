import { firebaseConfig } from './config.js';
import * as L from './logic.js';
import { guestStore, readGuest, clearGuest } from './guest.js';
import { Ramp } from './ramp.js';

const $ = (id) => document.getElementById(id);
const show = (id, on) => { $(id).hidden = !on; };
const num = (n) => n.toLocaleString('en-US');
const plural = (n, word) => `${num(n)} ${word}${n === 1 ? '' : 's'}`;
const fmtDate = (iso, opts) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
const shortDate = (iso) => fmtDate(iso, { month: 'short', day: 'numeric' });
const longDate = (iso) => fmtDate(iso, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

const DEMO_DAY = 100;
let cloud = null;      // Firebase wrapper, once loaded
let user = null;       // signed-in Google user
let store = null;      // active store; null on the landing page
let unsubscribe = null;
let profile;           // undefined = loading, null = needs onboarding
let view = null;       // L.summarize(profile)
let today = L.localISO();
let selected = DEMO_DAY;
let pending = {};      // counts not yet handed to the store
let flushTimer = 0;
let board = null;      // leaderboard access, signed-in users only
let myEntry;           // own leaderboard entry; undefined = not loaded, null = none yet
let unwatchBoard = null;

/* ---------- store switching ---------- */

function openStore(next) {
  flush();
  unwatchBoard?.();
  unwatchBoard = board = null;
  myEntry = undefined;
  unsubscribe?.();
  unsubscribe = null;
  store = next;
  profile = undefined;
  view = null;
  selected = DEMO_DAY;
  for (const id of ['floor', 'profile', 'board']) if ($(id).open) $(id).close();
  if (!store) return render();
  render();
  unsubscribe = store.subscribe((data) => {
    const first = !profile;
    profile = data && { startDate: data.startDate, logs: { ...data.logs, ...pending } };
    if (profile && first) selected = homeDay();
    render();
    if (profile && first) { ramp.intro(); publishEntry(); }
  }, () => toast('Couldn’t load your data. Reload to try again.'));
}

function homeDay() {
  const n = L.dayNumber(profile.startDate, today);
  return Math.min(L.DAYS, Math.max(1, n));
}

function setCount(day, value) {
  const n = L.cleanCount(value);
  const date = L.dateOfDay(profile.startDate, day);
  const before = L.cleanCount(profile.logs[date] ?? 0);
  if (n === before) return;
  profile.logs[date] = n;
  pending[date] = n;
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flush, 500);
  if (n > before) replay($('numeral'));
  render();
}

// Taps are batched so a set of 100 isn't 100 database writes.
function flush() {
  clearTimeout(flushTimer);
  if (!store || !Object.keys(pending).length) return;
  const changes = pending;
  pending = {};
  store.setCounts(changes).catch(saveFailed);
  publishEntry();
}
const saveFailed = (err) => { console.error(err); toast('That didn’t save. Check your connection and try again.'); };

/* ---------- rendering ---------- */

function replay(el) {
  el.classList.remove('rep');
  void el.offsetWidth;
  el.classList.add('rep');
}

function describe(day) {
  if (!profile) return `Day ${day}: ${plural(day, 'pushup')}`;
  const head = `Day ${day}, ${shortDate(L.dateOfDay(profile.startDate, day))}`;
  return day <= view.lastOpen ? `${head}: ${num(view.counts[day])} of ${day}` : `${head}: ${plural(day, 'pushup')}`;
}

function monthTicks(startDate) {
  const ticks = [];
  for (let day = 1; day <= L.DAYS; day++) {
    const iso = L.dateOfDay(startDate, day);
    if (iso.endsWith('-01')) ticks.push({ day, label: fmtDate(iso, { month: 'short' }) });
  }
  return ticks;
}

function render() {
  const landing = !store;
  const loading = store && profile === undefined;
  const onboarding = store && profile === null;
  const tracking = Boolean(profile);

  show('connecting', loading);
  show('stage', !loading);
  show('year', !loading);
  show('pitch', landing);
  show('onboard', onboarding);
  show('tracker', tracking);
  show('stats', tracking);
  show('key', tracking);
  show('profile-btn', tracking);
  show('board-btn', tracking && board);
  show('exit-btn', user && !tracking);
  show('sync-btn', store && !user && cloud);
  if (loading) return;

  view = tracking ? L.summarize(profile, today) : null;
  const done = tracking ? view.counts[selected] : selected;
  const numeral = $('numeral');
  numeral.textContent = selected;
  numeral.style.setProperty('--t', ((selected - 1) / (L.DAYS - 1)).toFixed(4));
  // The glyphs occupy roughly the middle 83% of the box, so map progress onto them.
  const share = Math.min(1, done / selected);
  numeral.style.setProperty('--fill', share === 0 ? '0%' : share === 1 ? '100%' : `${8 + share * 83}%`);

  if (tracking) renderTracker();
  if (onboarding) renderOnboarding();
  if (landing) {
    $('pitch-line').textContent =
      `Day ${selected} is ${plural(selected, 'pushup')}. By then you’ve done ${num(L.triangle(selected))}${selected < L.DAYS ? `, on the way to ${num(L.YEAR_TOTAL)}` : ' in one year'}. Drag the chart to see any day.`;
  }

  const startDate = profile?.startDate ?? `${today.slice(0, 4)}-01-01`;
  ramp.update({
    selected,
    counts: view?.counts ?? Array.from({ length: L.DAYS + 1 }, (_, d) => d),
    lastOpen: view?.lastOpen ?? selected,
    todayNumber: view?.todayNumber ?? 0,
    months: monthTicks(startDate),
  });
}

function renderTracker() {
  const { counts, lastOpen, todayNumber, owed, streak, total, daysDone, firstMissed } = view;
  const date = L.dateOfDay(profile.startDate, selected);
  const count = counts[selected];
  const left = selected - count;
  const open = selected <= lastOpen;
  const isToday = selected === todayNumber;

  $('day-title').textContent = `Day ${selected}`;
  $('day-date').textContent = `${isToday ? 'Today, ' : ''}${longDate(date)}`;
  $('prev-day').disabled = selected <= 1;
  $('next-day').disabled = selected >= L.DAYS;

  let status;
  if (!open) {
    const wait = selected - todayNumber;
    status = `${plural(selected, 'pushup')}, ${wait === 1 ? 'tomorrow' : `in ${wait} days`}.`;
  } else if (left > 0) status = count ? `${num(count)} done, ${num(left)} to go.` : `${plural(selected, 'pushup')} to do.`;
  else if (left < 0) status = `Done, plus ${num(-left)} extra.`;
  else status = selected === L.DAYS ? 'Done. That’s the whole climb.' : isToday ? `Done. Tomorrow is ${selected + 1}.` : 'Done.';
  $('status').textContent = status;

  show('controls', open);
  $('finish-btn').textContent = left > 0 ? (count ? `Did the last ${num(left)}` : `Did all ${num(selected)}`) : 'Day complete';
  $('finish-btn').disabled = left <= 0;
  document.querySelector('[data-add="-1"]').disabled = count === 0;
  if (document.activeElement !== $('exact')) $('exact').value = count;
  show('today-btn', selected !== homeDay());
  $('today-btn').textContent = todayNumber < 1 ? 'Back to day 1' : todayNumber > L.DAYS ? 'Go to day 365' : 'Back to today';

  $('s-total').textContent = num(total);
  $('s-streak').textContent = num(streak);
  $('s-streak-unit').textContent = streak === 1 ? 'day' : 'days';
  $('s-days').textContent = num(daysDone);
  $('s-days-of').textContent = `of ${num(lastOpen)} so far`;
  $('s-owed').textContent = num(owed);
  show('s-owed-none', !firstMissed);
  show('missed-btn', firstMissed);

  setAvatar($('profile-btn'));
  if ($('floor').open) renderFloor();
}

function setAvatar(el) {
  const name = user?.displayName || user?.email || 'Guest';
  el.textContent = user?.photoURL ? '' : name[0].toUpperCase();
  el.style.backgroundImage = user?.photoURL ? `url(${JSON.stringify(user.photoURL)})` : '';
}

let toastTimer = 0;
function toast(message) {
  $('toast').textContent = message;
  show('toast', true);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => show('toast', false), 5000);
}

function select(day) {
  if (store && !profile) return;
  selected = Math.min(L.DAYS, Math.max(1, day));
  if (document.activeElement === $('exact')) $('exact').blur();
  render();
}

const ramp = new Ramp($('ramp'), $('tip'), { onSelect: select, describe });

/* ---------- landing and accounts ---------- */

async function signIn() {
  if (!cloud) {
    return toast(firebaseConfig || emulator
      ? 'Couldn’t reach Google sign-in. Check your connection and reload.'
      : 'Google sign-in isn’t set up on this site yet.');
  }
  try {
    await cloud.signIn();
  } catch (err) {
    if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(err.code)) return;
    console.error(err);
    toast(err.code === 'auth/popup-blocked'
      ? 'Your browser blocked the Google window. Allow popups and try again.'
      : err.code === 'auth/unauthorized-domain'
        ? 'This address isn’t on the Firebase authorized domains list yet.'
        : 'Google sign-in didn’t finish. Try again.');
  }
}
async function signOut() {
  flush();
  await cloud.signOut().catch(() => toast('Couldn’t sign out. Try again.'));
}
$('signin-btn').onclick = signIn;
$('sync-btn').onclick = signIn;
$('exit-btn').onclick = signOut;
$('guest-btn').onclick = () => openStore(guestStore());

/* ---------- onboarding ---------- */

const nextNewYear = () => (today.endsWith('-01-01') ? today : `${Number(today.slice(0, 4)) + 1}-01-01`);
const startLimits = () => ({ min: L.addDays(today, 1 - L.DAYS), max: L.addDays(today, 366) });
const validStart = (iso) => {
  const { min, max } = startLimits();
  return L.isISODate(iso) && iso >= min && iso <= max;
};

function chosenStart() {
  const pick = new FormData($('onboard')).get('start');
  return pick === 'today' ? today : pick === 'newyear' ? nextNewYear() : $('opt-custom').value;
}
function renderOnboarding() {
  $('opt-today').textContent = shortDate(today);
  $('opt-newyear').textContent = fmtDate(nextNewYear(), { month: 'short', day: 'numeric', year: 'numeric' });
  Object.assign($('opt-custom'), startLimits());
  const start = chosenStart();
  show('caughtup-row', validStart(start) && start < today);
  const guest = user && readGuest();
  show('import-btn', guest);
  if (guest) $('import-btn').textContent = `Bring over the ${plural(L.lifetimeTotal(guest.logs), 'pushup')} from this browser`;
}
$('onboard').oninput = renderOnboarding;
$('opt-custom').onfocus = () => { $('onboard').elements.start.value = 'custom'; renderOnboarding(); };
$('onboard').onsubmit = (e) => {
  e.preventDefault();
  const startDate = chosenStart();
  if (!validStart(startDate)) return toast('Pick a start date within the past or coming year.');
  const backfill = startDate < today && $('caughtup').checked;
  store.create({ startDate, logs: backfill ? L.caughtUpLogs(startDate, today) : {} }).catch(saveFailed);
};
$('import-btn').onclick = async () => {
  const guest = readGuest();
  if (!guest) return;
  try {
    await store.create(guest);
    clearGuest();
  } catch (err) { saveFailed(err); }
};

/* ---------- tracker ---------- */

const add = (n) => setCount(selected, view.counts[selected] + n);
$('controls').onclick = (e) => {
  const n = e.target.closest('[data-add]')?.dataset.add;
  if (n) add(Number(n));
};
$('finish-btn').onclick = () => setCount(selected, selected);
$('exact').onfocus = (e) => e.target.select();
$('exact').onchange = (e) => { if (e.target.value !== '') setCount(selected, e.target.value); };
$('exact').onblur = () => { if (profile) render(); };
$('exact').onkeydown = (e) => { if (e.key === 'Enter') e.target.blur(); };
$('prev-day').onclick = () => select(selected - 1);
$('next-day').onclick = () => select(selected + 1);
$('today-btn').onclick = () => select(homeDay());
$('missed-btn').onclick = () => select(view.firstMissed);

/* ---------- floor mode: phone on the floor, one tap per rep ---------- */

let wakeLock = null;
let lastTap = 0;
async function keepAwake() {
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* optional */ }
}
function renderFloor() {
  const count = view.counts[selected];
  const left = selected - count;
  $('floor-num').textContent = left > 0 ? left : count;
  $('floor-hint').textContent = left > 0 ? 'Tap anywhere with your nose, chin or hand' : `Day ${selected} done`;
  $('floor-sub').textContent = left > 0 ? `to go, ${num(count)} done` : 'pushups';
  $('floor-undo').disabled = count === 0;
}
$('floor-btn').onclick = () => {
  $('floor').showModal();
  $('floor-tap').focus({ focusVisible: false });
  renderFloor();
  keepAwake();
};
$('floor-tap').onclick = () => {
  const now = performance.now();
  if (now - lastTap < 200) return; // a face often lands twice
  lastTap = now;
  add(1);
  replay($('floor-num'));
  navigator.vibrate?.(20);
};
$('floor-undo').onclick = () => add(-1);
$('floor-close').onclick = () => $('floor').close();
$('floor').onclose = () => { flush(); wakeLock?.release(); wakeLock = null; };

/* ---------- profile ---------- */

$('profile-btn').onclick = () => {
  $('p-name').textContent = user ? user.displayName || 'Your profile' : 'Guest';
  $('p-email').textContent = user ? user.email ?? '' : 'Saved in this browser only';
  setAvatar($('p-photo'));
  $('p-lifetime').textContent = `${plural(L.lifetimeTotal(profile.logs), 'pushup')} logged all time.`;
  Object.assign($('p-start'), startLimits(), { value: profile.startDate });
  show('p-signout', user);
  $('profile').showModal();
};
$('p-close').onclick = () => $('profile').close();
$('p-save').onclick = () => {
  const start = $('p-start').value;
  $('profile').close();
  if (start === profile.startDate) return;
  if (!validStart(start)) return toast('Pick a start date within the past or coming year.');
  flush();
  profile.startDate = start;
  selected = homeDay();
  render();
  store.setStart(start).catch(saveFailed);
  publishEntry();
};
$('p-signout').onclick = signOut;
$('p-delete').onclick = () => {
  if (!confirm('Delete every pushup you’ve logged, including your leaderboard entry? This can’t be undone.')) return;
  clearTimeout(flushTimer);
  pending = {};
  $('profile').close();
  store.remove().catch(saveFailed);
  board?.remove().catch(saveFailed);
};

/* ---------- leaderboard ---------- */

function openAccount() {
  openStore(cloud.store(user.uid));
  board = cloud.board(user.uid);
  unwatchBoard = board.watchMine((entry) => {
    const first = myEntry === undefined;
    myEntry = entry;
    if (first) publishEntry();
  }, console.error);
  render();
}

const defaultName = () => (user.displayName ?? '').trim().split(/\s+/)[0].slice(0, 24) || 'Anonymous';

// Runs after this device's own changes and on load, never in reply to another
// device's update, so two open devices can't keep overwriting each other.
function publishEntry() {
  if (myEntry === undefined || !profile) return;
  const entry = L.boardEntry(profile, myEntry?.name ?? defaultName(), today);
  if (myEntry && Object.keys(entry).every((k) => entry[k] === myEntry[k])) return;
  board.publish(entry).catch(console.error);
}

let boardRows = [];
async function loadBoard() {
  const source = board;
  try {
    const rows = await source.top();
    if (source !== board) return;
    boardRows = rows;
    renderBoard();
  } catch (err) {
    console.error(err);
    $('b-message').textContent = 'The leaderboard didn’t load. Close it and try again.';
    show('b-message', true);
  }
}

function renderBoard() {
  const by = $('b-sort').value;
  const rows = boardRows
    .map((r) => ({ ...r, streak: L.liveStreak(r, today) }))
    .sort((a, b) => b[by] - a[by] || b.total - a.total);
  show('b-message', !rows.length);
  $('b-message').textContent = 'Nobody is on the board yet.';
  show('b-scroll', rows.length);
  $('b-rows').replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr');
    tr.classList.toggle('me', r.uid === user.uid);
    const day = L.dayNumber(r.startDate, today);
    const cell = (text, sub) => {
      const td = tr.insertCell();
      td.textContent = text;
      if (sub) td.append(Object.assign(document.createElement('small'), { textContent: sub }));
    };
    cell(1 + rows.findIndex((o) => o[by] === r[by]));
    cell(r.uid === user.uid ? `${r.name} (you)` : r.name,
      day < 1 ? `Starts ${shortDate(r.startDate)}` : day > L.DAYS ? 'Year finished' : `On day ${day}`);
    cell(num(r.total));
    cell(num(r.streak));
    cell(num(r.daysDone));
    return tr;
  }));
}

$('board-btn').onclick = () => {
  boardRows = [];
  $('b-message').textContent = 'Loading…';
  show('b-message', true);
  show('b-scroll', false);
  $('b-name').value = myEntry?.name ?? defaultName();
  $('board').showModal();
  flush();
  loadBoard();
};
$('b-sort').onchange = renderBoard;
$('b-close').onclick = () => $('board').close();
$('b-form').onsubmit = async (e) => {
  e.preventDefault();
  const name = $('b-name').value.trim();
  if (!name) return toast('Enter a name for the leaderboard.');
  try {
    await board.publish(L.boardEntry(profile, name, today));
    await loadBoard();
  } catch (err) { $('board').close(); saveFailed(err); }
};

/* ---------- clock and lifecycle ---------- */

function checkDate() {
  const now = L.localISO();
  if (now === today) return;
  const wasHome = profile && selected === homeDay();
  today = now;
  // Don't move the day under someone who is mid-set at midnight.
  if (wasHome && !$('floor').open) selected = homeDay();
  render();
}
setInterval(checkDate, 30000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return flush();
  checkDate();
  if ($('floor').open) keepAwake();
});
addEventListener('pagehide', flush);
document.fonts?.ready.then(() => ramp.draw());

/* ---------- start ---------- */

const emulator = location.hostname === 'localhost' && new URLSearchParams(location.search).has('emulator');
const openSignedOut = () => {
  openStore(readGuest() ? guestStore() : null);
  if (!store) ramp.intro();
};

if (firebaseConfig || emulator) {
  show('connecting', true);
  try {
    const { initCloud } = await import('./cloud.js');
    cloud = initCloud(emulator ? { projectId: 'demo-pushcount', apiKey: 'demo', authDomain: 'localhost' } : firebaseConfig, { emulator });
    cloud.onUser((next) => {
      user = next;
      if (user) openAccount();
      else openSignedOut();
    });
  } catch (err) {
    console.error(err);
    openSignedOut();
  }
} else {
  openSignedOut();
}
