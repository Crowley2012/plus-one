import { firebaseConfig } from './config.js';
import * as L from './logic.js';
import { guestStore, readGuest, clearGuest } from './guest.js';
import { Ramp } from './ramp.js';
import { Calendar } from './calendar.js';
import { renderClimb, height } from './climb.js';
import { renderInsights } from './insights.js';
import { shareCard } from './share.js';
import { renderMedals } from './medals.js';
import { renderRanks } from './board.js';
import { burst, floatUp, repSound } from './fx.js';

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
let user = null;       // signed-in Firebase user
let store = null;      // active store; null on the landing page
let unsubscribe = null;
let profile;           // undefined = loading, null = needs onboarding
let view = null;       // L.summarize(profile)
let today = L.localISO();
let selected = DEMO_DAY;
let pending = {};      // counts not yet handed to the store
let pendingLate = {};  // dates in `pending` that were filled in after the day was over
const onTime = new Set(); // days finished in time, then lowered: restoring one isn't late
let floorDate = null;  // the date floor mode was opened, so a set that crosses midnight still counts
let fresh = [];        // badges and landmarks reached but not announced yet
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
  onTime.clear();
  fresh = [];
  for (const id of ['floor', 'profile', 'board', 'badges', 'prestige', 'share', 'auth']) if ($(id).open) $(id).close();
  if (!store) return render();
  render();
  unsubscribe = store.subscribe((data) => {
    const first = !profile;
    profile = data && {
      startDate: data.startDate,
      logs: { ...data.logs, ...pending },
      late: { ...data.late, ...pendingLate },
      years: data.years ?? [],
    };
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
  const had = reached();
  if (date < today && before >= day && n < day && !profile.late[date]) onTime.add(date);
  if (!onTime.has(date) && L.isLate(day, date, before, n, floorDate ?? today)) profile.late[date] = pendingLate[date] = true;
  profile.logs[date] = n;
  pending[date] = n;
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flush, 500);
  if (n > before) {
    replay($('numeral'));
    floatUp($('numeral-wrap'), `+${num(n - before)}`);
  }
  render();
  if (before < day && n >= day) {
    if ($('floor').open) burst($('floor-num'), { colors: ['#10176f', '#ffffff', '#1b26b8'] });
    else burst($('numeral'));
  }
  celebrate(had);
}

const reached = () => [
  ...L.badges(profile, today).filter((b) => b.earned).map((b) => `New badge: ${b.name}`),
  ...L.climb(L.lifetimeTotal(profile.logs)).steps.filter((s) => s.share === 1).map((s) => `Climbed past: ${s.name}`),
];
/** Announce what was reached since `had`. Floor mode covers the toast, so news waits until it closes. */
function celebrate(had = []) {
  const now = reached();
  fresh = [...new Set([...fresh, ...now.filter((news) => !had.includes(news))])].filter((news) => now.includes(news));
  if ($('floor').open || !fresh.length) return;
  toast(fresh.length > 3 ? `${fresh.slice(0, 3).join('. ')}, and ${fresh.length - 3} more` : fresh.join('. '));
  burst($('toast'), { count: 50 });
  fresh = [];
}

