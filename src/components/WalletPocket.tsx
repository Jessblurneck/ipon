import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Goal } from '../lib/types';
import { money } from '../lib/format';
import { t } from '../lib/i18n';
import { setBalancesHidden, useBalancesHidden } from '../lib/privacy';
import { Icon } from './Icon';
import { EmojiIcon, EmojiText } from './EmojiIcon';
import { PlaceBadge, placeById, placeName } from './Place';
import { tap } from './ui';
import '../styles/pocket.css';

/** One account card in the pocket. `label` replaces the balance (a sealed alkansya shows "Sealed", never an amount). */
export type PocketAccount = { g: Goal; saved: number; label?: string };

/** What the wallet's front shows: the total, this month's change, and where a tap on it goes. */
export type PocketSummary = {
  /** "Total savings" */
  label: string;
  /** a short note after the label: the sealed alkansyas the total leaves out ("+1 sealed") */
  note?: string;
  /** the same note in full words, for the screen reader */
  noteFull?: string;
  /** the figure as shown (it may count up and dim its cents) */
  figure: ReactNode;
  /** the figure as plain text, for its length and the screen reader */
  text: string;
  /** this month's change, signed */
  month: number;
  monthText: string;
  monthMasked: string;
  onOpen: () => void;
};

/* geometry (px) */
const STRIP = 50; // how much of each card shows above the next one when the cards are out
const CARD_H = 150;
const FRONT_H = 158;
const BACK_TOP = 22; // the back starts a little below the top card
const OVER = 72; // room above the pocket the cards may overshoot into
/* timing (ms) */
const DIP = 340; // cards sink into the pocket
const STAGGER = 50; // each card behind rises a little later
const RISE = 940; // spring up, overshoot, settle
const SAMPLE = 16;

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const hex = (h?: string) => (h && /^#[0-9a-f]{6}$/i.test(h) ? h : '#8e8e93');
const rgb = (h: string) => {
  const n = parseInt(hex(h).slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** Mix two colours; `w` is the weight of `a`. */
const mix = (a: string, b: string, w: number) => {
  const A = rgb(a);
  const B = rgb(b);
  return '#' + A.map((v, i) => Math.round(v * w + B[i] * (1 - w)).toString(16).padStart(2, '0')).join('');
};
const lum = (h: string) => {
  const [r, g, b] = rgb(h);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};

/** The total's size on the wallet front: long totals step down so they always fit beside the eye. */
const figSize = (text: string) => {
  const units = text.replace(/\.\d\d$/, '').length + (/\.\d\d$/.test(text) ? 1.8 : 0);
  return units <= 9 ? 36 : units <= 11 ? 31 : 27;
};

/** A card's face: the provider's own colour (or the pocket's), lit from the top left. */
function face(g: Goal) {
  const base = hex(placeById(g.where)?.color ?? g.color);
  return {
    background: `linear-gradient(135deg, ${mix(base, '#ffffff', 0.8)} 0%, ${base} 48%, ${mix(base, '#000000', 0.8)} 100%)`,
    color: lum(base) > 0.62 ? '#1c1b18' : '#ffffff',
    glow: base, // dark mode: the card's own colour spills faintly onto the pocket
  };
}

/**
 * Underdamped spring from 1 (sunk) to 0 (at rest), sampled every SAMPLE ms. Damping 0.42 gives a
 * ~23% overshoot past rest, one small dip back and a soft settle inside RISE.
 */
const ZETA = 0.42;
const OMEGA = 11.6; // rad/s
function spring(tMs: number) {
  const tt = tMs / 1000;
  const wd = OMEGA * Math.sqrt(1 - ZETA * ZETA);
  return Math.exp(-ZETA * OMEGA * tt) * (Math.cos(wd * tt) + ((ZETA * OMEGA) / wd) * Math.sin(wd * tt));
}

/** The card's transform at offset `y`, squashed by `sink` (0 at rest, 1 fully down in the pocket). */
const pose = (y: number, sink: number) => {
  const s = Math.max(0, Math.min(1, sink));
  return `translate3d(0, ${y.toFixed(2)}px, 0) scale(${(1 - 0.05 * s).toFixed(4)}, ${(1 - 0.12 * s).toFixed(4)})`;
};

/** The front panel: rounded, with a soft thumb notch in the middle of its top lip. */
function frontPath(w: number, h: number, inset = 0) {
  const x0 = inset;
  const y0 = inset;
  const x1 = w - inset;
  const y1 = h - inset;
  const rt = Math.max(4, 20 - inset); // top corners
  const rb = Math.max(4, 30 - inset); // bottom corners
  const cx = w / 2;
  const nw = 104 - inset; // notch width
  const d = 14; // notch depth
  return [
    `M${x0},${y0 + rt}`,
    `A${rt},${rt} 0 0 1 ${x0 + rt},${y0}`,
    `L${cx - nw / 2},${y0}`,
    `C${cx - nw / 4},${y0} ${cx - nw / 4},${y0 + d} ${cx},${y0 + d}`,
    `C${cx + nw / 4},${y0 + d} ${cx + nw / 4},${y0} ${cx + nw / 2},${y0}`,
    `L${x1 - rt},${y0}`,
    `A${rt},${rt} 0 0 1 ${x1},${y0 + rt}`,
    `L${x1},${y1 - rb}`,
    `A${rb},${rb} 0 0 1 ${x1 - rb},${y1}`,
    `L${x0 + rb},${y1}`,
    `A${rb},${rb} 0 0 1 ${x0},${y1 - rb}`,
    'Z',
  ].join(' ');
}

let introPlayed = false;

/**
 * The wallet pocket on Home: a matte charcoal wallet holding up to three account cards in their brand
 * colours, with the total savings and this month's change on its front. With balances shown the
 * cards stand out of the slot, each with the provider and its balance; with balances hidden they
 * are tucked down inside, only their coloured edges showing. The eye button on the front switches
 * between the two (shared with the Wallet tab and remembered): the cards sink, the figures swap
 * while they are out of sight (the pocket grows or shrinks to fit at that moment), then the cards
 * spring up past their resting line and settle one after another. With reduced motion the cards
 * stay out and only the figures cross-fade. Tapping a card opens that account; tapping the total
 * opens Statistics.
 *
 * The wallet is drawn, not photographed: an SVG outline with a thumb notch, a faint grain from an
 * SVG turbulence + lighting filter, a clean dark edge with a lit lip and fine grey stitching.
 */
export function WalletPocket({ accounts, onOpenAccount, summary }: { accounts: PocketAccount[]; onOpenAccount: (g: Goal) => void; summary?: PocketSummary }) {
  const hidden = useBalancesHidden();
  // what the figures show; flips only while the cards are down in the pocket
  const [shown, setShown] = useState(hidden);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);
  const anims = useRef<Animation[]>([]);
  const swap = useRef<number | undefined>(undefined);
  const frontRef = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const gid = 'pk' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const [rm, setRm] = useState(reducedMotion);

  const n = accounts.length;
  const frontTop = n ? n * STRIP + 12 : 64;
  const height = frontTop + FRONT_H;
  // with the cards tucked in, the pocket is this much shorter (the back ends just above them)
  const backShift = n ? Math.max(0, frontTop - 58 - (n - 1) * 14 - 18 - BACK_TOP) : 0;

  /* offsets from each card's "out" position: tucked (balances hidden) and sunk (mid-animation) */
  // tucked: the front card keeps its name row above the lip, the ones behind show a 14px edge
  const tucked = (i: number) => frontTop - 58 - (n - 1 - i) * 14 - i * STRIP;
  const sunk = (i: number) => frontTop + 6 - (n - 1 - i) * 3 - i * STRIP;
  const rest = (i: number, isHidden: boolean) => (isHidden && !rm ? tucked(i) : 0);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const fn = () => setRm(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);

  // the front's width drives its drawn outline
  useLayoutEffect(() => {
    const el = frontRef.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** Run the dip / swap / spring timeline toward `target` (balances hidden or not). */
  const play = (target: boolean, dip: boolean, after?: () => void) => {
    window.clearTimeout(swap.current);
    const els = cards.current.slice(0, n);
    // start from wherever the cards are right now (a tap mid-animation never jumps)
    const from = els.map((el) => (el ? getComputedStyle(el).transform : 'none'));
    anims.current.forEach((a) => a.cancel());
    const lead = dip ? DIP : 0;
    const total = lead + STAGGER * Math.max(0, n - 1) + RISE;
    anims.current = els.flatMap((el, i) => {
      if (!el) return [];
      const down = sunk(i);
      const to = rest(i, target);
      const span = down - to || 1;
      const delay = lead + STAGGER * (n - 1 - i); // the front card leads
      const frames: Keyframe[] = [];
      if (dip) {
        frames.push({ offset: 0, transform: from[i] === 'none' ? pose(0, 0) : from[i], easing: 'cubic-bezier(0.45, 0, 0.85, 0.4)' });
        frames.push({ offset: DIP / total, transform: pose(down, 1) });
      } else frames.push({ offset: 0, transform: pose(down, 1) });
      if (delay > lead) frames.push({ offset: delay / total, transform: pose(down, 1) });
      for (let tt = SAMPLE; tt < RISE; tt += SAMPLE) {
        const p = spring(tt);
        frames.push({ offset: Math.min(1, (delay + tt) / total), transform: pose(to + p * span, p) });
      }
      frames.push({ offset: 1, transform: pose(to, 0) });
      return [el.animate(frames, { duration: total, easing: 'linear' })];
    });
    if (after) swap.current = window.setTimeout(after, lead);
  };

  // first appearance in this session: the cards rise out of the pocket
  useEffect(() => {
    if (introPlayed || !n || reducedMotion()) return;
    introPlayed = true;
    play(hidden, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);

  // another screen (the Wallet tab) changed the setting while this one was away
  useEffect(() => {
    if (hidden !== shown && !anims.current.some((a) => a.playState === 'running')) setShown(hidden);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hidden]);

  useEffect(
    () => () => {
      window.clearTimeout(swap.current);
      anims.current.forEach((a) => a.cancel());
    },
    [],
  );

  const toggle = () => {
    const next = !hidden;
    setBalancesHidden(next);
    if (reducedMotion() || !n) setShown(next);
    else play(next, true, () => setShown(next));
    // feedback after the animation is handed to the compositor, so a slow first haptic or sound
    // call can never hold up the dip
    tap('medium');
  };

  return (
    <section className="pocket" style={{ height: shown && !rm ? height - backShift : height, '--front-top': `${frontTop}px`, '--front-h': `${FRONT_H}px`, '--back-top': `${n ? BACK_TOP : 20}px`, '--over': `${OVER}px` } as CSSProperties} data-hidden={shown || undefined}>
      {/* dark mode only: the warm light the wallet sits on (a pre-blurred layer; only its opacity changes) */}
      <span className="pocket-glow" aria-hidden="true" />

      {/* the charcoal back, seen behind and beside the cards */}
      <span className="pocket-back-clip" aria-hidden="true">
        <span className="pocket-back">
          <span className="pocket-back-stitch" />
        </span>
      </span>

      {/* the cards, clipped to the pocket's bottom so a sunk card never shows below it */}
      <div className="pocket-cards">
        {accounts.map(({ g, saved, label }, i) => {
          const place = placeById(g.where);
          const name = place ? placeName(place) : g.name;
          const f = face(g);
          return (
            <button
              key={g.id}
              ref={(el) => {
                cards.current[i] = el;
              }}
              type="button"
              onClick={() => {
                tap();
                onOpenAccount(g);
              }}
              className="pocket-card"
              style={{ bottom: height - i * STRIP - CARD_H, height: CARD_H, zIndex: i + 1, background: f.background, color: f.color, transform: pose(rest(i, hidden), 0), '--card-glow': f.glow } as CSSProperties}
              aria-label={[name, name === g.name ? '' : g.name, label ?? (shown ? '' : money(saved))].filter(Boolean).join(', ')}
            >
              <span className="pocket-card-ring" aria-hidden="true" />
              <span className="pocket-card-row">
                {place ? (
                  <PlaceBadge place={place} size={28} className="pocket-badge" />
                ) : (
                  <span className="pocket-badge pocket-emoji" aria-hidden="true">
                    <EmojiIcon emoji={g.emoji} size={16} />
                  </span>
                )}
                <span className="pocket-card-name">
                  <EmojiText text={name} />
                </span>
                <span className="pocket-swap pocket-card-amt num" aria-hidden="true">
                  <span className="pocket-real">{label ?? money(saved)}</span>
                  <span className="pocket-mask">••••••</span>
                </span>
              </span>
            </button>
          );
        })}
        {/* the shade just inside the slot, where the cards go down into the pocket */}
        <span className="pocket-slot-shade" aria-hidden="true" />
      </div>

      {/* the charcoal front: notched lip, faint grain, fine stitching; the total and the eye sit on it */}
      <div ref={frontRef} className="pocket-front">
        {w > 0 && (
          <svg className="pocket-shape" width={w} height={FRONT_H} viewBox={`0 0 ${w} ${FRONT_H}`} aria-hidden="true">
            <defs>
              {/* matte charcoal, a touch darker toward the bottom right */}
              <linearGradient id={`${gid}f`} x1="0" y1="0" x2="0.4" y2="1">
                <stop offset="0" stopColor="#2e2e33" />
                <stop offset="0.5" stopColor="#1f1f23" />
                <stop offset="1" stopColor="#141416" />
              </linearGradient>
              {/* a soft light from the top left */}
              <radialGradient id={`${gid}g`} cx="0.18" cy="0" r="0.95">
                <stop offset="0" stopColor="#ffffff" stopOpacity="0.1" />
                <stop offset="0.6" stopColor="#ffffff" stopOpacity="0.02" />
                <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
              </radialGradient>
              {/* the clean edge of the lip catches the light */}
              <linearGradient id={`${gid}l`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#ffffff" stopOpacity="0.34" />
                <stop offset="0.16" stopColor="#ffffff" stopOpacity="0" />
              </linearGradient>
              {/* pebbled grain: fractal noise lit from the top left, kept inside the shape */}
              <filter id={`${gid}p`} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
                <feTurbulence type="fractalNoise" baseFrequency="0.78" numOctaves="3" seed="11" result="n" />
                <feDiffuseLighting in="n" lightingColor="#ffffff" surfaceScale="1.4" result="lit">
                  <feDistantLight azimuth="225" elevation="58" />
                </feDiffuseLighting>
                {/* centre the lit noise on mid grey, so the soft-light blend only adds relief */}
                <feColorMatrix in="lit" type="matrix" values="1 0 0 0 -0.32  0 1 0 0 -0.32  0 0 1 0 -0.32  0 0 0 1 0" result="c" />
                <feComposite in="c" in2="SourceGraphic" operator="in" />
              </filter>
              {/* broad, slow mottling, like a hide's natural variation */}
              <filter id={`${gid}m`} x="0" y="0" width="100%" height="100%">
                <feTurbulence type="fractalNoise" baseFrequency="0.012 0.03" numOctaves="2" seed="4" result="n" />
                <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1.6 -0.75" result="m" />
                <feComposite in="m" in2="SourceGraphic" operator="in" />
              </filter>
            </defs>
            <path d={frontPath(w, FRONT_H)} fill={`url(#${gid}f)`} />
            <path d={frontPath(w, FRONT_H)} fill="#000" filter={`url(#${gid}m)`} opacity="0.25" />
            <path d={frontPath(w, FRONT_H)} fill="#fff" filter={`url(#${gid}p)`} className="pocket-grain" />
            <path d={frontPath(w, FRONT_H)} fill={`url(#${gid}g)`} />
            {/* a dark clean edge, then the lit lip */}
            <path d={frontPath(w, FRONT_H, 0.75)} fill="none" stroke="#000000" strokeOpacity="0.55" strokeWidth="1.5" />
            <path d={frontPath(w, FRONT_H, 1.5)} fill="none" stroke={`url(#${gid}l)`} strokeWidth="1.25" />
            {/* fine stitching: a dark hole under each thin grey stitch */}
            <path d={frontPath(w, FRONT_H, 9)} fill="none" stroke="#000000" strokeOpacity="0.45" strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round" transform="translate(0 0.8)" />
            <path d={frontPath(w, FRONT_H, 9)} fill="none" className="pocket-stitch" strokeWidth="1.5" strokeDasharray="5 4" strokeLinecap="round" />
          </svg>
        )}

        <span className="pocket-brand" aria-hidden="true">
          IPON
        </span>
        <div className="pocket-face">
          {summary && (
            <button
              type="button"
              data-open-stats
              onClick={() => {
                tap();
                summary.onOpen();
              }}
              className="pocket-total"
              aria-label={`${summary.label}: ${hidden ? '••••••' : summary.text}${summary.note ? `, ${summary.noteFull ?? summary.note}` : ''}`}
            >
              <span className="pocket-total-label">
                {summary.label}
                {summary.note && <span className="pocket-total-note"> · {summary.note}</span>}
              </span>
              <span className="pocket-swap pocket-total-fig num" aria-hidden="true" style={{ fontSize: figSize(summary.text) }}>
                <span className="pocket-real">{summary.figure}</span>
                <span className="pocket-mask">
                  ₱<span className="pocket-mask-dots">••••••</span>
                </span>
              </span>
              <span className="pocket-month" data-down={summary.month < 0 || undefined} aria-hidden="true">
                <Icon name={summary.month < 0 ? 'arrowDown' : 'arrowUp'} size={12} stroke={2.6} duo={false} />
                <span className="pocket-swap">
                  <span className="pocket-real">{summary.monthText}</span>
                  <span className="pocket-mask">{summary.monthMasked}</span>
                </span>
              </span>
            </button>
          )}
          <button type="button" onClick={toggle} className="pocket-tag" aria-pressed={hidden} aria-label={t('wallet.hide')} title={t(hidden ? 'wallet.show' : 'wallet.hide')}>
            <span className="pocket-tag-icon" aria-hidden="true">
              <span className="pocket-eye-icon" data-on={!hidden || undefined}>
                <Icon name="eye" size={18} stroke={2} />
              </span>
              <span className="pocket-eye-icon" data-on={hidden || undefined}>
                <Icon name="eyeOff" size={18} stroke={2} />
              </span>
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
