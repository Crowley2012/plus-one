// Pure challenge maths. Dates are local calendar days as 'YYYY-MM-DD' strings.
export const DAYS = 365;
export const MAX_COUNT = 9999;
export const triangle = (n) => (n * (n + 1)) / 2;
export const YEAR_TOTAL = triangle(DAYS);

const DAY_MS = 86400000;
const toUTC = (iso) => Date.parse(`${iso}T00:00:00Z`);

export function localISO(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export const isISODate = (s) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUTC(s)) && new Date(toUTC(s)).toISOString().startsWith(s);
export const addDays = (iso, n) => new Date(toUTC(iso) + n * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / DAY_MS);

/** Day number of `date`; 1 on the start date, 0 or less before it. */
export const dayNumber = (startDate, date) => daysBetween(startDate, date) + 1;
export const dateOfDay = (startDate, day) => addDays(startDate, day - 1);

/** The earliest day 1 that can follow a year begun on `startDate`. */
export const nextStart = (startDate) => addDays(startDate, DAYS);

export function cleanCount(n) {
  n = Math.trunc(Number(n));
  return Number.isFinite(n) ? Math.min(MAX_COUNT, Math.max(0, n)) : 0;
}

/** Everything the UI shows about the current year, derived from a profile and today's date. */
export function summarize({ startDate, logs, late = {}, years = [] }, today) {
  const todayNumber = dayNumber(startDate, today);
  const lastOpen = Math.min(DAYS, Math.max(0, todayNumber));
  const counts = new Array(DAYS + 1).fill(0); // indexed by day number
  const meh = new Array(DAYS + 1).fill(false); // finished, but only after the day was over
  let total = 0, owed = 0, daysDone = 0, mehDays = 0, firstMissed = null;

  for (let day = 1; day <= lastOpen; day++) {
    const date = dateOfDay(startDate, day);
    const n = cleanCount(logs[date] ?? 0);
    counts[day] = n;
    total += n;
    if (n >= day) {
      daysDone++;
      if (late[date]) { meh[day] = true; mehDays++; }
    } else if (day < todayNumber) { // today isn't owed until it's over
      owed += day - n;
      firstMissed ??= day;
    }
  }

  let day = lastOpen;
  if (day === todayNumber && counts[day] < day) day--; // unfinished today doesn't break a streak
  let streak = 0;
  while (day >= 1 && counts[day] >= day) { streak++; day--; }
  if (day < 1) { // unbroken since day 1, so carry on into finished years that ran straight into this one
    let start = startDate;
    for (const year of [...years].reverse()) {
      if (nextStart(year) !== start) break;
      streak += DAYS;
      start = year;
    }
  }

  return {
    todayNumber, lastOpen, counts, meh, total, owed, daysDone, mehDays, firstMissed, streak,
    yearDone: daysDone === DAYS,
  };
}

export const lifetimeTotal = (logs) => Object.values(logs).reduce((sum, n) => sum + cleanCount(n), 0);

/** Logs with every day before `today` filled in at its target. */
export function caughtUpLogs(startDate, today) {
  const logs = {};
  const end = Math.min(DAYS, dayNumber(startDate, today) - 1);
  for (let day = 1; day <= end; day++) logs[dateOfDay(startDate, day)] = day;
  return logs;
}

/** Summaries of every finished year, then the current one. */
const allYears = (profile, today) =>
  [...(profile.years ?? []), profile.startDate].map((startDate) => ({ startDate, ...summarize({ ...profile, startDate }, today) }));

/**
 * Whether raising a day's count now makes it a meh: the day is over and it wasn't
 * finished in time. Extras on a day that was already finished don't count against it.
 */
export const isLate = (day, date, before, after, today) => date < today && before < day && after > before;

const BADGES = [
  // Runs only count days that were logged on the day, never mehs.
  ['run', 3, 'Warmed up', 'Log 3 days in a row, each on the day'],
  ['run', 7, 'Full week', 'Log 7 days in a row, each on the day'],
  ['run', 30, 'Creature of habit', 'Log 30 days in a row, each on the day'],
  ['run', 100, 'Triple digits', 'Log 100 days in a row, each on the day'],
  ['run', 200, 'Unshakeable', 'Log 200 days in a row, each on the day'],
  ['run', 365, 'Not one meh', 'Log 365 days in a row, each on the day'],
  ['total', 1, 'Plus one', 'Do your first pushup'],
  ['total', 100, 'First hundred', 'Do 100 pushups'],
  ['total', 1000, 'Four figures', 'Do 1,000 pushups'],
  ['total', 10000, 'Ten thousand', 'Do 10,000 pushups'],
  ['total', 33398, 'Over the hump', 'Do 33,398 pushups, half a year’s worth'],
  ['total', 100000, 'Six figures', 'Do 100,000 pushups'],
  ['extra', 10, 'Extra credit', 'Beat a day’s target by 10'],
  ['extra', 50, 'Show-off', 'Beat a day’s target by 50'],
  ['yearDays', 365, 'The whole climb', 'Finish all 365 days of a year'],
  ['prestige', 1, 'Once more', 'Prestige after finishing a year'],
  ['prestige', 3, 'Lifer', 'Prestige 3 times'],
];

/** Every badge with progress towards it. Derived from the logs, so fixing a typo fixes the badges too. */
export function badges(profile, today) {
  const have = { run: 0, total: lifetimeTotal(profile.logs), extra: 0, yearDays: 0, prestige: profile.years?.length ?? 0 };
  let run = 0, expected = null;
  for (const { startDate, lastOpen, counts, meh, daysDone } of allYears(profile, today)) {
    if (startDate !== expected) run = 0;
    expected = nextStart(startDate);
    have.yearDays = Math.max(have.yearDays, daysDone);
    for (let day = 1; day <= lastOpen; day++) {
      run = counts[day] >= day && !meh[day] ? run + 1 : 0;
      have.run = Math.max(have.run, run);
      have.extra = Math.max(have.extra, counts[day] - day);
    }
  }
  return BADGES.map(([kind, goal, name, how]) => ({ name, how, goal, have: Math.min(goal, have[kind]), earned: have[kind] >= goal }));
}

/** The public leaderboard summary of a profile. */
export function boardEntry(profile, name, today) {
  const { daysDone, streak, counts, todayNumber, lastOpen } = summarize(profile, today);
  const unfinishedToday = lastOpen === todayNumber && counts[lastOpen] < lastOpen;
  const streakThrough = dateOfDay(profile.startDate, unfinishedToday ? lastOpen - 1 : lastOpen);
  const total = allYears(profile, today).reduce((sum, y) => sum + y.total, 0);
  const entry = { name, startDate: profile.startDate, total, daysDone, streak, streakThrough };
  const prestige = profile.years?.length;
  return prestige ? { ...entry, prestige } : entry;
}

/** An entry only updates when its owner opens the app, so expire streaks they let lapse. */
export function liveStreak({ streak, streakThrough, startDate }, today) {
  if (dayNumber(startDate, streakThrough) >= DAYS) return streak; // finished the year
  // Two days, not one: the owner's calendar can be a day behind the viewer's.
  return daysBetween(streakThrough, today) <= 2 ? streak : 0;
}
