/*
 * Measurement helpers for the hidden screen check (src/components/ScreenCheck.tsx).
 *
 * They only read the viewport, safe-area insets and display mode so the numbers can be checked on
 * a real phone; nothing here changes the layout.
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
