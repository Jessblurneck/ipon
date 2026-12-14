import { Capacitor } from '@capacitor/core';

/*
 * Viewport helpers and the screen fit for the iOS home-screen app.
 *
 * The read-only helpers (readSafeArea, isStandalone, screenHeight) feed the hidden screen check
 * (src/components/ScreenCheck.tsx).
 *
 * The screen fit: in an installed iOS web app with a black-translucent status bar and
 * viewport-fit=cover, some iOS versions give the page a layout viewport that is shorter than the
 * screen by exactly the top safe-area inset (measured on an iPhone 14 Pro: 793 + 59 = 852) while
 * still painting the page from the top edge of the screen, so the bottom strip of the screen stays
 * empty and everything anchored to the bottom floats too high (WebKit bugs 236445 and 254868).
 * The community workaround is to make the document taller by the top inset
 * (html { min-height: calc(100% + env(safe-area-inset-top)) }).
 *
 * Only when that exact signature is found does this set, on <html>:
 *   data-vfix="a" | "b"   the layout mode in use (the CSS lives in src/index.css)
 *   --app-h: <screen h>px the document height
 * In every other case (Safari tab, Android, desktop, iOS without the bug, the native shells) both
 * are removed and the layout is the plain full-screen one. data-vfix-mode always carries the stored
 * choice ("a" by default, "b", or "off"); "off" also switches off the overscroll rules, so it is
 * exactly the previous layout. The mode can be changed on the phone from the screen check.
 */

export type LayoutMode = 'a' | 'b' | 'off';
export const LAYOUT_MODES: LayoutMode[] = ['a', 'b', 'off'];
const MODE_KEY = 'ipon:layoutMode';

// the mode picked in this session (holds even if storage is blocked)
let chosen: LayoutMode | null = null;

/** The stored layout mode; "a" when nothing (or something unreadable) is stored. */
export function readLayoutMode(): LayoutMode {
  if (chosen) return chosen;
  try {
    const v = localStorage.getItem(MODE_KEY);
    return v === 'b' || v === 'off' ? v : 'a';
  } catch {
    return 'a';
  }
}

export type Insets = { top: number; right: number; bottom: number; left: number };

/** The computed env(safe-area-inset-*) values in CSS pixels, read from a hidden probe element. */
export function readSafeArea(): Insets {
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
    'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const px = (v: string) => parseFloat(v) || 0;
  const out = { top: px(cs.paddingTop), right: px(cs.paddingRight), bottom: px(cs.paddingBottom), left: px(cs.paddingLeft) };
  probe.remove();
  return out;
}

/** True when running as an installed home-screen / standalone web app (not in a browser tab). */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches;
}

/** The screen height for the current orientation (iOS keeps screen.width/height in portrait). */
export function screenHeight(): number {
  const long = Math.max(screen.width, screen.height);
  const short = Math.min(screen.width, screen.height);
  return window.innerWidth > window.innerHeight ? short : long;
}

export type ScreenFit = {
  /** navigator.standalone === true (only iOS home-screen apps report it) */
  iosStandalone: boolean;
  native: boolean;
  top: number;
  innerH: number;
  screenH: number;
  /** the short-viewport signature was found (or is being held, see below) */
  signature: boolean;
  /** the stored choice */
  mode: LayoutMode;
  /** the mode actually in use: null means the plain full-screen layout */
  applied: 'a' | 'b' | null;
};

// The orientation in which the signature was last seen. If iOS starts reporting the full screen
// height once the document is taller, the fit stays on (instead of flipping back and forth) as long
// as the page reports the full screen height in that same orientation.
let heldFor: 'portrait' | 'landscape' | null = null;
let current: ScreenFit | null = null;

function detect(mode: LayoutMode): ScreenFit {
  const native = Capacitor.isNativePlatform();
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const top = document.body ? readSafeArea().top : 0;
  const innerH = window.innerHeight;
  const screenH = screenHeight();
  const orient = window.innerWidth > innerH ? 'landscape' : 'portrait';
  let signature = false;
  if (!native && iosStandalone && top > 0) {
    const short = innerH < screenH && Math.abs(innerH + top - screenH) <= 2;
    if (short) heldFor = orient;
    signature = short || (heldFor === orient && Math.abs(innerH - screenH) <= 2);
  }
  const applied = signature && mode !== 'off' ? mode : null;
  return { iosStandalone, native, top, innerH, screenH, signature, mode, applied };
}

/** Measures again and sets or clears the screen fit on <html>. Never throws. */
export function applyScreenFit(): ScreenFit | null {
  try {
    const root = document.documentElement;
    const fit = detect(readLayoutMode());
    const was = current?.applied ?? null;
    root.dataset.vfixMode = fit.mode;
    if (fit.applied) {
      root.dataset.vfix = fit.applied;
      root.style.setProperty('--app-h', `${fit.screenH}px`);
    } else {
      delete root.dataset.vfix;
      root.style.removeProperty('--app-h');
    }
    // the document only scrolls when it is taller than the viewport: start a new mode from the top
    if (was !== fit.applied && window.scrollY) window.scrollTo(0, 0);
    current = fit;
    return fit;
  } catch {
    return null;
  }
}

/** The last result of applyScreenFit (null before the first run). */
export function screenFit(): ScreenFit | null {
  return current;
}

/** Stores the layout mode (used from the screen check) and applies it at once. */
export function setLayoutMode(mode: LayoutMode): ScreenFit | null {
  chosen = mode;
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    /* storage blocked: the choice still holds until the app is closed */
  }
  return applyScreenFit();
}

/** Starts the screen fit. Call once, before the app renders. */
export function initScreenFit() {
  try {
    applyScreenFit();
    let raf = 0;
    const run = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => applyScreenFit());
    };
    window.addEventListener('resize', run);
    window.addEventListener('orientationchange', run);
    window.addEventListener('pageshow', run);
    document.addEventListener('visibilitychange', run);
    // With the fit on, the document is taller than the viewport, so a drag that starts outside every
    // scroller (the tab bar, a fixed header) could slide the whole app up by the inset. Put it back,
    // except while a text field has focus (iOS scrolls the page to keep the field above the keyboard);
    // when the field loses focus, return to the top.
    const editing = () => {
      const a = document.activeElement as HTMLElement | null;
      return !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
    };
    window.addEventListener(
      'scroll',
      () => {
        if (current?.applied && window.scrollY && !editing()) window.scrollTo(0, 0);
      },
      { passive: true },
    );
    document.addEventListener('focusout', () => {
      setTimeout(() => {
        if (current?.applied && window.scrollY && !editing()) window.scrollTo(0, 0);
      }, 120);
    });
    // iOS can settle on the final viewport a moment after launch
    setTimeout(run, 400);
    setTimeout(run, 1500);
  } catch {
    /* the app starts with the plain layout */
  }
}
