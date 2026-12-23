// Draws a progress card as an image. The only personal detail on it is the name passed in.
import { DAYS } from './logic.js';

const W = 1080, H = 1350, M = 80;

export async function shareCard({ name, day, view, prestige, climbed, badges, link }) {
  await document.fonts?.load('800 100px Archivo').catch(() => {});
  const css = getComputedStyle(document.documentElement);
  const color = (name) => css.getPropertyValue(name).trim();
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const ctx = canvas.getContext('2d');
  const text = (value, x, y, size, weight, fill, align = 'left') => {
    ctx.font = `${weight} ${size}px Archivo, system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.fillStyle = fill;
    ctx.fillText(value, x, y);
  };
  ctx.fillStyle = color('--ground');
  ctx.fillRect(0, 0, W, H);

  text('Plus One', M, 125, 46, 800, color('--ink'));
  if (prestige) text(`★ Prestige ${prestige}`, W - M, 125, 40, 650, color('--done'), 'right');

  // The day number, filled as far as the day is done, like the one on the page.
  const label = String(day);
  ctx.font = '800 500px Archivo, system-ui, sans-serif';
  const size = Math.min(500, (500 * (W - 2 * M)) / ctx.measureText(label).width);
  ctx.font = `800 ${size}px Archivo, system-ui, sans-serif`;
  const box = ctx.measureText(label);
  const base = 395 + box.actualBoundingBoxAscent / 2, tall = box.actualBoundingBoxAscent;
  const share = Math.min(1, view.counts[day] / day);
  const fill = ctx.createLinearGradient(0, base, 0, base - tall);
  fill.addColorStop(share, color('--done'));
  fill.addColorStop(share, color('--ink'));
  text(label, W / 2, base, size, 800, share === 1 ? color('--done') : share ? fill : color('--ink'), 'center');
  // Shrink rather than cut a long name.
  const fit = (value, y, size, weight, fill, width = W - 2 * M) => {
    ctx.font = `${weight} ${size}px Archivo, system-ui, sans-serif`;
    text(value, W / 2, y, Math.min(size, (size * width) / ctx.measureText(value).width), weight, fill, 'center');
  };
  const done = view.counts[day], isToday = day === view.todayNumber;
  fit(name ? `${name} is on day ${day}` : `Day ${day} of ${DAYS}`, 690, 64, 800, color('--ink'));
  fit(done >= day ? `${done.toLocaleString('en-US')} pushups done${isToday ? ' today' : ''}`
    : done ? `${done} of ${day} pushups done${isToday ? ' today' : ''}`
    : `${day} pushup${day === 1 ? '' : 's'} to do${isToday ? ' today' : ''}`, 750, 40, 500, color('--soft'));

  [[view.total.toLocaleString('en-US'), 'pushups'], [view.streak.toLocaleString('en-US'), 'day streak'], [climbed, 'climbed'], [String(badges), badges === 1 ? 'badge' : 'badges']].forEach(([value, label], i) => {
    const x = M + (i * (W - 2 * M)) / 4;
    text(value, x, 870, 54, 750, color('--ink'));
    text(label, x, 912, 32, 400, color('--soft'));
  });

  const foot = H - 170, top = 235, pitch = (W - 2 * M) / DAYS;
  for (let d = 1; d <= DAYS; d++) {
    const h = Math.max(4, (d / DAYS) * top), x = M + (d - 1) * pitch;
    const open = d <= view.lastOpen, part = open ? Math.min(1, view.counts[d] / d) : 0;
    ctx.fillStyle = color(open && d !== view.todayNumber ? '--owed' : '--ahead');
    ctx.fillRect(x, foot - h, pitch + 0.3, h);
    ctx.fillStyle = color(view.meh[d] ? '--meh' : '--done');
    ctx.fillRect(x, foot - h * part, pitch + 0.3, h * part);
  }
  text('Join me:', M, H - 75, 38, 500, color('--ink'));
  text(link, W - M, H - 75, 46, 750, color('--done'), 'right');
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No image'))), 'image/png'));
}
