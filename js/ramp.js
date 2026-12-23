// The year as 365 columns, each as tall as its day's target.
import { DAYS } from './logic.js';

const AXIS = 24;
const HEAD = 6;

export class Ramp {
  /** onSelect(day) fires on click, drag and arrow keys. describe(day) returns label text. */
  constructor(canvas, tip, { onSelect, describe }) {
    Object.assign(this, { canvas, tip, onSelect, describe });
    this.ctx = canvas.getContext('2d');
    this.state = { counts: [], meh: [], selected: 1, lastOpen: 0, todayNumber: 0, months: [] };
    this.reveal = 1;
    new ResizeObserver(() => this.draw()).observe(canvas);

    let dragging = false;
    canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      canvas.setPointerCapture(e.pointerId);
      onSelect(this.dayAt(e));
    });
    canvas.addEventListener('pointermove', (e) => {
      const day = this.dayAt(e);
      if (dragging) onSelect(day);
      this.showTip(day);
    });
    for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { dragging = false; });
    canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
    canvas.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -30, PageUp: 30 }[e.key];
      const target = e.key === 'Home' ? 1 : e.key === 'End' ? DAYS : step && this.state.selected + step;
      if (!target) return;
      e.preventDefault();
      onSelect(Math.min(DAYS, Math.max(1, target)));
    });
  }

  dayAt(e) {
    const box = this.canvas.getBoundingClientRect();
    const day = Math.floor(((e.clientX - box.left) / box.width) * DAYS) + 1;
    return Math.min(DAYS, Math.max(1, day));
  }

  showTip(day) {
    const { tip, canvas } = this;
    tip.textContent = this.describe(day);
    tip.hidden = false;
    const w = canvas.clientWidth, h = canvas.clientHeight - AXIS;
    const x = ((day - 0.5) / DAYS) * w;
    const half = tip.offsetWidth / 2;
    tip.style.left = `${Math.min(w - half, Math.max(half, x))}px`;
    tip.style.top = `${Math.max(0, h - (day / DAYS) * (h - HEAD) - tip.offsetHeight - 10)}px`;
  }

  update(state) {
    Object.assign(this.state, state);
    this.canvas.setAttribute('aria-valuenow', this.state.selected);
    this.canvas.setAttribute('aria-valuetext', this.describe(this.state.selected));
    this.draw();
  }

  /** Columns rise from left to right once. */
  intro() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t0 = performance.now();
    const step = (now) => {
      this.reveal = Math.min(1, (now - t0) / 1100);
      this.draw();
      if (this.reveal < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  draw() {
    const { canvas, ctx } = this;
    const { counts, meh, selected, lastOpen, todayNumber, months } = this.state;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = devicePixelRatio || 1;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const css = getComputedStyle(canvas);
    const color = (name) => css.getPropertyValue(name).trim();
    const colors = { done: color('--done'), meh: color('--meh'), owed: color('--owed'), ahead: color('--ahead'), ink: color('--ink') };

    const W = canvas.width, base = Math.round((h - AXIS) * dpr), top = base - HEAD * dpr;
    const pitch = W / DAYS;
    const gap = pitch >= 3 ? Math.max(1, Math.round(pitch * 0.25)) : 0;
    const eased = 1 - (1 - this.reveal) ** 3;

    for (let day = 1; day <= DAYS; day++) {
      const x = Math.round((day - 1) * pitch);
      const bw = Math.max(1, Math.round(day * pitch) - x - gap);
      const grow = Math.min(1, Math.max(0, eased * 2 - day / DAYS));
      const full = Math.max(dpr * 2, (day / DAYS) * top) * grow;
      const isOpen = day <= lastOpen;
      ctx.fillStyle = isOpen && day !== todayNumber ? colors.owed : colors.ahead;
      ctx.fillRect(x, base - full, bw, full);
      const share = isOpen ? Math.min(1, (counts[day] ?? 0) / day) : 0;
      if (share) {
        ctx.fillStyle = meh[day] ? colors.meh : colors.done;
        ctx.fillRect(x, base - full * share, bw, full * share);
      }
    }

    // Selected day: a white bracket around its column.
    const sx = Math.round((selected - 0.5) * pitch);
    const sh = Math.max(dpr * 2, (selected / DAYS) * top);
    ctx.fillStyle = colors.ink;
    const half = Math.max(2 * dpr, pitch);
    ctx.fillRect(sx - half, base - sh - 5 * dpr, half * 2, 3 * dpr);
    ctx.fillRect(sx - half, base + 2 * dpr, half * 2, 3 * dpr);

    ctx.font = `500 ${12 * dpr}px Archivo, system-ui, sans-serif`;
    ctx.textBaseline = 'bottom';
    const every = w < 560 ? 2 : 1;
    months.forEach(({ day, label }, i) => {
      const x = (day - 1) * pitch;
      if (i % every === 0 && x + 28 * dpr < W) ctx.fillText(label, x, h * dpr);
    });
  }
}
