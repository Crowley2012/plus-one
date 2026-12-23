// The year as month grids: the same days and colors as the ramp, laid out by weekday.
import { DAYS, dateOfDay } from './logic.js';

export class Calendar {
  constructor(root, tip, { onSelect, describe }) {
    Object.assign(this, { root, tip, describe, cells: [] });
    const dayAt = (e) => Number(e.target.closest('[data-day]')?.dataset.day);
    root.addEventListener('click', (e) => { const day = dayAt(e); if (day) onSelect(day); });
    root.addEventListener('pointermove', (e) => this.showTip(dayAt(e)));
    root.addEventListener('pointerleave', () => { tip.hidden = true; });
    root.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, PageUp: -30, PageDown: 30 }[e.key];
      const target = e.key === 'Home' ? 1 : e.key === 'End' ? DAYS : step && this.selected + step;
      if (!target) return;
      e.preventDefault();
      onSelect(Math.min(DAYS, Math.max(1, target)));
    });
  }

  build(startDate) {
    this.startDate = startDate;
    this.cells = [];
    const months = [];
    let grid;
    for (let day = 1; day <= DAYS; day++) {
      const date = new Date(`${dateOfDay(startDate, day)}T00:00:00Z`);
      const cell = document.createElement('i');
      cell.dataset.day = day;
      if (day === 1 || date.getUTCDate() === 1) {
        const month = document.createElement('div');
        const label = document.createElement('span');
        label.textContent = date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
        grid = document.createElement('div');
        month.append(label, grid);
        months.push(month);
        cell.style.gridColumnStart = date.getUTCDay() + 1;
      }
      grid.append(cell);
      this.cells[day] = cell;
    }
    this.root.replaceChildren(...months);
  }

  showTip(day) {
    const { tip, root } = this;
    tip.hidden = !day;
    if (!day) return;
    tip.textContent = this.describe(day);
    const cell = this.cells[day].getBoundingClientRect(), box = root.parentNode.getBoundingClientRect();
    const half = tip.offsetWidth / 2;
    tip.style.left = `${Math.min(box.width - half, Math.max(half, cell.x - box.x + cell.width / 2))}px`;
    tip.style.top = `${cell.y - box.y - tip.offsetHeight - 6}px`;
  }

  update({ startDate, counts, meh, selected, lastOpen, todayNumber }) {
    if (startDate !== this.startDate) this.build(startDate);
    this.selected = selected;
    for (let day = 1; day <= DAYS; day++) {
      const cell = this.cells[day];
      const isOpen = day <= lastOpen;
      const share = isOpen ? Math.min(1, counts[day] / day) : 0;
      const rest = isOpen && day !== todayNumber ? 'var(--owed)' : 'var(--ahead)';
      const fill = meh[day] ? 'var(--meh)' : 'var(--done)';
      cell.style.background = share === 1 ? fill : share ? `linear-gradient(to top, ${fill} ${share * 100}%, ${rest} 0)` : rest;
      cell.className = `${day === selected ? 'selected' : ''} ${day === todayNumber ? 'today' : ''}`.trim();
    }
    this.root.setAttribute('aria-valuenow', selected);
    this.root.setAttribute('aria-valuetext', this.describe(selected));
  }
}
