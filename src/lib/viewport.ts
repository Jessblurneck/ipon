import { Capacitor } from '@capacitor/core';

/*
 * Screen fit for the iOS home-screen (standalone) web app.
 *
 * With a translucent status bar and viewport-fit=cover, some iOS versions give a standalone web
 * app a layout viewport (what 100%, 100dvh and position: fixed; inset: 0 resolve to) that is
 * shorter than the screen by exactly the top safe-area inset, while the page is still painted from
 * the top edge of the screen. Everything anchored to the bottom then floats that far above the real
 * bottom edge (WebKit bugs 236445 and 254868).
 *
 * fitScreen() looks for exactly that signature (standalone, window.innerHeight + top inset equals
 * the screen height) and, only then, sets --app-h on <html> to the screen height, which
 * .app-frame uses as its height. In every other case --app-h is removed and the CSS falls back to
 * 100%, so the app works the same without this script.
 */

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

function fitScreen() {
  const root = document.documentElement;
  const sh = screenHeight();
  const ih = window.innerHeight;
  const top = readSafeArea().top;
  // navigator.standalone exists only on iOS, so Android installed apps never match
  const ios = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const short = ios && top > 0 && ih < sh && Math.abs(ih + top - sh) <= 2;
  if (short) root.style.setProperty('--app-h', `${sh}px`);
  else root.style.removeProperty('--app-h');
}

/** Starts the screen fit (web only; the native shells size their web view themselves). */
export function initScreenFit() {
  if (Capacitor.isNativePlatform()) return;
  let raf = 0;
  const run = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(fitScreen);
  };
  fitScreen();
  window.addEventListener('resize', run);
  window.addEventListener('orientationchange', run);
  window.addEventListener('pageshow', run);
  document.addEventListener('visibilitychange', run);
  // iOS can report the final viewport a moment after launch
  setTimeout(run, 400);
}
