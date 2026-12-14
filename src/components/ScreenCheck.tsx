import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { isStandalone, readSafeArea, screenHeight, screenFit, setLayoutMode, LAYOUT_MODES, type LayoutMode } from '../lib/viewport';

/*
 * Hidden "screen check": a plain read-out of the viewport, safe-area and layout numbers, for checking
 * the home-screen app on a real phone (take a screenshot and send it). Opened by tapping the greeting
 * line on Home five times quickly (useScreenCheckTrigger). Renders nothing while closed.
 */

// the hashed name of the script this component was bundled into identifies the build
const BUILD = (() => {
  try {
    return new URL(import.meta.url).pathname.split('/').pop() || 'unknown';
  } catch {
    return 'unknown';
  }
})();

const r = (n: number) => Math.round(n * 10) / 10;
const rect = (el: Element | null) => {
  if (!el) return null;
  const b = el.getBoundingClientRect();
  return { top: r(b.top), bottom: r(b.bottom), left: r(b.left), width: r(b.width), height: r(b.height) };
};

function measure(): [string, string][] {
  const nav = navigator as Navigator & { standalone?: boolean };
  const vv = window.visualViewport;
  const de = document.documentElement;
  const se = document.scrollingElement ?? de;
  const sa = readSafeArea();
  const frameEl = document.querySelector('.app-frame');
  const frame = rect(frameEl);
  const fcs = frameEl ? getComputedStyle(frameEl) : null;
  // window.orientation is deprecated but is still what older iOS Safari reports
  const orient = (window as Window & { orientation?: number }).orientation;
  const bar = rect(document.querySelector('nav.tb'));
  const sh = screenHeight();
  const appH = de.style.getPropertyValue('--app-h') || 'not set';
  const mm = (q: string) => String(!!window.matchMedia?.(q).matches);
  const fit = screenFit();
  const html = rect(de);
  const hcs = getComputedStyle(de);
  const bcs = getComputedStyle(document.body);
  return [
    ['Build', BUILD],
    ['layout mode (chosen / in use)', fit ? `${MODE_LABEL[fit.mode]} / ${fit.applied ? MODE_LABEL[fit.applied] : 'plain'}` : 'not started'],
    ['short-viewport signature', fit ? `${fit.signature ? 'detected' : 'not detected'} (inner h ${fit.innerH} + top ${fit.top}, screen h ${fit.screenH})` : 'n/a'],
    ['standalone (nav, media, app)', `${nav.standalone}, ${mm('(display-mode: standalone)')}, ${isStandalone()}`],
    ['screen w x h, pixel ratio', `${screen.width} x ${screen.height}, ${window.devicePixelRatio}`],
    ['window.inner w x h', `${window.innerWidth} x ${window.innerHeight}`],
    ['visualViewport w x h, offsetTop', vv ? `${r(vv.width)} x ${r(vv.height)}, ${r(vv.offsetTop)}` : 'n/a'],
    ['visualViewport.scale', vv ? String(Math.round(vv.scale * 1000) / 1000) : 'n/a'],
    ['documentElement.client w x h', `${de.clientWidth} x ${de.clientHeight}`],
    ['matches (min-width: 560px)', mm('(min-width: 560px)')],
    ['orientation (window / screen)', `${orient ?? 'n/a'} / ${screen.orientation?.type ?? 'n/a'}`],
    ['safe area top / bottom', `${sa.top} / ${sa.bottom}`],
    ['safe area left / right', `${sa.left} / ${sa.right}`],
    ['--app-h', appH],
    ['html / body computed height', `${hcs.height} / ${bcs.height}`],
    ['html / body overflow-y', `${hcs.overflowY} / ${bcs.overflowY}`],
    ['html rect top / bottom (w x h)', html ? `${html.top} / ${html.bottom} (${html.width} x ${html.height})` : 'n/a'],
    ['window.scrollY', String(r(window.scrollY))],
    ['.app-frame top / bottom', frame ? `${frame.top} / ${frame.bottom} (${frame.width} x ${frame.height})` : 'not found'],
    ['.app-frame position / height / radius', fcs ? `${fcs.position} / ${fcs.height} / ${fcs.borderRadius}` : 'not found'],
    ['tab bar top / bottom', bar ? `${bar.top} / ${bar.bottom}` : 'not found'],
    ['tab bar gap to frame bottom', bar && frame ? String(r(frame.bottom - bar.bottom)) : 'n/a'],
    ['tab bar gap to screen height', bar ? `${r(sh - bar.bottom)} (screen h ${sh})` : 'n/a'],
    ['page scrollHeight / client / top', `${se.scrollHeight} / ${se.clientHeight} / ${r(se.scrollTop)}`],
    ['user agent', navigator.userAgent],
  ];
}