// Taps are batched so a set of 100 isn't 100 database writes.
function flush() {
  clearTimeout(flushTimer);
  if (!store || !Object.keys(pending).length) return;
  const changes = pending, late = pendingLate;
  pending = {};
  pendingLate = {};
  store.setCounts(changes, late).catch(saveFailed);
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
  return day <= view.lastOpen ? `${head}: ${num(view.counts[day])} of ${day}${view.meh[day] ? ', logged late' : ''}` : `${head}: ${plural(day, 'pushup')}`;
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
  show('badges-btn', tracking);
  show('exit-btn', user && !tracking);
  show('sync-btn', store && !user && cloud);
  const prestige = profile?.years.length ?? 0;
  document.documentElement.dataset.prestige = prestige && ((prestige - 1) % 4) + 1;
  const asCalendar = tracking && calendarView;
  show('ramp-view', !asCalendar);
  show('calendar-view', asCalendar);
  $('view-btn').textContent = asCalendar ? 'Show as climb' : 'Show as calendar';
  show('climb', landing || tracking);
  show('insights', tracking && L.dayNumber(profile.startDate, today) >= 1);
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
      `On day ${selected} you do ${plural(selected, 'pushup')}. ${selected === 1 ? 'The whole year adds' : `Days 1 to ${selected} add`} up to ${num(selected === 1 ? L.YEAR_TOTAL : L.triangle(selected))}${selected > 1 && selected < L.DAYS ? `, and the whole year to ${num(L.YEAR_TOTAL)}` : ''}. Drag the chart to see any day.`;
  }

  const startDate = profile?.startDate ?? `${today.slice(0, 4)}-01-01`;
  ramp.update({
    selected,
    counts: view?.counts ?? Array.from({ length: L.DAYS + 1 }, (_, d) => d),
    meh: view?.meh ?? [],
    lastOpen: view?.lastOpen ?? selected,
    todayNumber: view?.todayNumber ?? 0,
    months: monthTicks(startDate),
  });
  if (asCalendar) calendar.update({ ...view, startDate, selected });
  if (landing) renderClimb(climbIds, L.triangle(selected), { demoDay: selected });
  if (tracking) {
    renderClimb(climbIds, L.lifetimeTotal(profile.logs));
    if (view.lastOpen) renderInsights(insightIds, { profile, view, today, describe, shortDate, onSelect: (day) => { select(day); $('stage').scrollIntoView({ behavior: 'smooth' }); } });
  }
}

