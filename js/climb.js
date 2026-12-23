// Landmarks in a rising row, each filling from the ground up as the pushups pass it.
import { climb } from './logic.js';

// Silhouettes in a 48 by 48 box, standing on its bottom edge, in the order of LANDMARKS.
const SHAPES = [
  'M4 16q0-4 4-4h32q4 0 4 4v28h-3a4 4 0 0 1-8 0H17a4 4 0 0 1-8 0H4zM9 17v7h30v-7zM9 29v7h30v-7z',
  'M18 48V17h-2v-3h3l5-13 5 13h3v3h-2v31zM24 19a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  'M23 12 2 48h28zM25 13l7 35h14z',
  'M23 1h2l2 21 3 10H18l3-10zM17 34h14l8 14h-8q-2-7-7-7t-7 7H9z',
  'M23.5 0h1v10h2v10h2v10h3v8h3v10h-21V38h3v-8h3V20h2V10h1.5z',
  'M0 48q9-19 18-22t12-1q8 5 18 23z',
  'M19.5 13h9l1.7 7-3 3-3.2-4-3.2 4-3-3zM17 24l4 3 3-4 3 4 4-3q6 15 17 24H0q11-9 17-24z',
  'M0 48 12 28l5 5 9-20 7 13 4-4 11 26z',
  'M14 19l5-2 5 1 5-1 5 2q5 19 14 29H0q9-10 14-29z',
  'M24 3l5 10 3-1 5 12 4 3 7 21H0l8-17 4-2 6-14z',
  'M24 3q3 0 3 6v10l18 11v4l-18-5v10l6 5v3l-9-2-9 2v-3l6-5V29L3 34v-4l18-11V9q0-6 3-6z',
  'M0 48q14-4 17-17h14q3 13 17 17zM37 6a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
  'M24 1q9 9 9 22v9l6 7v7l-9-5H18l-9 5v-7l6-7v-9q0-13 9-22zM24 15a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
];
// How a landmark reads mid-sentence, where that isn't just "level with" its name.
const REACHED = {
  'Double-decker bus': 'level with a double-decker bus', 'Great Pyramid': 'level with the Great Pyramid', 'Eiffel Tower': 'level with the Eiffel Tower',
  'Burj Khalifa': 'level with the Burj Khalifa', 'Airliner cruising height': 'at airliner cruising height', 'Edge of space': 'at the edge of space',
};
const num = (n) => n.toLocaleString('en-US');
export const height = (m) => (m < 10000 ? `${num(m < 100 ? m : Math.round(m))} m` : `${num(Math.round(m / 100) / 10)} km`);

let built = false, shown = null;
export function renderClimb({ line, list }, total, { demoDay = 0 } = {}) {
  const { metres, steps, next } = climb(total);
  const lead = demoDay ? `By day ${demoDay} you’ll have climbed ${height(metres)}.` : metres ? `You’ve climbed ${height(metres)}.` : 'Your first pushup starts the climb.';
  const rest = !next ? ' You’re in space. There’s nothing left to climb.'
    : ` ${height(Math.max(0.1, Math.round((next.metres - metres) * 10) / 10))} more and you’re ${REACHED[next.name] ?? `level with ${next.name}`}.`;
  line.textContent = lead + rest;
  if (!built) {
    built = true;
    list.innerHTML = steps.map((s, i) => `<li style="--i:${i}"><svg viewBox="0 0 48 48" aria-hidden="true">
      <linearGradient id="climb-${i}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="48" y2="0"><stop class="up"/><stop class="to-go"/></linearGradient>
      <path fill="url(#climb-${i})" fill-rule="evenodd" d="${SHAPES[i]}"/></svg><strong>${s.name}</strong><small></small></li>`).join('');
  }
  steps.forEach((s, i) => {
    const li = list.children[i];
    li.className = s.share === 1 ? 'passed' : s === next ? 'next' : '';
    for (const stop of li.querySelectorAll('stop')) stop.setAttribute('offset', s.share);
    li.lastChild.textContent = `${height(s.metres)}${s.share === 1 ? ', passed' : ''}`;
  });
  // Bring the current landmark into view when it changes, with the one before it for context.
  if (next?.name === shown) return;
  shown = next?.name;
  const at = next ? steps.indexOf(next) : steps.length - 1;
  const x = list.children[at].offsetLeft - list.children[0].offsetLeft;
  if (x < list.scrollLeft || x + list.children[at].offsetWidth * 1.5 > list.scrollLeft + list.clientWidth) {
    list.scrollLeft = x - (at ? list.children[at].offsetWidth : 0);
  }
}
