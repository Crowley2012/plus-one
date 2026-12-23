// The achievements sheet: a medal per badge, with its outline tracing progress until it's earned.
const num = (n) => n.toLocaleString('en-US');
const make = (tag, className, textContent) => Object.assign(document.createElement(tag), { className, textContent });

// One outline per kind of badge, in a 100 by 100 box, starting from the top.
const OUTLINE = {
  run: 'M50 6a44 44 0 1 1-.01 0z',
  total: 'M50 4 90 27v46L50 96 10 73V27z',
  extra: 'M50 3 97 50 50 97 3 50z',
  year: 'M50 5 90 18v32q0 30-40 46Q10 80 10 50V18z',
};
const GROUPS = [
  ['On-time streaks', ['run']],
  ['All-time pushups', ['total']],
  ['Extras and full years', ['extra', 'yearDays', 'prestige']],
];
const face = ({ kind, goal }) =>
  kind === 'extra' ? `+${goal}` : kind === 'prestige' ? `★${goal}` : goal >= 1000 ? `${Math.round(goal / 1000)}K` : String(goal);

function tile(badge) {
  const { kind, name, how, have, goal, earned } = badge;
  const li = make('li', earned ? 'earned' : 'locked');
  const label = badge.face ?? face(badge);
  const path = OUTLINE[kind] ?? OUTLINE.year;
  const medal = make('span', 'medal');
  medal.setAttribute('aria-hidden', 'true');
  medal.innerHTML = `<svg viewBox="0 0 100 100"><path class="plate" d="${path}"/><path class="trace" pathLength="100" stroke-dasharray="${earned ? 100 : (have / goal) * 100} 200" d="${path}"/>
    <text x="50" y="51" font-size="${{ 1: 42, 2: 38, 3: 30 }[label.length] ?? 25}" text-anchor="middle" dominant-baseline="central">${label}</text></svg>`;
  li.append(medal, make('strong', '', name), make('p', '', how), make('small', '', earned ? 'Earned' : `${num(have)} of ${num(goal)}`));
  return li;
}

export function renderMedals({ count, progress, next, scroll }, badges, prestige) {
  const earned = badges.filter((b) => b.earned).length;
  count.textContent = `${earned} of ${badges.length} earned`;
  Object.assign(progress, { max: badges.length, value: earned });
  const closest = badges.filter((b) => !b.earned).sort((a, b) => b.have / b.goal - a.have / a.goal)[0];
  next.textContent = closest ? `Closest: ${closest.name}, ${num(closest.have)} of ${num(closest.goal)}.` : 'You’ve earned every badge.';

  const section = (title, items, note) => {
    const list = make('ul', 'medals');
    list.append(...items);
    const heading = make('h3', '', title);
    heading.append(make('small', '', `${items.filter((li) => li.classList.contains('earned')).length} of ${items.length}`));
    return note ? [heading, make('p', 'note', note), list] : [heading, list];
  };
  const colors = ['Mint', 'Sky', 'Pink', 'Lime'].map((name, i) => {
    const goal = i + 1;
    const li = tile({ kind: 'run', face: '', name, how: goal === 1 ? 'Prestige once' : `Prestige ${goal} times`, goal, have: Math.min(goal, prestige), earned: prestige >= goal });
    li.classList.add('swatch');
    li.dataset.prestige = goal; // style.css gives the medal that prestige's color
    return li;
  });
  scroll.replaceChildren(
    ...GROUPS.flatMap(([title, kinds]) => section(title, badges.filter((b) => kinds.includes(b.kind)).map(tile))),
    ...section('Prestige colors', colors, 'Finish all 365 days to prestige. Each one gives the app a new color.'),
  );
}
