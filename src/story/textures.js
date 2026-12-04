// Процедурні безшовні текстури (туман і зерно паперу) з кешем у CSS-змінних.
// Генеруються один раз при старті на offscreen-canvas, далі рухаються лише через GPU transform.

/** Детермінований PRNG (mulberry32). */
export function rng(seed = 1) {
  let s = seed | 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (t) => t * t * (3 - 2 * t);

async function canvasToUrl(canvas) {
  const blob = await new Promise((res) => canvas.toBlob?.(res, 'image/png'));
  return blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/png');
}

/**
 * Безшовна тайлова текстура підземного туману (періодичний fBm value-шум).
 * Проставляє --fog-tex на <html>.
 */
export async function fogTexture(size = 256, seed = 11) {
  const rand = rng(seed);
  const octaves = [3, 6, 12, 24].map((p, i) => ({
    p,
    amp: 1 / 2 ** i,
    g: Float32Array.from({ length: p * p }, () => rand()),
  }));
  const total = octaves.reduce((a, o) => a + o.amp, 0);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let n = 0;
      for (const { p, amp, g } of octaves) {
        const fx = (x / size) * p;
        const fy = (y / size) * p;
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const tx = smooth(fx - x0);
        const ty = smooth(fy - y0);
        const x1 = (x0 + 1) % p;
        const y1 = (y0 + 1) % p;
        const a = g[y0 * p + x0];
        const b = g[y0 * p + x1];
        const c = g[y1 * p + x0];
        const dst = g[y1 * p + x1];
        n += amp * (a + (b - a) * tx + (c - a) * ty + (a - b - c + dst) * tx * ty);
      }
      n /= total;
      const t = Math.min(1, Math.max(0, (n - 0.38) / 0.36));
      const i = (y * size + x) * 4;
      d[i] = 178;
      d[i + 1] = 205;
      d[i + 2] = 200;
      d[i + 3] = Math.round(smooth(t) * 195);
    }
  }

  ctx.putImageData(img, 0, 0);
  const url = await canvasToUrl(canvas);
  document.documentElement.style.setProperty('--fog-tex', `url("${url}")`);
  return url;
}

/**
 * Легкий тайл зерна паперу (замінює важкий живий SVG feTurbulence при скролі).
 * Проставляє --grain-tex на <html>.
 */
export async function grainTexture(size = 128, seed = 7) {
  const rand = rng(seed);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let i = 0; i < d.length; i += 4) {
    const v = rand();
    const dark = v < 0.5;
    d[i] = dark ? 24 : 235;
    d[i + 1] = dark ? 19 : 225;
    d[i + 2] = dark ? 14 : 208;
    d[i + 3] = Math.round(Math.abs(v - 0.5) * 44);
  }

  ctx.putImageData(img, 0, 0);
  const url = await canvasToUrl(canvas);
  document.documentElement.style.setProperty('--grain-tex', `url("${url}")`);
  return url;
}
