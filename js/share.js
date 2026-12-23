// Draws a progress card as an image. It holds no name, photo or email.
import { DAYS } from './logic.js';

const W = 1080, H = 1350, M = 80;

export async function shareCard({ day, view, prestige, climbed }) {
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
  ctx.font = '800 560px Archivo, system-ui, sans-serif';
  const size = Math.min(560, (560 * (W - 2 * M)) / ctx.measureText(label).width);
  ctx.font = `800 ${size}px Archivo, system-ui, sans-serif`;
  const box = ctx.measureText(label);
  const base = 400 + box.actualBoundingBoxAscent / 2, tall = box.actualBoundingBoxAscent;
  const share = Math.min(1, view.counts[day] / day);
  const fill = ctx.createLinearGradient(0, base, 0, base - tall);
  fill.addColorStop(share, color('--done'));
  fill.addColorStop(share, color('--ink'));
  text(label, W / 2, base, size, 800, share === 1 ? color('--done') : share ? fill : color('--ink'), 'center');
  text(`${view.counts[day].toLocaleString('en-US')} of ${day} pushups${day === view.todayNumber ? ' today' : ''}`, W / 2, 725, 42, 600, color('--ink'), 'center');

  [[view.total.toLocaleString('en-US'), 'pushups'], [view.streak.toLocaleString('en-US'), 'day streak'], [climbed, 'climbed']].forEach(([value, name], i) => {
    const x = M + (i * (W - 2 * M)) / 3;
    text(value, x, 850, 68, 750, color('--ink'));
    text(name, x, 900, 34, 400, color('--soft'));
  });

  const foot = H - 130, top = 260, pitch = (W - 2 * M) / DAYS;
  for (let d = 1; d <= DAYS; d++) {
    const h = Math.max(4, (d / DAYS) * top), x = M + (d - 1) * pitch;
    const open = d <= view.lastOpen, part = open ? Math.min(1, view.counts[d] / d) : 0;
    ctx.fillStyle = color(open && d !== view.todayNumber ? '--owed' : '--ahead');
    ctx.fillRect(x, foot - h, pitch + 0.3, h);
    ctx.fillStyle = color(view.meh[d] ? '--meh' : '--done');
    ctx.fillRect(x, foot - h * part, pitch + 0.3, h * part);
  }
  text('One more pushup every day', M, H - 65, 34, 400, color('--soft'));
  text('crowley2012.github.io/plus-one', W - M, H - 65, 30, 400, color('--soft'), 'right');
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No image'))), 'image/png'));
}
