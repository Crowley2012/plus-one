// Three looks at how it's going: the last two weeks, the weekdays, and a few records.
import { DAYS, dateOfDay, insights } from './logic.js';

const num = (n) => n.toLocaleString('en-US');
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekdayOf = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};

let drawn = '';
export function renderInsights(ids, { profile, view, today, describe, shortDate, onSelect }) {
  // Rebuilding on every tap or selection would drop keyboard focus from the bars.
  const key = JSON.stringify([profile, today]);
  if (key === drawn) return;
  drawn = key;
  const s = insights(profile, today);

  const change = s.weekBefore === null ? null : s.lastWeek - s.weekBefore;
  ids.week.textContent = `${num(s.lastWeek)} pushups in ${s.days >= 7 ? 'the last 7 days' : 'your first days'}`
    + (change === null ? '.' : change === 0 ? ', the same as the 7 before.' : `, ${num(Math.abs(change))} ${change > 0 ? 'more' : 'fewer'} than the 7 before.`);
  const first = Math.max(1, view.lastOpen - 13);
  const recent = Array.from({ length: view.lastOpen - first + 1 }, (_, i) => first + i);
  const top = Math.max(...recent.map((day) => Math.max(day, view.counts[day])));
  ids.days.replaceChildren(...recent.map((day) => {
    const date = dateOfDay(profile.startDate, day);
    const bar = el('i', { className: view.meh[day] ? 'late' : '' });
    bar.style.height = `${(view.counts[day] / top) * 100}%`;
    const target = el('b');
    target.style.bottom = `${(day / top) * 100}%`;
    const button = el('button', { type: 'button', onclick: () => onSelect(day) }, el('span', { className: 'plot' }, bar, target), el('small', { textContent: WEEKDAYS[weekdayOf(date)][0] }));
    button.setAttribute('aria-label', describe(day));
    button.dataset.tip = describe(day);
    return button;
  }));

  const ready = s.days >= 7;
  const rate = (w) => (w.days ? (w.onTime + w.late) / w.days : 0);
  const best = Math.max(...s.weekdays.map(rate)), worst = Math.min(...s.weekdays.map(rate));
  const names = (value) => s.weekdays.flatMap((w, i) => (rate(w) === value ? [`${WEEKDAYS[i]}s`] : []));
  const pct = (n) => `${Math.round(n * 100)}%`;
  ids.weekdayLine.textContent = !ready ? 'Finish your first week to see which days you’re best at.'
    : best === worst ? `Every weekday is even, at ${pct(best)} finished.`
    : names(worst).length === 1 ? `${names(worst)[0]} slip most often, at ${pct(worst)} finished.`
    : names(best).length === 1 ? `${names(best)[0]} are your strongest, at ${pct(best)} finished.`
    : 'How often you finish each day’s target.';
  ids.weekdays.hidden = !ready;
  ids.weekdays.replaceChildren(...[1, 2, 3, 4, 5, 6, 0].map((i) => {
    const w = s.weekdays[i];
    const part = (n, className) => {
      const bar = el('i', { className });
      bar.style.width = `${w.days ? (n / w.days) * 100 : 0}%`;
      return bar;
    };
    const li = el('li', {}, el('span', { textContent: WEEKDAYS[i].slice(0, 3) }), el('span', { className: 'track' }, part(w.onTime, ''), ...(w.late ? [part(w.late, 'late')] : [])), el('span', { textContent: pct(rate(w)) }));
    li.dataset.tip = `${w.onTime} on time, ${w.late} late, of ${w.days} ${WEEKDAYS[i]}${w.days === 1 ? '' : 's'}`;
    return li;
  }));

  const record = (name, value, note) => el('div', {}, el('dt', { textContent: name }), el('dd', { textContent: value }), el('dd', { className: 'sub', textContent: note }));
  ids.records.replaceChildren(
    record('Biggest day', num(s.best?.count ?? 0), s.best ? shortDate(s.best.date) : 'nothing logged yet'),
    record('Longest streak', num(s.longest), s.longest === 1 ? 'day' : 'days'),
    record('Average day', num(s.average), 'pushups'),
    record('Left this year', num(s.left), s.left && s.daysLeft ? `averages ${num(Math.ceil(s.left / s.daysLeft))} a day` : s.left ? 'still owed' : `all ${DAYS} days done`),
  );
}
