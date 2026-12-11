/** Sound + confetti effects. No assets, no dependencies. Works offline. */

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, gain = 0.12, type: OscillatorType = 'sine') {
  const a = audio();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, a.currentTime + start);
  g.gain.setValueAtTime(0.0001, a.currentTime + start);
  g.gain.exponentialRampToValueAtTime(gain, a.currentTime + start + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + start);
  o.stop(a.currentTime + start + dur + 0.02);
}

/** a bright "clink" of a coin dropping into the alkansya */
export function coinSound(enabled = true) {
  if (!enabled) return;
  tone(1975, 0.42, 0.18, 0.09);
  tone(2637, 0.47, 0.32, 0.07);
  tone(3951, 0.5, 0.22, 0.03);
}

export function tapSound(enabled = true) {
  if (!enabled) return;
  tone(880, 0, 0.05, 0.03, 'triangle');
}

export function fanfare(enabled = true) {
  if (!enabled) return;
  [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.45 + i * 0.09, 0.28, 0.07, 'triangle'));
}

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

interface P {
  x: number; y: number; vx: number; vy: number; r: number; vr: number; w: number; h: number; c: string; shape: 0 | 1; life: number;
}

/**
 * Confetti burst. Switched off: the app no longer plays decorative motion. The export and its
 * options stay so existing callers keep working; set CONFETTI to true to bring it back.
 */
const CONFETTI = false;
export function confetti(opts: { x?: number; y?: number; count?: number; host?: HTMLElement | null } = {}) {
  if (!CONFETTI || reduced()) return;
  const host = opts.host ?? document.body;
  const rect = host.getBoundingClientRect();
  const canvas = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  Object.assign(canvas.style, { position: 'fixed', left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, pointerEvents: 'none', zIndex: '90' });
  document.body.appendChild(canvas);
  const c = canvas.getContext('2d')!;
  c.scale(dpr, dpr);
  // honey palette (plus a little mint and white) so the burst matches the app
  const colors = ['#FFB81F', '#F5A300', '#FFD04D', '#E08A00', '#FFF3D1', '#FFFFFF', '#2E9E55'];
  const ox = (opts.x ?? rect.left + rect.width / 2) - rect.left;
  const oy = (opts.y ?? rect.top + rect.height * 0.4) - rect.top;
  const ps: P[] = Array.from({ length: opts.count ?? 140 }, () => {
    const a = Math.random() * Math.PI * 2;
    const sp = 4 + Math.random() * 9;
    return {
      x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
      w: 5 + Math.random() * 6, h: 8 + Math.random() * 8, c: colors[(Math.random() * colors.length) | 0], shape: Math.random() < 0.55 ? 1 : 0, life: 1,
    };
  });
  let frame = 0;
  const step = () => {
    frame++;
    c.clearRect(0, 0, rect.width, rect.height);
    let alive = 0;
    for (const p of ps) {
      p.vx *= 0.985;
      p.vy = p.vy * 0.985 + 0.32;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      if (frame > 60) p.life -= 0.012;
      if (p.life <= 0 || p.y > rect.height + 20) continue;
      alive++;
      c.save();
      c.globalAlpha = Math.max(0, p.life);
      c.translate(p.x, p.y);
      c.rotate(p.r);
      c.fillStyle = p.c;
      if (p.shape) {
        // little honeycomb cells
        const r = p.w * 0.7;
        c.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k - Math.PI / 2;
          if (k) c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          else c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        c.closePath();
        c.fill();
      } else c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 2);
      c.restore();
    }
    if (alive && frame < 400) requestAnimationFrame(step);
    else canvas.remove();
  };
  requestAnimationFrame(step);
}
