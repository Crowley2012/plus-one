// The leaderboard: a podium for the top three, then everyone with their numbers.
import { DAYS, dayNumber, liveStreak } from './logic.js';

const num = (n) => (n === undefined ? '–' : n.toLocaleString('en-US'));
const make = (tag, className, ...kids) => {
  const el = Object.assign(document.createElement(tag), { className });
  el.append(...kids);
  return el;
};
const UNITS = { total: 'pushups', streak: 'day streak', badges: 'badges' };

export function renderRanks({ podium, list }, entries, { by, uid, today, shortDate }) {
  const value = (r) => r[by] ?? -1; // entries saved before badges were counted have none
  const rows = entries
    .map((r) => ({ ...r, streak: liveStreak(r, today) }))
    .sort((a, b) => value(b) - value(a) || b.total - a.total);
  const rankOf = (r) => 1 + rows.findIndex((o) => value(o) === value(r));
  const top = Math.max(1, value(rows[0] ?? {}));
  // Each person's initial and star wear their own prestige color, not the viewer's.
  const tint = (el, r) => { el.dataset.prestige = r.prestige ? ((r.prestige - 1) % 4) + 1 : 0; return el; };
  const face = (r) => tint(make('span', 'face', [...r.name][0].toUpperCase()), r);

  podium.hidden = rows.length < 2;
  podium.replaceChildren(...rows.slice(0, 3).map((r, i) => {
    const place = make('div', `place p${i + 1}`, face(r), make('strong', '', r.name), make('span', 'block', make('b', '', num(rankOf(r))), make('span', '', num(r[by])), make('small', '', UNITS[by])));
    place.classList.toggle('me', r.uid === uid);
    return place;
  }));

  list.replaceChildren(...rows.map((r) => {
    const rank = rankOf(r), day = dayNumber(r.startDate, today);
    const name = make('strong', '', r.name);
    if (r.uid === uid) name.append(make('em', '', 'You'));
    if (r.prestige) {
      const star = tint(make('span', 'star', `★${num(r.prestige)}`), r);
      star.title = `Prestige ${r.prestige}`;
      star.setAttribute('role', 'img');
      star.setAttribute('aria-label', `Prestige ${r.prestige}`);
      name.append(star);
    }
    const where = day < 1 ? `Starts ${shortDate(r.startDate)}` : day > DAYS ? 'Year finished' : `On day ${day}`;
    const stat = (key, label) => make('div', key === by ? 'on' : '', make('dt', '', label), make('dd', '', num(r[key])));
    const li = make('li', r.uid === uid ? 'me' : '',
      make('span', `rank r${rank}`, String(rank)), face(r), make('div', 'who-is', name, make('small', '', where)),
      make('dl', '', stat('total', 'Pushups'), stat('streak', 'Streak'), stat('daysDone', 'Days'), stat('badges', 'Badges')));
    li.style.setProperty('--share', `${(Math.max(0, value(r)) / top) * 100}%`);
    return li;
  }));
}
