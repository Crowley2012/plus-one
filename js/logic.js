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

export function cleanCount(n) {
  n = Math.trunc(Number(n));
  return Number.isFinite(n) ? Math.min(MAX_COUNT, Math.max(0, n)) : 0;
}

/** Everything the UI shows, derived from a profile and today's date. */
export function summarize({ startDate, logs }, today) {
  const todayNumber = dayNumber(startDate, today);
  const lastOpen = Math.min(DAYS, Math.max(0, todayNumber));
  const counts = new Array(DAYS + 1).fill(0); // indexed by day number
  let total = 0, owed = 0, daysDone = 0, firstMissed = null;

  for (let day = 1; day <= lastOpen; day++) {
    const n = cleanCount(logs[dateOfDay(startDate, day)] ?? 0);
    counts[day] = n;
    total += n;
    if (n >= day) daysDone++;
    else if (day < todayNumber) { // today isn't owed until it's over
      owed += day - n;
      firstMissed ??= day;
    }
  }

  let day = lastOpen;
  if (day === todayNumber && counts[day] < day) day--; // unfinished today doesn't break a streak
  let streak = 0;
  while (day >= 1 && counts[day] >= day) { streak++; day--; }

  return { todayNumber, lastOpen, counts, total, owed, daysDone, firstMissed, streak };
}

export const lifetimeTotal = (logs) => Object.values(logs).reduce((sum, n) => sum + cleanCount(n), 0);

/** Logs with every day before `today` filled in at its target. */
export function caughtUpLogs(startDate, today) {
  const logs = {};
  const end = Math.min(DAYS, dayNumber(startDate, today) - 1);
  for (let day = 1; day <= end; day++) logs[dateOfDay(startDate, day)] = day;
  return logs;
}

/** The public leaderboard summary of a profile. */
export function boardEntry(profile, name, today) {
  const { total, daysDone, streak, counts, todayNumber, lastOpen } = summarize(profile, today);
  const unfinishedToday = lastOpen === todayNumber && counts[lastOpen] < lastOpen;
  const streakThrough = dateOfDay(profile.startDate, unfinishedToday ? lastOpen - 1 : lastOpen);
  return { name, startDate: profile.startDate, total, daysDone, streak, streakThrough };
}

/** An entry only updates when its owner opens the app, so expire streaks they let lapse. */
export function liveStreak({ streak, streakThrough, startDate }, today) {
  if (dayNumber(startDate, streakThrough) >= DAYS) return streak; // finished the year
  // Two days, not one: the owner's calendar can be a day behind the viewer's.
  return daysBetween(streakThrough, today) <= 2 ? streak : 0;
}