function renderTracker() {
  const { counts, lastOpen, todayNumber, owed, streak, total, daysDone, mehDays, firstMissed, yearDone } = view;
  const date = L.dateOfDay(profile.startDate, selected);
  const count = counts[selected];
  const left = selected - count;
  const open = selected <= lastOpen;
  const isToday = selected === todayNumber;

  $('day-title').textContent = `Day ${selected}`;
  $('day-date').textContent = `${isToday ? 'Today, ' : ''}${longDate(date)}`;
  $('prev-day').disabled = selected <= 1;
  $('next-day').disabled = selected >= L.DAYS;

  const { done, required, gap } = L.soFar(counts, selected);
  $('t-total').textContent = num(done);
  $('t-by').textContent = `Required by day ${selected}`;
  $('t-required').textContent = num(required);
  $('t-bar').style.width = `${Math.min(1, done / required) * 100}%`;
  $('t-gap').textContent = gap > 0 ? `${num(gap)} to go overall` : gap < 0 ? `${num(-gap)} more than required` : 'Right on target';

  let status;
  if (!open) {
    const wait = selected - todayNumber;
    status = `${plural(selected, 'pushup')}, ${wait === 1 ? 'tomorrow' : `in ${wait} days`}.`;
  } else if (left > 0) status = count ? `${num(count)} done, ${num(left)} to go.` : `${plural(selected, 'pushup')} to do.`;
  else if (left < 0) status = `Done, plus ${num(-left)} extra.`;
  else status = selected === L.DAYS ? 'Done. That’s the whole climb.' : isToday ? `Done. Tomorrow is ${selected + 1}.` : 'Done.';
  const meh = view.meh[selected];
  $('status').textContent = meh ? `${status} Logged late.` : status;
  const note = meh ? 'You finished this one after the day was over.'
    : !open || left <= 0 ? ''
    : isToday ? 'Finish by midnight to log it on time.'
    : 'This day is over, so it will count as logged late.';
  $('day-note').textContent = note;
  show('day-note', note);
  const prestige = profile.years.length;
  $('prestige-tag').textContent = `★ Prestige ${prestige}`;
  show('prestige-tag', prestige);
  show('prestige-btn', yearDone);

  show('controls', open);
  $('finish-btn').textContent = left > 0 ? (count ? `Did the last ${num(left)}` : `Did all ${num(selected)}`) : 'Day complete';
  $('finish-btn').disabled = left <= 0;
  document.querySelector('[data-add="-1"]').disabled = count === 0;
  if (document.activeElement !== $('exact')) $('exact').value = count;
  show('today-btn', selected !== homeDay());
  show('share-btn', lastOpen);
  $('today-btn').textContent = todayNumber < 1 ? 'Back to day 1' : todayNumber > L.DAYS ? 'Go to day 365' : 'Back to today';

  $('s-total').textContent = num(total);
  $('s-streak').textContent = num(streak);
  $('s-streak-unit').textContent = streak === 1 ? 'day' : 'days';
  $('s-days').textContent = num(daysDone);
  $('s-days-of').textContent = `of ${num(lastOpen)} so far${mehDays ? `, ${num(mehDays)} late` : ''}`;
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
const calendar = new Calendar($('calendar'), $('calendar-tip'), { onSelect: select, describe });
const climbIds = { line: $('c-line'), list: $('c-list') };
const insightIds = {
  week: $('i-week'), days: $('i-days'), weekdayLine: $('i-weekday-line'), weekdays: $('i-weekdays'), records: $('i-records'),
};

// Small preferences for this browser. Storage can be blocked, which only means they aren't remembered.
const pref = {
  get: (key) => { try { return localStorage.getItem(`plusone.${key}`) === '1'; } catch { return false; } },
  set: (key, on) => { try { localStorage.setItem(`plusone.${key}`, on ? '1' : '0'); } catch { /* not remembered */ } },
};
let calendarView = pref.get('calendar');
$('view-btn').onclick = () => {
  calendarView = !calendarView;
  pref.set('calendar', calendarView);
  render();
};

/* ---------- landing and accounts ---------- */

function cloudReady() {
  if (!cloud) {
    toast(firebaseConfig || emulator
      ? 'Couldn’t reach sign-in. Check your connection and reload.'
      : 'Sign-in isn’t set up on this site yet.');
  }
  return Boolean(cloud);
}
async function signIn() {
  if (!cloudReady()) return;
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
$('email-btn').onclick = $('sync-btn').onclick = () => {
  if (!cloudReady()) return;
  setAuthMode('signin');
  $('auth').showModal();
};
// Closed first, because a toast can't show above an open dialog.
$('a-google').onclick = () => { $('auth').close(); signIn(); };
$('exit-btn').onclick = signOut;
$('guest-btn').onclick = () => openStore(guestStore());

/* ---------- email sign-in ---------- */

const AUTH_MODES = {
  signin: { title: 'Sign in', submit: 'Sign in', swap: 'Create an account' },
  signup: { title: 'Create an account', submit: 'Create account', swap: 'I already have an account' },
  reset: { title: 'Reset your password', submit: 'Email me a link', swap: 'Back to sign in' },
};
const AUTH_ERRORS = {
  'auth/invalid-credential': 'That email and password don’t match. If you joined with Google, use the Google button.',
  'auth/email-already-in-use': 'That email already has an account. Sign in instead, or use the Google button if you joined that way.',
  'auth/invalid-email': 'That email address doesn’t look right.',
  'auth/missing-email': 'Enter your email address.',
  'auth/weak-password': 'Use a password of at least 6 characters.',
  'auth/password-does-not-meet-requirements': 'That password is too simple. Try a longer one with a mix of characters.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes, or reset your password.',
  'auth/user-disabled': 'This account has been turned off.',
  'auth/network-request-failed': 'Couldn’t connect. Check your connection and try again.',
  'auth/operation-not-allowed': 'Email sign-in isn’t turned on for this site yet.',
};
AUTH_ERRORS['auth/wrong-password'] = AUTH_ERRORS['auth/user-not-found'] = AUTH_ERRORS['auth/invalid-credential'];

let authMode = 'signin';
function setAuthMode(mode) {
  authMode = mode;
  const { title, submit, swap } = AUTH_MODES[mode];
  $('a-title').textContent = title;
  $('a-submit').textContent = submit;
  $('a-swap').textContent = swap;
  $('a-message').textContent = '';
  const signup = mode === 'signup', reset = mode === 'reset';
  show('a-google-row', !reset);
  show('a-name-row', signup);
  show('a-password-row', !reset);
  show('a-note', signup);
  show('a-forgot', mode === 'signin');
  $('a-name').required = signup;
  $('a-password').required = !reset;
  $('a-password').minLength = signup ? 6 : 0;
  $('a-password').autocomplete = signup ? 'new-password' : 'current-password';
  $('a-password').value = '';
}
$('a-swap').onclick = () => setAuthMode(authMode === 'signin' ? 'signup' : 'signin');
$('a-forgot').onclick = () => setAuthMode('reset');
$('a-close').onclick = () => $('auth').close();
$('auth').onclose = () => { $('a-password').value = ''; };
$('a-form').onsubmit = async (e) => {
  e.preventDefault();
  const mode = authMode;
  const email = $('a-email').value.trim(), password = $('a-password').value, name = $('a-name').value.trim();
  if (mode === 'signup' && !name) { $('a-message').textContent = 'Enter your first name.'; return; }
  const buttons = ['a-submit', 'a-swap', 'a-forgot', 'a-google'];
  for (const id of buttons) $(id).disabled = true;
  $('a-message').textContent = '';
  try {
    // Signing in closes the dialog through cloud.onUser.
    if (mode === 'signin') await cloud.emailSignIn(email, password);
    else if (mode === 'signup') await cloud.emailSignUp(email, password, name);
    else {
      // Same answer either way, so the form doesn't reveal who has an account.
      await cloud.resetPassword(email).catch((err) => { if (err.code !== 'auth/user-not-found') throw err; });
      $('a-message').textContent = `If ${email} has an account, a reset link is on its way. Check your spam folder too.`;
    }
  } catch (err) {
    if (!AUTH_ERRORS[err.code]) console.error(err);
    $('a-message').textContent = AUTH_ERRORS[err.code] ?? 'That didn’t work. Try again.';
  } finally {
    for (const id of buttons) $(id).disabled = false;
  }
};

/* ---------- onboarding ---------- */

const nextNewYear = () => (today.endsWith('-01-01') ? today : `${Number(today.slice(0, 4)) + 1}-01-01`);
const startLimits = () => {
  const min = L.addDays(today, 1 - L.DAYS);
  const last = profile?.years.at(-1); // a new year can't overlap a finished one
  const free = last ? L.nextStart(last) : min;
  return { min: free > min ? free : min, max: L.addDays(today, 366) };
};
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
  $('floor').style.setProperty('--fill', `${Math.min(1, count / selected) * 100}%`);
  renderPace();
}
/** Time since the first tap, and the pace once there's enough of a set to judge. */
function renderPace() {
  const seconds = floorStart ? Math.floor(((floorEnd || performance.now()) - floorStart) / 1000) : 0;
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  $('floor-pace').textContent = !floorStart ? '' : floorReps >= 5 && seconds >= 5 ? `${clock}, ${Math.round((floorReps * 60) / seconds)} a minute` : clock;
}
let floorStart = 0, floorEnd = 0, floorReps = 0, floorClock = 0;
let sound = pref.get('sound');
const renderSound = () => {
  $('floor-sound').textContent = sound ? 'Turn sound off' : 'Turn sound on';
};
$('floor-sound').onclick = () => {
  sound = !sound;
  pref.set('sound', sound);
  renderSound();
  if (sound) repSound(0.5, false);
};
$('floor-btn').onclick = () => {
  floorDate = today;
  floorStart = floorEnd = floorReps = 0;
  floorClock = setInterval(renderPace, 1000);
  renderSound();
  $('floor').showModal();
  $('floor-tap').focus({ focusVisible: false });
  renderFloor();
  keepAwake();
};
$('floor-tap').onclick = () => {
  const now = performance.now();
  if (now - lastTap < 200) return; // a face often lands twice
  lastTap = now;
  floorStart ||= now;
  floorReps++;
  const finishing = view.counts[selected] + 1 === selected;
  if (finishing) floorEnd = now; // the clock stops when the day is done
  add(1);
  if (sound) repSound(Math.min(1, view.counts[selected] / selected), finishing);
  replay($('floor-num'));
  navigator.vibrate?.(20);
};
$('floor-undo').onclick = () => {
  floorReps = Math.max(0, floorReps - 1);
  if (view.counts[selected] <= selected) floorEnd = 0;
  add(-1);
};
$('floor-close').onclick = () => $('floor').close();
$('floor').onclose = () => {
  floorDate = null;
  clearInterval(floorClock);
  flush();
  wakeLock?.release();
  wakeLock = null;
  if (profile) celebrate(reached());
};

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
  // Moving on from a finished year is a prestige, whichever button they used.
  if (view.yearDone && start >= L.nextStart(profile.startDate)) return prestigeTo(start);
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
  pendingLate = {};
  $('profile').close();
  store.remove().catch(saveFailed);
  board?.remove().catch(saveFailed);
};

