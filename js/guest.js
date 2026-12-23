// Same interface as the cloud store, backed by this browser only.
const KEY = 'pushcount.guest';

export function readGuest() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY));
    return p?.startDate && p.logs ? p : null;
  } catch { return null; }
}
export const clearGuest = () => localStorage.removeItem(KEY);

export function guestStore() {
  let notify = () => {};
  const save = (p) => { localStorage.setItem(KEY, JSON.stringify(p)); notify(p); };
  return {
    subscribe(cb) {
      notify = cb;
      const onStorage = (e) => { if (e.key === KEY || e.key === null) cb(readGuest()); };
      addEventListener('storage', onStorage);
      cb(readGuest());
      return () => { notify = () => {}; removeEventListener('storage', onStorage); };
    },
    async create(profile) { save(profile); },
    async setCounts(changes, late = {}) {
      const p = readGuest();
      if (!p) return;
      Object.assign(p.logs, changes);
      p.late = { ...p.late, ...late };
      save(p);
    },
    async setStart(startDate) {
      const p = readGuest();
      if (p) save({ ...p, startDate });
    },
    async prestige(startDate, years) {
      const p = readGuest();
      if (p) save({ ...p, startDate, years });
    },
    async remove() { clearGuest(); notify(null); },
  };
}
