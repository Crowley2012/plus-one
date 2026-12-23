import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';

test('a full year is 66,795 pushups', () => assert.equal(L.YEAR_TOTAL, 66795));

test('day numbers cross months, leap days and DST', () => {
  assert.equal(L.dayNumber('2027-01-01', '2027-01-01'), 1);
  assert.equal(L.dayNumber('2027-01-01', '2027-12-31'), 365);
  assert.equal(L.dayNumber('2028-02-28', '2028-03-01'), 3);
  assert.equal(L.dayNumber('2027-01-01', '2026-12-31'), 0);
  assert.equal(L.dateOfDay('2027-01-01', 100), '2027-04-10');
});

test('unfinished today is neither owed nor a broken streak', () => {
  const logs = { '2027-01-01': 1, '2027-01-02': 2, '2027-01-03': 1 };
  const s = L.summarize({ startDate: '2027-01-01', logs }, '2027-01-03');
  assert.deepEqual([s.streak, s.owed, s.total, s.daysDone], [2, 0, 4, 2]);
});

test('a missed day is owed and resets the streak', () => {
  const logs = { '2027-01-01': 1, '2027-01-02': 1, '2027-01-03': 5 };
  const s = L.summarize({ startDate: '2027-01-01', logs }, '2027-01-03');
  assert.deepEqual([s.streak, s.owed, s.firstMissed, s.total], [1, 1, 2, 7]);
});

test('before the start and after the end', () => {
  const p = { startDate: '2027-01-01', logs: {} };
  assert.equal(L.summarize(p, '2026-12-23').lastOpen, 0);
  const logs = L.caughtUpLogs('2027-01-01', '2028-03-01');
  const s = L.summarize({ ...p, logs }, '2028-03-01');
  assert.deepEqual([s.lastOpen, s.total, s.streak, s.owed], [365, 66795, 365, 0]);
});

test('caught-up logs stop at yesterday', () => {
  assert.deepEqual(L.caughtUpLogs('2027-01-01', '2027-01-03'), { '2027-01-01': 1, '2027-01-02': 2 });
  assert.deepEqual(L.caughtUpLogs('2027-01-05', '2027-01-03'), {});
});

test('input cleaning', () => {
  assert.equal(L.cleanCount('12.9'), 12);
  assert.equal(L.cleanCount(-4), 0);
  assert.equal(L.cleanCount('x'), 0);
  assert.equal(L.isISODate('2027-02-30'), false);
  assert.equal(L.isISODate(''), false);
});

test('leaderboard entries and lapsed streaks', () => {
  const p = { startDate: '2027-01-01', logs: { '2027-01-01': 1, '2027-01-02': 2 } };
  const e = L.boardEntry(p, 'Sam', '2027-01-03');
  assert.deepEqual(e, { name: 'Sam', startDate: '2027-01-01', total: 3, daysDone: 2, streak: 2, streakThrough: '2027-01-02', badges: 1 });
  assert.equal(L.boardEntry(p, 'Sam', '2027-01-02').streakThrough, '2027-01-02');
  assert.equal(L.liveStreak(e, '2027-01-04'), 2);
  assert.equal(L.liveStreak(e, '2027-01-05'), 0);
  const full = L.boardEntry({ ...p, logs: L.caughtUpLogs('2027-01-01', '2028-06-01') }, 'Sam', '2028-01-20');
  assert.equal(L.liveStreak(full, '2028-06-01'), 365);
});

test('days are late only when they were not finished in time', () => {
  assert.equal(L.isLate(3, '2027-01-03', 0, 3, '2027-01-04'), true);
  assert.equal(L.isLate(3, '2027-01-03', 0, 3, '2027-01-03'), false);
  assert.equal(L.isLate(3, '2027-01-03', 3, 9, '2027-01-04'), false); // extras
  assert.equal(L.isLate(3, '2027-01-03', 2, 1, '2027-01-04'), false); // corrections down
  const logs = { '2027-01-01': 1, '2027-01-02': 2, '2027-01-03': 1 };
  const late = { '2027-01-02': true, '2027-01-03': true };
  const s = L.summarize({ startDate: '2027-01-01', logs, late }, '2027-01-04');
  assert.deepEqual([s.daysDone, s.mehDays, s.meh[2], s.meh[3]], [2, 1, true, false]);
});

