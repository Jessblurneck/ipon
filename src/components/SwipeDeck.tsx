import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { t } from '../lib/i18n';
import { Icon } from './Icon';
import { tap } from './ui';
import '../styles/deck.css';

export type DeckCardState = { isTop: boolean; offset: number };

type Props<T> = {
  items: T[];
  getKey: (item: T) => string;
  renderCard: (item: T, state: DeckCardState) => ReactNode;
  /** accessible name of the deck */
  label: string;
  /** what the live region reads for a card, e.g. "GCash, ₱21,650" ("2 of 6" is added) */
  describe?: (item: T) => string;
  /** a tap (not a drag) on the top card, outside any button inside it */
  onOpen?: (item: T) => void;
  cardHeight: number;
  /** how much of each card behind shows below the one in front */
  peek: number;
  /** brightness of the first and second card behind */
  dim?: [number, number];
  /**
   * opt-in: how strongly the first and second card behind are veiled in the card surface colour,
   * so the stack reads as lighter cards behind the top one instead of dark bands
   */
  veil?: [number, number];
  /** controlled top index (optional) */
  index?: number;
  onIndexChange?: (index: number) => void;
  /** makes the "2 / 6" counter a button (for example to list every card) */
  onCounterClick?: () => void;
  counterLabel?: string;
  /**
   * opt-in: the cards behind peek out ABOVE the top card instead of below it (a stacked wallet),
   * each one a little narrower
   */
  stackUp?: boolean;
  /** how much narrower each card behind is (scale lost per step back); default 0.05 */
  shrink?: number;
  /** opt-in: position dots under the deck instead of the "2 / 6" counter (up to 8 cards) */
  dots?: boolean;
  className?: string;
};

type Pose = { x: number; rot: number; pos: number; z: number };
type Mode = 'idle' | 'pending' | 'drag' | 'ignore' | 'anim';

const EASE = 'cubic-bezier(.2,.8,.2,1)';
const STEP_MS = 280;
const FLY_MS = 200;
const BACK_MS = 200;
const LOCK_PX = 8;
const TAP_PX = 6;
const FOLLOW_PX = 105;

const mod = (i: number, n: number) => ((i % n) + n) % n;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Swipe-to-back card deck: one card on top and up to two peeking out below it (or above it, with
 * `stackUp`). Drag the top card
 * left and it flies off and goes to the back while the next card moves forward; drag right and the
 * previous card is pulled back onto the top. The deck loops. A tap on the top card opens it; the
 * buttons inside a card keep working. No library: pointer events, CSS transforms and
 * requestAnimationFrame.
 */