const MODE_LABEL: Record<LayoutMode, string> = { a: 'A (new)', b: 'B', off: 'Off' };

/** Returns a click handler that opens the screen check after five taps within two seconds. */
export function useScreenCheckTrigger(open: () => void) {
  const taps = useRef<number[]>([]);
  return () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < 2000), now];
    if (taps.current.length >= 5) {
      taps.current = [];
      open();
    }
  };
}

export function ScreenCheck({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [rows, setRows] = useState<[string, string][]>([]);
  const [mode, setMode] = useState<LayoutMode | null>(null);
  const [signature, setSignature] = useState(false);
  const refresh = () => {
    const fit = screenFit();
    setMode(fit?.mode ?? null);
    setSignature(!!fit?.signature);
    setRows(measure());
  };
  const choose = (m: LayoutMode) => {
    setLayoutMode(m);
    refresh();
    // and again once the new layout has been laid out and painted
    requestAnimationFrame(() => requestAnimationFrame(refresh));
  };
  useEffect(() => {
    if (!open) return;
    const update = refresh;
    update();
    const id = setInterval(update, 1000);
    window.addEventListener('resize', update);
    return () => {
      clearInterval(id);
      window.removeEventListener('resize', update);
    };
  }, [open]);
  if (!open) return null;

  // The panel is portalled to <body> and pinned with inline styles, so it covers the viewport and
  // scrolls on its own whatever the app's layout CSS does. The header (with Close) stays on top.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Screen check"
      className="no-scrollbar bg-background text-foreground"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 2147483000,
        overflowX: 'hidden',
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
        overscrollBehavior: 'contain',
        padding: '0 16px max(16px, env(safe-area-inset-bottom))',
      }}
    >
      <div
        className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-background pb-3"
        style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}
      >
        <h2 className="text-[20px] leading-7 font-bold">Screen check</h2>
        <button
          type="button"
          onClick={onClose}
          className="press min-h-[44px] min-w-[88px] rounded-full bg-primary px-5 text-[16px] font-semibold text-primary-foreground"
        >
          Close
        </button>
      </div>
      <p className="pb-3 text-[15px] leading-5 font-semibold">If the app looks wrong, tap B or Off, then send a screenshot of this panel.</p>
      <section className="card mb-3 px-4 pt-3 pb-4" aria-label="Layout mode">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-[17px] leading-6 font-bold">Layout mode</h3>
          <span className="text-right text-[13px] leading-[18px] text-muted-foreground">
            signature {signature ? 'detected' : 'not detected'}
          </span>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Layout mode">
          {LAYOUT_MODES.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => choose(m)}
              className={
                'press min-h-[56px] rounded-2xl text-[17px] font-bold ' +
                (mode === m ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground')
              }
            >
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[13px] leading-[18px] text-muted-foreground">
          Active: {mode ? MODE_LABEL[mode] : 'not started'}
          {mode && mode !== 'off' && !signature ? ' (not needed on this screen: plain layout in use)' : ''}
        </p>
      </section>
      <p className="pb-3 text-[13px] leading-[18px] text-muted-foreground">Screenshot this screen to share it. CSS pixels, live.</p>
      <dl className="list-card">
        {rows.map(([k, v]) =>
          k === 'user agent' ? (
            <div key={k} className="px-4 py-2">
              <dt className="text-[13px] leading-[18px] text-muted-foreground">{k}</dt>
              <dd className="text-[13px] leading-[18px] font-medium break-words">{v}</dd>
            </div>
          ) : (
            <div key={k} className="flex items-baseline justify-between gap-3 px-4 py-[7px]">
              <dt className="text-[13px] leading-[18px] text-muted-foreground">{k}</dt>
              <dd className="num min-w-0 text-right text-[15px] leading-5 font-semibold break-words">{v}</dd>
            </div>
          ),
        )}
      </dl>
      <button
        type="button"
        onClick={onClose}
        className="press mt-3 min-h-[48px] w-full rounded-full bg-primary text-[16px] font-semibold text-primary-foreground"
      >
        Close
      </button>
    </div>,
    document.body,
  );
}
