/**
 * Builds IPON's app icon from src/components/Logo.tsx: Hachi's head (cut from the real mascot
 * art) on a warm honeycomb tile. Run with `npm run icons`.
 *
 * Writes:
 * - android/app/src/main/res/mipmap-{m,h,xh,xxh,xxxh}dpi/ic_launcher{,_round,_foreground,_background}.png
 * - android/app/src/main/res/mipmap-anydpi-v26/ic_launcher{,_round}.xml (adaptive icon)
 * - android/app/src/main/res/values/ic_launcher_background.xml (fallback colour)
 * - public/favicon-16.png, public/favicon-32.png, public/apple-touch-icon.png (web)
 * - scripts/icon-{square,round,foreground,background,favicon}.svg (sources) and scripts/icon-512.png
 *   (full-bleed square for store listings)
 *
 * SVGs are rasterised with resvg, supersampled and box-filtered so the photo-like head art stays
 * smooth at 16 px as well as at 512 px.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { Resvg } from '@resvg/resvg-js';
import { renderToStaticMarkup } from 'react-dom/server';
import { LOGO, LogoBackground, LogoMark } from '../src/components/Logo';

type Shape = 'square' | 'round' | 'foreground' | 'background' | 'favicon' | 'store';

function Icon({ shape }: { shape: Shape }) {
  let body;
  if (shape === 'foreground') {
    // Adaptive foreground (108dp canvas). Launchers mask it to at least the central 66dp circle,
    // so the head is kept inside that safe zone; the honey tile is the separate background layer.
    body = <LogoMark id="fg" height={62} />;
  } else if (shape === 'background') {
    body = <LogoBackground id="bg" />;
  } else {
    const frame =
      shape === 'round' ? <circle cx="60" cy="60" r="60" /> : shape === 'store' ? <rect width="120" height="120" /> : <rect width="120" height="120" rx={shape === 'favicon' ? 24 : 27} />;
    // Favicons are tiny, so the head fills more of the tile there.
    const height = shape === 'favicon' ? 94 : shape === 'round' ? 76 : 78;
    body = (
      <>
        <defs>
          <clipPath id="frame">{frame}</clipPath>
        </defs>
        <g clipPath="url(#frame)">
          <LogoBackground id={shape} />
          <LogoMark id={shape} height={height} />
        </g>
      </>
    );
  }
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
      {body}
    </svg>
  );
}

const svgOf = (shape: Shape) => '<?xml version="1.0" encoding="UTF-8"?>\n' + renderToStaticMarkup(<Icon shape={shape} />) + '\n';

/** Encodes straight (non-premultiplied) RGBA pixels as a PNG. */
function encodePng(rgba: Uint8Array, w: number, h: number) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Renders an SVG to a size x size PNG: draws it at >= 256 px, then box-filters down. */
function rasterise(svg: string, size: number) {
  const ss = Math.max(2, Math.ceil(256 / size));
  const big = size * ss;
  const src = new Resvg(svg, { fitTo: { mode: 'width', value: big }, font: { loadSystemFonts: false } }).render().pixels; // premultiplied RGBA
  const out = new Uint8Array(size * size * 4);
  const n = ss * ss;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let j = 0; j < ss; j++) {
        let k = ((y * ss + j) * big + x * ss) * 4;
        for (let i = 0; i < ss; i++, k += 4) {
          r += src[k];
          g += src[k + 1];
          b += src[k + 2];
          a += src[k + 3];
        }
      }
      const o = (y * size + x) * 4;
      out[o + 3] = Math.round(a / n);
      if (a > 0) {
        // un-premultiply
        out[o] = Math.min(255, Math.round((r * 255) / a));
        out[o + 1] = Math.min(255, Math.round((g * 255) / a));
        out[o + 2] = Math.min(255, Math.round((b * 255) / a));
      }
    }
  }
  return encodePng(out, size, size);
}

const svgs = Object.fromEntries((['square', 'round', 'foreground', 'background', 'favicon', 'store'] as Shape[]).map((s) => [s, svgOf(s)])) as Record<Shape, string>;
for (const s of ['square', 'round', 'foreground', 'background', 'favicon'] as Shape[]) writeFileSync(`scripts/icon-${s}.svg`, svgs[s]);
writeFileSync('scripts/icon-512.png', rasterise(svgs.store, 512));

// Web
writeFileSync('public/favicon-16.png', rasterise(svgs.favicon, 16));
writeFileSync('public/favicon-32.png', rasterise(svgs.favicon, 32));
writeFileSync('public/apple-touch-icon.png', rasterise(svgs.store, 180)); // iOS rounds the corners itself

// Android
const RES = 'android/app/src/main/res';
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [name, d] of Object.entries(DENSITIES)) {
  const dir = `${RES}/mipmap-${name}`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/ic_launcher.png`, rasterise(svgs.square, 48 * d));
  writeFileSync(`${dir}/ic_launcher_round.png`, rasterise(svgs.round, 48 * d));
  writeFileSync(`${dir}/ic_launcher_foreground.png`, rasterise(svgs.foreground, 108 * d));
  writeFileSync(`${dir}/ic_launcher_background.png`, rasterise(svgs.background, 108 * d));
}
const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
mkdirSync(`${RES}/mipmap-anydpi-v26`, { recursive: true });
writeFileSync(`${RES}/mipmap-anydpi-v26/ic_launcher.xml`, adaptive);
writeFileSync(`${RES}/mipmap-anydpi-v26/ic_launcher_round.xml`, adaptive);
writeFileSync(
  `${RES}/values/ic_launcher_background.xml`,
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${LOGO.honey}</color>\n</resources>\n`,
);

console.log('icons written');