/* ---------- badges and prestige ---------- */

$('badges-btn').onclick = () => {
  renderMedals({ count: $('g-count'), progress: $('g-progress'), next: $('g-next'), scroll: $('g-scroll') }, L.badges(profile, today), profile.years.length);
  $('badges').showModal();
  $('g-scroll').scrollTop = 0;
};
$('g-close').onclick = () => $('badges').close();

$('prestige-btn').onclick = () => {
  const min = L.nextStart(profile.startDate);
  const { min: earliest, max } = startLimits();
  $('r-title').textContent = `Prestige ${profile.years.length + 1}`;
  Object.assign($('r-start'), { min: min > earliest ? min : earliest, max, value: min > today ? min : today });
  $('prestige').showModal();
};
$('r-close').onclick = () => $('prestige').close();
$('r-go').onclick = () => {
  const start = $('r-start').value;
  if (!validStart(start) || start < L.nextStart(profile.startDate)) {
    $('r-start').reportValidity();
    return;
  }
  $('prestige').close();
  prestigeTo(start);
};

function prestigeTo(start) {
  flush();
  const had = reached();
  profile.years = [...profile.years, profile.startDate];
  profile.startDate = start;
  selected = homeDay();
  render();
  ramp.intro();
  store.prestige(start, profile.years).catch(saveFailed);
  publishEntry();
  celebrate(had);
}

