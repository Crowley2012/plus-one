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
  assert.deepEqual(e, { name: 'Sam', startDate: '2027-01-01', total: 3, daysDone: 2, streak: 2, streakThrough: '2027-01-02' });
  assert.equal(L.boardEntry(p, 'Sam', '2027-01-02').streakThrough, '2027-01-02');
  assert.equal(L.liveStreak(e, '2027-01-04'), 2);
  assert.equal(L.liveStreak(e, '2027-01-05'), 0);
  const full = L.boardEntry({ ...p, logs: L.caughtUpLogs('2027-01-01', '2028-06-01') }, 'Sam', '2028-01-20');
  assert.equal(L.liveStreak(full, '2028-06-01'), 365);
});

test('late days are meh, and only when they were not finished in time', () => {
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

test('streak badges skip mehs', () => {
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
    name: 'Sam', startDate: '2028-01-01', total: 66796, daysDone: 1, streak: 366, streakThrough: '2028-01-01', prestige: 1,
  });
  assert.equal(L.summarize(p, '2028-01-02').yearDone, false);
  for (const name of ['Not one meh', 'The whole climb', 'Once more']) assert.equal(badge(p, '2028-01-02', name).earned, true);
  const gap = { ...p, startDate: '2028-01-02', logs: { ...year1.logs, '2028-01-02': 1 } };
  assert.equal(L.summarize(gap, '2028-01-02').streak, 1);
});