export function SwipeDeck<T>({ items, getKey, renderCard, label, describe, onOpen, cardHeight, peek, dim = [0.92, 0.84], veil, index, onIndexChange, onCounterClick, counterLabel, stackUp = false, shrink = 0.05, dots = false, className }: Props<T>) {
  const n = items.length;
  const [own, setOwn] = useState(0);
  const idx = n ? mod(index ?? own, n) : 0;
  // which extra card is mounted: the next one waiting at the back, or the previous one off-screen
  const [dir, setDir] = useState<'next' | 'prev'>('next');
  const [live, setLive] = useState('');

  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const nodes = useRef(new Map<string, HTMLDivElement>());
  const g = useRef({ id: -1, x0: 0, y0: 0, dx: 0, w: 0, mode: 'idle' as Mode, samples: [] as { x: number; t: number }[] });
  const suppress = useRef(false);
  const raf = useRef(0);
  const pendingPrev = useRef(false);
  const fadeKey = useRef<string | null>(null);
  const firstIdx = useRef(true);
  const refocus = useRef(false);

  const behind = Math.min(n, 3) - 1; // cards visible behind the top one
  const prevOff = n >= 4 ? -1 : n - 1; // where the previous card lives
  const off: number[] = [];
  for (let k = 0; k < Math.min(n, 3); k++) off.push(k);
  if (n >= 4) off.push(dir === 'prev' ? -1 : 3);
  const shown = off.map((o) => ({ o, item: items[mod(idx + o, n)] }));
  const keyAt = (o: number) => getKey(items[mod(idx + o, n)]);

  const setIdx = (i: number) => {
    const next = mod(i, n);
    if (index == null) setOwn(next);
    onIndexChange?.(next);
  };

  // ── poses ──
  const width = () => g.current.w || rootRef.current?.clientWidth || 320;
  const offLeft = (): Pose => ({ x: -(width() + 40), rot: reducedMotion() ? 0 : -10, pos: 0, z: 10 });
  const restPose = (o: number): Pose => (o < 0 ? offLeft() : { x: 0, rot: 0, pos: o, z: 6 - o });

  /** Where each mounted card should be for the current gesture or animation. */
  const poseFor = (o: number, kind: 'rest' | 'drag' | 'commitNext' | 'commitPrev'): Pose => {
    const { dx } = g.current;
    const right = kind === 'commitPrev' || (kind === 'drag' && dx > 0);
    const incoming = n >= 2 && o === prevOff && right;
    if (kind === 'rest') return restPose(o);
    const w = width();
    if (kind === 'commitNext') return o === 0 ? { x: -(w + 40), rot: -10, pos: 0, z: 7 } : { ...restPose(o), pos: Math.max(0, o - 1) };
    if (kind === 'commitPrev') return incoming ? { x: 0, rot: 0, pos: 0, z: 10 } : { ...restPose(o), pos: o + 1 };
    // dragging
    const still = reducedMotion();
    if (dx <= 0) {
      const p = Math.min(Math.abs(dx) / FOLLOW_PX, 1);
      if (o === 0) return { x: dx, rot: still ? 0 : clamp(dx * 0.05, -8, 8), pos: 0, z: 7 };
      if (o < 0) return offLeft();
      return { ...restPose(o), pos: o - p };
    }
    // dragging right: the previous card follows the finger in from the left, the rest step back
    const travel = w + 40;
    const p = Math.min(dx / travel, 1);
    if (incoming) {
      const x = Math.min(0, dx - travel);
      return { x, rot: still ? 0 : (x / travel) * 10, pos: 0, z: 10 };
    }
    return { ...restPose(o), pos: o + p };
  };

  const write = (el: HTMLElement, p: Pose, trans: string) => {
    const d = Math.min(Math.max(p.pos, 0), 2);
    const y = (stackUp ? -d : d) * peek;
    const s = 1 - shrink * d;
    const b = d <= 1 ? 1 + (dim[0] - 1) * d : dim[0] + (dim[1] - dim[0]) * (d - 1);
    const o = p.pos <= 2 ? 1 : Math.max(0, 1 - (p.pos - 2));
    el.style.transition = trans;
    el.style.transform = `translate3d(${p.x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${p.rot.toFixed(2)}deg) scale(${s.toFixed(4)})`;
    el.style.opacity = String(o);
    el.style.filter = b < 0.999 ? `brightness(${b.toFixed(3)})` : 'none';
    el.style.zIndex = String(p.z);
    if (veil) {
      const v = el.querySelector<HTMLElement>(':scope > .deck-veil');
      if (v) {
        v.style.transition = trans;
        v.style.opacity = (d <= 1 ? veil[0] * d : veil[0] + (veil[1] - veil[0]) * (d - 1)).toFixed(3);
      }
    }
  };

  const applyAll = (kind: 'rest' | 'drag' | 'commitNext' | 'commitPrev', trans: (o: number) => string) => {
    for (const { o, item } of shown) {
      const el = nodes.current.get(getKey(item));
      if (el) write(el, poseFor(o, kind), trans(o));
    }
  };

  // ── after every render: put the cards where they belong without animating ──
  useLayoutEffect(() => {
    const mode = g.current.mode;
    if (mode === 'anim') return;
    if (mode === 'drag') {
      applyAll('drag', () => 'none');
      return;
    }
    applyAll('rest', () => 'none');
    // a card that flew out and is visible again at the back fades in there
    const fk = fadeKey.current;
    if (fk) {
      fadeKey.current = null;
      const el = nodes.current.get(fk);
      if (el && el.style.opacity !== '0') {
        el.style.opacity = '0';
        void el.offsetWidth;
        el.style.transition = 'opacity 200ms ease-out';
        el.style.opacity = '1';
      }
    }
    if (pendingPrev.current) {
      pendingPrev.current = false;
      void rootRef.current?.offsetWidth;
      commit('prev');
    }
  });

  // announce the new top card (not on first render)
  useEffect(() => {
    if (firstIdx.current) {
      firstIdx.current = false;
      return;
    }
    if (n < 2) return;
    const item = items[idx];
    const pos = t('deck.position', { i: idx + 1, n });
    setLive(describe ? `${describe(item)}, ${pos}` : pos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  // ── committing a change ──
  const finish = (next: number, flown: string | null) => {
    g.current.mode = 'idle';
    g.current.dx = 0;
    fadeKey.current = flown;
    const root = rootRef.current;
    root?.removeAttribute('data-dragging');
    setDir('next');
    setIdx(next);
    // keep keyboard focus in the deck: if it was on a card that just went behind (inert cards drop
    // focus), move it to the new top card
    const hadFocus = refocus.current;
    refocus.current = false;
    if (hadFocus)
      requestAnimationFrame(() => {
        const a = document.activeElement as HTMLElement | null;
        if (!root || (a && root.contains(a) && !a.closest('[inert]'))) return;
        const target = root.querySelector<HTMLElement>('.deck-card:not([inert]) [tabindex="0"], .deck-card:not([inert]) button');
        (target ?? root).focus();
      });
  };

  function commit(way: 'next' | 'prev') {
    if (n < 2) return;
    const top = keyAt(0);
    g.current.mode = 'anim';
    refocus.current = !!rootRef.current?.contains(document.activeElement);
    nodes.current.get(top)?.removeAttribute('data-dragging');
    if (reducedMotion()) {
      // no fly-out: a quick cross-fade swap
      const stage = stageRef.current;
      if (stage) stage.style.opacity = '0';
      setTimeout(() => {
        finish(idx + (way === 'next' ? 1 : -1), null);
        requestAnimationFrame(() => stage && (stage.style.opacity = '1'));
      }, 60);
      return;
    }
    if (way === 'next') {
      applyAll('commitNext', (o) => (o === 0 ? `transform ${FLY_MS}ms ease-out` : `transform ${STEP_MS}ms ${EASE}, opacity ${STEP_MS}ms ${EASE}, filter ${STEP_MS}ms ${EASE}`));
      setTimeout(() => finish(idx + 1, top), STEP_MS + 10);
    } else {
      applyAll('commitPrev', () => `transform ${STEP_MS}ms ${EASE}, opacity ${STEP_MS}ms ${EASE}, filter ${STEP_MS}ms ${EASE}`);
      setTimeout(() => finish(idx - 1, null), STEP_MS + 10);
    }
  }

  const springBack = () => {
    g.current.mode = 'anim';
    nodes.current.get(keyAt(0))?.removeAttribute('data-dragging');
    applyAll('rest', () => `transform ${BACK_MS}ms ${EASE}, opacity ${BACK_MS}ms ${EASE}, filter ${BACK_MS}ms ${EASE}`);
    setTimeout(() => {
      g.current.mode = 'idle';
      g.current.dx = 0;
      rootRef.current?.removeAttribute('data-dragging');
      setDir('next');
    }, BACK_MS + 10);
  };

  const next = () => {
    if (g.current.mode !== 'idle' || n < 2) return;
    tap();
    commit('next');
  };
  const prev = () => {
    if (g.current.mode !== 'idle' || n < 2) return;
    tap();
    if (n >= 4 && dir !== 'prev') {
      // mount the previous card off-screen first, then bring it in (see the layout effect)
      pendingPrev.current = true;
      setDir('prev');
    } else commit('prev');
  };

  // ── gesture ──
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const s = g.current;
    // every new press starts clean (the last drag may not have ended in a click)
    if (s.id === -1) suppress.current = false;
    if (n < 2) return;
    if (s.mode !== 'idle') return; // a second finger, or an animation still running
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const top = nodes.current.get(keyAt(0));
    const target = e.target as Element;
    if (!top || !top.contains(target)) return;
    // buttons inside the card work on tap and never start a drag
    const ctl = target.closest('button, a, input, select, textarea, [data-deck-nodrag]');
    if (ctl && top.contains(ctl)) return;
    s.id = e.pointerId;
    s.x0 = e.clientX;
    s.y0 = e.clientY;
    s.dx = 0;
    s.w = rootRef.current?.clientWidth ?? 320;
    s.samples = [{ x: e.clientX, t: e.timeStamp }];
    s.mode = 'pending';
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const s = g.current;
    if (e.pointerId !== s.id || (s.mode !== 'pending' && s.mode !== 'drag')) return;
    const dx = e.clientX - s.x0;
    const dy = e.clientY - s.y0;
    if (Math.hypot(dx, dy) > TAP_PX) suppress.current = true;
    if (s.mode === 'pending') {
      if (Math.hypot(dx, dy) < LOCK_PX) return;
      if (Math.abs(dy) >= Math.abs(dx)) {
        s.mode = 'ignore'; // vertical: the page scrolls, the deck stays out of it
        return;
      }
      s.mode = 'drag';
      try {
        rootRef.current?.setPointerCapture(e.pointerId);
      } catch {
        /* the pointer may already be gone */
      }
      rootRef.current?.setAttribute('data-dragging', '');
      nodes.current.get(keyAt(0))?.setAttribute('data-dragging', '');
    }
    s.dx = dx;
    s.samples.push({ x: e.clientX, t: e.timeStamp });
    if (s.samples.length > 12) s.samples.shift();
    const want = dx > 0 ? 'prev' : 'next';
    if (n >= 4 && want !== dir) setDir(want); // remounts the extra card; the layout effect re-poses
    if (!raf.current)
      raf.current = requestAnimationFrame(() => {
        raf.current = 0;
        if (g.current.mode === 'drag') applyAll('drag', () => 'none');
      });
  };

  const release = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const s = g.current;
    if (e.pointerId !== s.id) return;
    s.id = -1;
    try {
      if (rootRef.current?.hasPointerCapture(e.pointerId)) rootRef.current.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (s.mode !== 'drag') {
      if (s.mode !== 'anim') s.mode = 'idle';
      return;
    }
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    if (cancelled) return springBack();
    // release velocity over the last 100ms (at least the last two samples)
    const last = s.samples[s.samples.length - 1];
    let from = s.samples.findIndex((p) => p.t >= last.t - 100);
    from = Math.max(0, Math.min(from, s.samples.length - 2));
    const first = s.samples[from];
    const v = last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0;
    const dx = s.dx;
    const far = Math.abs(dx) > s.w * 0.3;
    const flick = Math.abs(v) > 0.5 && Math.sign(v) === Math.sign(dx);
    if (dx !== 0 && (far || flick)) {
      tap();
      // a right drag on a deck of 4+ already has the previous card mounted (dir is 'prev')
      commit(dx < 0 ? 'next' : 'prev');
    } else springBack();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (n < 2) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      next();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      prev();
    }
  };

  // a drag never ends in a tap on the card or on anything inside it
  const onClickCapture = (e: MouseEvent) => {
    if (suppress.current) {
      suppress.current = false;
      e.stopPropagation();
      e.preventDefault();
    }
  };

  const onTopClick = (e: MouseEvent, item: T) => {
    if (!onOpen) return;
    if ((e.target as Element).closest('button, a, input, select, textarea')) return;
    onOpen(item);
  };

  if (!n) return null;

  const stageH = n < 2 ? cardHeight : cardHeight + behind * peek + 8;
  // stacked upwards, the top card sits below the cards that peek out over it
  const topOff = stackUp && n > 1 ? behind * peek : 0;
  const style = { '--deck-h': `${cardHeight}px`, '--deck-top': `${topOff}px` } as CSSProperties;
  const showDots = dots && n <= 8;
  const count = `${idx + 1} / ${n}`;

  return (
    <div
      ref={rootRef}
      role="group"
      aria-roledescription="carousel"
      aria-label={label}
      tabIndex={-1}
      className={`swipe-deck ${stackUp ? 'deck-up' : ''} ${className ?? ''}`}
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => release(e, false)}
      onPointerCancel={(e) => release(e, true)}
      onClickCapture={onClickCapture}
      onKeyDown={onKeyDown}
      onDragStart={(e) => e.preventDefault()}
    >
      <div ref={stageRef} className="deck-stage" style={{ height: stageH }}>
        {shown.map(({ o, item }) => {
          const key = getKey(item);
          const isTop = o === 0;
          return (
            <div
              key={key}
              ref={(el) => {
                if (el) nodes.current.set(key, el);
                else nodes.current.delete(key);
              }}
              className="deck-card"
              data-top={isTop || (dir === 'prev' && o === prevOff && n >= 4) ? '' : undefined}
              aria-hidden={isTop ? undefined : true}
              inert={!isTop}
              onClick={isTop ? (e) => onTopClick(e, item) : undefined}
            >
              {renderCard(item, { isTop, offset: o })}
              {veil && <span className="deck-veil" aria-hidden="true" />}
            </div>
          );
        })}
      </div>

      {n > 1 && (
        <>
          <button type="button" className="deck-skip deck-skip-prev" onClick={prev} aria-label={t('deck.prev')}>
            <Icon name="left" size={18} />
          </button>
          <button type="button" className="deck-skip deck-skip-next" onClick={next} aria-label={t('deck.next')}>
            <Icon name="right" size={18} />
          </button>
          <div className={showDots ? 'deck-foot deck-foot-dots' : 'deck-foot'}>
            {showDots ? (
              <span className="deck-dots" aria-hidden="true">
                {items.map((item, i) => (
                  <span key={getKey(item)} className="deck-dot" data-on={i === idx ? '' : undefined} />
                ))}
              </span>
            ) : onCounterClick ? (
              <button type="button" className="deck-count" onClick={() => (tap(), onCounterClick())} aria-label={`${counterLabel ?? label}, ${t('deck.position', { i: idx + 1, n })}`} aria-haspopup="dialog">
                {count}
                <Icon name="down" size={12} stroke={2.4} />
              </button>
            ) : (
              <span className="deck-count" aria-hidden="true">
                {count}
              </span>
            )}
          </div>
          <p className="deck-sr" aria-live="polite">
            {live}
          </p>
        </>
      )}
    </div>
  );
}