/* ---------- share card ---------- */

const LINK = 'https://crowley2012.github.io/plus-one/';
let cardUrl = '';
let cardFile = null;
let cardTurn = 0;

function shareMessage() {
  const day = homeDay();
  const where = view.yearDone ? 'I finished all 365 days of Plus One' : `I’m on day ${day} of Plus One`;
  return `${where}: ${plural(view.total, 'pushup')} so far, adding one more every day. Join me: ${LINK}`;
}
async function drawCard() {
  const turn = ++cardTurn; // typing a name redraws the card, and only the newest drawing counts
  const blob = await shareCard({
    name: $('h-name').value.trim(), day: homeDay(), view, prestige: profile.years.length,
    climbed: height(L.climb(L.lifetimeTotal(profile.logs)).metres),
    badges: L.badges(profile, today).filter((b) => b.earned).length,
    link: LINK.replace(/^https:\/\/|\/$/g, ''),
  });
  if (turn !== cardTurn) return;
  URL.revokeObjectURL(cardUrl);
  cardUrl = URL.createObjectURL(blob);
  cardFile = new File([blob], 'plus-one.png', { type: 'image/png' });
  $('h-image').src = $('h-save').href = cardUrl;
}
const cardFailed = (err) => { console.error(err); toast('Couldn’t make the image. Try again.'); };
$('share-btn').onclick = async () => {
  let saved = null;
  try { saved = localStorage.getItem('plusone.name'); } catch { /* not remembered */ }
  $('h-name').value = user ? myEntry?.name ?? defaultName() : saved ?? '';
  try { await drawCard(); } catch (err) { return cardFailed(err); }
  sendCard();
};
/** Hand the card to the system's share menu. The dialog is only for when that can't open. */
async function sendCard() {
  if (!navigator.share) return openShareDialog(true);
  // The link goes in the text: messaging apps often drop a separate url when there's a picture.
  const text = shareMessage(), full = { files: [cardFile], text };
  try {
    await navigator.share(navigator.canShare?.(full) ? full : { text }); // some browsers only share text
    $('share').close();
  } catch (err) {
    // They closed the share menu, or tapped again while it was opening.
    if (err.name === 'AbortError' || err.name === 'InvalidStateError') return;
    console.error(err);
    // Drawing took so long that the tap no longer counts, so a fresh tap in the dialog will do.
    openShareDialog(err.name !== 'NotAllowedError' || $('share').open);
  }
}
function openShareDialog(byHand) {
  show('h-share', navigator.share);
  $('h-copy').classList.toggle('primary', !navigator.share);
  show('h-copy', byHand);
  show('h-save', byHand);
  if (!$('share').open) $('share').showModal();
}
$('h-share').onclick = sendCard;
$('h-name').oninput = () => {
  if (!user) try { localStorage.setItem('plusone.name', $('h-name').value.trim()); } catch { /* not remembered */ }
  drawCard().catch(cardFailed);
};
$('h-copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(shareMessage());
    $('h-copy').textContent = 'Copied';
    setTimeout(() => { $('h-copy').textContent = 'Copy link'; }, 2000);
  } catch {
    $('share').close();
    toast(`Couldn’t copy. The link is ${LINK}`);
  }
};
$('h-close').onclick = () => $('share').close();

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
  const entry = entryFor(myEntry?.name ?? defaultName());
  if (myEntry && Object.keys(entry).every((k) => entry[k] === myEntry[k])) return;
  publish(entry).catch(console.error);
}

