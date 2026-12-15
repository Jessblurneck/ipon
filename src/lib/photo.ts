/**
 * Goal photos, made small in the browser before they are stored with the goal (all data lives in
 * one localStorage entry, so every byte counts): the long side is scaled to at most 600 px and the
 * JPEG quality is lowered step by step until the data URL is under about 100 KB. Nothing leaves the
 * device. Throws when the file is not an image the browser can read.
 */
const MAX_BYTES = 100 * 1024;
const SIDES = [600, 480, 360];
const QUALITIES = [0.82, 0.72, 0.62, 0.52, 0.42];

/** The decoded size of a base64 data URL, in bytes. */
const dataUrlBytes = (url: string) => Math.ceil(((url.length - url.indexOf(',') - 1) * 3) / 4);

export async function goalPhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('not an image');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('unreadable image'));
      el.src = url;
    });
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) throw new Error('empty image');
    let smallest = '';
    for (const side of SIDES) {
      const k = Math.min(1, side / Math.max(w, h));
      const cw = Math.max(1, Math.round(w * k));
      const ch = Math.max(1, Math.round(h * k));
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('no canvas');
      ctx.fillStyle = '#fff'; // JPEG has no transparency
      ctx.fillRect(0, 0, cw, ch);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, cw, ch);
      for (const q of QUALITIES) {
        const out = canvas.toDataURL('image/jpeg', q);
        if (!out.startsWith('data:image/jpeg')) throw new Error('no jpeg');
        if (dataUrlBytes(out) <= MAX_BYTES) return out;
        smallest = out;
      }
    }
    // a very detailed photo: keep the smallest try rather than fail
    if (smallest && dataUrlBytes(smallest) <= MAX_BYTES * 1.5) return smallest;
    throw new Error('too big');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * How blurred a goal photo is at a given percent saved: heavy at 0%, easing off smoothly, fully clear
 * at 100%. `max` is the blur at 0% in px (scale it with the photo's size).
 */
export const photoBlur = (pct: number, max: number) => {
  const left = 1 - Math.min(100, Math.max(0, pct)) / 100;
  return Math.round(max * Math.pow(left, 1.25) * 10) / 10;
};