const badge = (p, today, name) => L.badges(p, today).find((b) => b.name === name);

test('streak badges skip late days', () => {
  const p = { startDate: '2027-01-01', logs: L.caughtUpLogs('2027-01-01', '2027-01-08') };
  assert.equal(badge(p, '2027-01-08', 'Full week').earned, true);
  const withMeh = { ...p, late: { '2027-01-04': true } };
  assert.equal(badge(withMeh, '2027-01-08', 'Full week').have, 3);
  assert.equal(badge(withMeh, '2027-01-08', 'Warmed up').earned, true);
});

test('prestige keeps totals, badges and an unbroken streak', () => {
  const year1 = { startDate: '2027-01-01', logs: L.caughtUpLogs('2027-01-01', '2028-01-01'), years: [] };
  assert.equal(L.summarize(year1, '2027-12-31').yearDone, true);
  assert.equal(L.nextStart('2027-01-01'), '2028-01-01');
  const p = { ...year1, startDate: '2028-01-01', years: ['2027-01-01'], logs: { ...year1.logs, '2028-01-01': 1 } };
  assert.deepEqual(L.boardEntry(p, 'Sam', '2028-01-02'), {
    name: 'Sam', startDate: '2028-01-01', total: 66796, daysDone: 1, streak: 366, streakThrough: '2028-01-01', badges: 13, prestige: 1,
  });
  assert.equal(L.summarize(p, '2028-01-02').yearDone, false);
  for (const name of ['Never late', 'The whole climb', 'Once more']) assert.equal(badge(p, '2028-01-02', name).earned, true);
  const gap = { ...p, startDate: '2028-01-02', logs: { ...year1.logs, '2028-01-02': 1 } };
  assert.equal(L.summarize(gap, '2028-01-02').streak, 1);
});

test('the climb fills one landmark at a time', () => {
  assert.equal(L.climb(0).next.name, 'Double-decker bus');
  const c = L.climb(250); // 100 m: past Big Ben, partway to the Great Pyramid
  assert.deepEqual([c.metres, c.next.name], [100, 'Great Pyramid']);
  assert.deepEqual(c.steps.slice(0, 4).map((s) => s.share > 0 && s.share < 1), [false, false, true, false]);
  assert.equal(L.climb(L.YEAR_TOTAL).next.name, 'Edge of space');
  assert.equal(L.climb(1e6).next, null);
});

test('insights skip an unfinished today and count late days as off time', () => {
  const startDate = '2027-01-01'; // a Friday
  const p = { startDate, logs: { ...L.caughtUpLogs(startDate, '2027-01-15'), '2027-01-15': 3 }, late: { '2027-01-08': true } };
  const s = L.insights(p, '2027-01-15');
  assert.deepEqual([s.days, s.longest, s.lastWeek, s.weekBefore], [14, 14, 77, 28]);
  assert.deepEqual(s.weekdays[5], { days: 2, onTime: 1, late: 1 });
  assert.equal(s.best.date, '2027-01-14');
  assert.deepEqual([s.left, s.daysLeft], [L.YEAR_TOTAL - 105 - 3, 351]);
  const empty = L.insights({ startDate, logs: {} }, startDate);
  assert.deepEqual([empty.days, empty.best, empty.average, empty.weekBefore], [0, null, 0, null]);
  assert.equal(L.insights({ startDate, logs: {} }, '2026-12-01').daysLeft, 365);
});

test('longest streak runs across back-to-back years but not a gap', () => {
  const logs = { ...L.caughtUpLogs('2027-01-01', '2028-01-01'), '2028-01-01': 1, '2028-01-02': 2 };
  assert.equal(L.insights({ startDate: '2028-01-01', years: ['2027-01-01'], logs }, '2028-01-02').longest, 367);
  assert.equal(L.insights({ startDate: '2028-01-02', years: ['2027-01-01'], logs }, '2028-01-02').longest, 365);
});

test('total so far is compared with what the days add up to', () => {
  const { counts } = L.summarize({ startDate: '2027-01-01', logs: { '2027-01-01': 1, '2027-01-02': 5, '2027-01-03': 1 } }, '2027-01-03');
  assert.deepEqual(L.soFar(counts, 2), { done: 6, required: 3, gap: -3 });
  assert.deepEqual(L.soFar(counts, 4), { done: 7, required: 10, gap: 3 });
});
