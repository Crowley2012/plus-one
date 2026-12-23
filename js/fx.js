// Celebration effects. All of them are decoration: with reduced motion they do nothing.
const still = matchMedia('(prefers-reduced-motion: reduce)');
let canvas = null, ctx, bits = [], last = 0;

function frame(now) {
  const dt = Math.min(0.04, (now - last) / 1000);
  last = now;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  bits = bits.filter((b) => (b.life -= dt) > 0 && b.y < innerHeight + 40);
  for (const b of bits) {
    b.vy += 1100 * dt;
    b.vx *= 1 - 1.2 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.turn += b.spin * dt;
    ctx.save();
    ctx.globalAlpha = Math.min(1, b.life * 2);
    ctx.translate(b.x, b.y);
    ctx.rotate(b.turn);
    ctx.fillStyle = b.color;
    ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h * Math.abs(Math.cos(b.turn * 1.7)) + 1);
    ctx.restore();
  }
  if (bits.length) return requestAnimationFrame(frame);
  canvas.remove();
  canvas = null;
}

/** Throw little columns out of the middle of `el`. */
export function burst(el, { count = 90, colors } = {}) {
  if (still.matches) return;
  const css = getComputedStyle(document.documentElement);
  colors ??= ['--done', '--done', '--ink', '--line'].map((name) => css.getPropertyValue(name).trim());
  const idle = !canvas;
  if (idle) {
    canvas = Object.assign(document.createElement('canvas'), { className: 'fx' });
    canvas.setAttribute('aria-hidden', 'true');
    ctx = canvas.getContext('2d');
  }
  // An open dialog sits above everything else, so the effect has to live inside it.
  const host = document.querySelector('dialog[open]') ?? document.body;
  if (canvas.parentNode !== host) host.append(canvas);
  canvas.width = innerWidth * devicePixelRatio;
  canvas.height = innerHeight * devicePixelRatio;
  const box = el.getBoundingClientRect();
  const x = box.x + box.width / 2, y = Math.min(innerHeight * 0.8, Math.max(innerHeight * 0.2, box.y + box.height / 2));
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
    const speed = 350 + Math.random() * 650;
    bits.push({
      x: x + (Math.random() - 0.5) * box.width * 0.6, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      w: 5 + Math.random() * 4, h: 10 + Math.random() * 16, turn: Math.random() * 6, spin: (Math.random() - 0.5) * 12,
      life: 1.4 + Math.random() * 0.9, color: colors[i % colors.length],
    });
  }
  if (idle) { last = performance.now(); requestAnimationFrame(frame); }
}

/** A "+5" that lifts off and fades. */
export function floatUp(host, text) {
  if (still.matches) return;
  const el = Object.assign(document.createElement('span'), { className: 'float-up', textContent: text });
  el.setAttribute('aria-hidden', 'true');
  el.style.left = `${35 + Math.random() * 30}%`;
  el.onanimationend = () => el.remove();
  host.append(el);
}

let audio = null;
function note(freq, at, length, volume) {
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  osc.connect(gain).connect(audio.destination);
  osc.start(at);
  osc.stop(at + length);
}
/** A blip that rises in pitch with `share` (0 to 1), then a chord when the day is done. */
export function repSound(share, done) {
  try {
    audio ??= new AudioContext();
    if (audio.state !== 'running') audio.resume(); // iOS also has 'interrupted', after a call or a locked screen
    const t = audio.currentTime;
    if (done) [523, 659, 784, 1047].forEach((f, i) => note(f, t + i * 0.09, 0.5, 0.2));
    else note(260 + 260 * share, t, 0.12, 0.25);
  } catch { /* sound is optional */ }
}