let badgesAllowed = true;
function entryFor(name) {
  const entry = L.boardEntry(profile, name, today);
  if (!badgesAllowed) delete entry.badges;
  return entry;
}
/** Save an entry. Database rules from before badges were counted refuse that field, so drop it and retry. */
async function publish(entry) {
  const target = board;
  try {
    await target.publish(entry);
  } catch (err) {
    if (err.code !== 'permission-denied' || !('badges' in entry)) throw err;
    const { badges, ...rest } = entry;
    await target.publish(rest);
    badgesAllowed = false;
  }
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
  show('b-message', !boardRows.length);
  $('b-message').textContent = 'Nobody is on the board yet.';
  show('b-scroll', boardRows.length);
  const by = document.querySelector('#b-sort input:checked').value;
  // Your own badge count is known here even if the database rules don't accept it yet.
  const rows = boardRows.map((r) => (r.uid === user.uid ? { ...r, badges: L.badges(profile, today).filter((b) => b.earned).length } : r));
  renderRanks({ podium: $('b-podium'), list: $('b-rows') }, rows, { by, uid: user.uid, today, shortDate });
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
$('b-sort').onchange = () => { if (boardRows.length) renderBoard(); };
$('b-close').onclick = () => $('board').close();
$('b-form').onsubmit = async (e) => {
  e.preventDefault();
  const name = $('b-name').value.trim();
  if (!name) return toast('Enter a name for the leaderboard.');
  try {
    await publish(entryFor(name));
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
