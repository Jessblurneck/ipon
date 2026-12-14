/**
 * Sound + confetti effects. No assets, no dependencies. Works offline.
 *
 * The sound set is made live with Web Audio: warm, short and quiet. Every voice runs through one
 * master chain (gain, a gentle lowpass to take the edge off, and a soft compressor so stacked
 * notes never clip). The audio context is created on the first touch or key press (silently, so a
 * chime played later from a timer is not lost on iOS), and is resumed again on the next touch
 * whenever iOS suspends it.
 */

export type SoundId = 'tap' | 'saved' | 'milestone' | 'badge' | 'withdraw' | 'sent' | 'reply' | 'error';

/** fixed output level: the designed 70% volume times the 0.9 headroom of the master chain */
const MASTER_GAIN = 0.63;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let unlockBound = false;

/** iOS suspends (or "interrupts") the context in the background: resume it on the next gesture */
function bindUnlock() {
  if (unlockBound || typeof document === 'undefined') return;
  unlockBound = true;
  const wake = () => {
    if (ctx && ctx.state !== 'running') resume(ctx);
  };
  for (const ev of ['touchend', 'pointerup', 'keydown']) document.addEventListener(ev, wake, { capture: true, passive: true });
}

/** resume without ever throwing, also on old WebKit where resume() may not return a promise */
function resume(ac: AudioContext) {
  try {
    void Promise.resolve(ac.resume()).catch(() => {});
  } catch {
    /* ignore */
  }
}

function audio(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      const ac = new AC();
      const gain = ac.createGain();
      gain.gain.value = MASTER_GAIN;
      const warm = ac.createBiquadFilter();
      warm.type = 'lowpass';
      warm.frequency.value = 7000;
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 3;
      gain.connect(warm).connect(comp).connect(ac.destination);
      ctx = ac;
      master = gain;
      bindUnlock();
    }
    if (ctx.state !== 'running') resume(ctx);
    return ctx;
  } catch {
    return null;
  }
}

/**
 * iOS only lets audio start inside a user gesture, and the save chime plays from a timer after the
 * tap. So the very first gesture creates and resumes the context. This plays nothing: the Sounds
 * setting is still checked by playSound for every sound.
 */
function primeOnFirstGesture() {
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const events = ['pointerup', 'touchend', 'keydown'];
    const prime = () => {
      for (const ev of events) document.removeEventListener(ev, prime, true);
      audio();
    };
    for (const ev of events) document.addEventListener(ev, prime, { capture: true, passive: true });
  } catch {
    /* no DOM events here: sounds simply start on first play */
  }
}
primeOnFirstGesture();

/** one enveloped oscillator; `glide` starts the pitch a little sharp and settles it */
function note(ac: AudioContext, out: AudioNode, f: number, t: number, gain: number, decay: number, type: OscillatorType = 'sine', glide = 0) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  if (glide) {
    o.frequency.setValueAtTime(f * glide, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
  } else o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + decay + 0.03);
}

/** marimba: round fundamental plus a short bright mallet partial (about 4x) */
function marimba(ac: AudioContext, out: AudioNode, f: number, t: number, g: number) {
  note(ac, out, f, t, g, 0.5);
  note(ac, out, f * 3.9, t, g * 0.16, 0.08);
  note(ac, out, f * 9.2, t, g * 0.04, 0.025);
}

/** kalimba: soft tine with a tiny pitch settle and a quick inharmonic ping */
function kalimba(ac: AudioContext, out: AudioNode, f: number, t: number, g: number) {
  note(ac, out, f, t, g, 0.55, 'sine', 1.012);
  note(ac, out, f * 5.4, t, g * 0.1, 0.06);
}

/** small bell: inharmonic partials that die at different speeds */
function bell(ac: AudioContext, out: AudioNode, f: number, t: number, g: number) {
  note(ac, out, f, t, g, 0.85);
  note(ac, out, f * 2.76, t, g * 0.28, 0.35);
  note(ac, out, f * 5.4, t, g * 0.08, 0.14);
}

/** a wooden tick: a band-passed noise click under a short high tone */
function tick(ac: AudioContext, out: AudioNode, t: number, g: number) {
  const len = Math.floor(ac.sampleRate * 0.03);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 2400;
  bp.Q.value = 1.4;
  const gn = ac.createGain();
  gn.gain.value = g;
  src.connect(bp).connect(gn).connect(out);
  src.start(t);
  note(ac, out, 1568, t, g * 0.35, 0.05, 'triangle');
}

/** a rising "bloop", like a drop landing in honey */
function bloop(ac: AudioContext, out: AudioNode, t: number, g: number, from: number, to: number, dur: number) {
  const o = ac.createOscillator();
  const gn = ac.createGain();
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.6);
  gn.gain.setValueAtTime(0.0001, t);
  gn.gain.exponentialRampToValueAtTime(g, t + 0.008);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gn).connect(out);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** the app's events, each scheduled from start time `t` */
const SOUNDS: Record<SoundId, (ac: AudioContext, out: AudioNode, t: number) => void> = {
  // a soft wooden tick for the main buttons
  tap: (ac, out, t) => tick(ac, out, t, 0.16),
  // a honey drop lands, then two warm chimes
  saved: (ac, out, t) => {
    bloop(ac, out, t, 0.16, 380, 820, 0.12);
    kalimba(ac, out, 1318.5, t + 0.09, 0.15);
    kalimba(ac, out, 1975.5, t + 0.2, 0.12);
  },
  // a gentle marimba rise: C, E, G, C
  milestone: (ac, out, t) => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => marimba(ac, out, f, t + i * 0.11, i === 3 ? 0.22 : 0.18)),
  // two soft bells with a light shimmer
  badge: (ac, out, t) => {
    bell(ac, out, 880, t, 0.13);
    bell(ac, out, 1318.5, t + 0.16, 0.11);
    [2637, 3136, 3520].forEach((f, i) => note(ac, out, f, t + 0.3 + i * 0.06, 0.025, 0.22));
  },
  // two calm falling notes, never an alarm
  withdraw: (ac, out, t) => {
    marimba(ac, out, 783.99, t, 0.16);
    marimba(ac, out, 587.33, t + 0.14, 0.14);
  },
  // a small airy pop as a message leaves
  sent: (ac, out, t) => bloop(ac, out, t, 0.12, 520, 880, 0.1),
  // a quiet two-note kalimba
  reply: (ac, out, t) => {
    kalimba(ac, out, 880, t, 0.11);
    kalimba(ac, out, 1318.5, t + 0.1, 0.09);
  },
  // a low, soft double knock for errors
  error: (ac, out, t) => {
    marimba(ac, out, 196, t, 0.26);
    marimba(ac, out, 185, t + 0.13, 0.2);
  },
};

/**
 * Play one sound of the set. Silent when `enabled` is false (the Sounds setting), and never throws:
 * without Web Audio it simply does nothing. `delay` is in seconds.
 */
export function playSound(id: SoundId, enabled = true, delay = 0) {
  if (!enabled) return;
  const ac = audio();
  if (!ac || !master) return;
  try {
    SOUNDS[id](ac, master, ac.currentTime + 0.01 + Math.max(0, delay));
  } catch {
    /* a node the browser does not support: stay silent */
  }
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
