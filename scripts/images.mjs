// art/*.png -> public/art/<name>-900.webp & <name>-1800.webp (пропускає вже сконвертовані, якщо джерело не новіше)
// Конвертуються лише файли верхнього рівня art/: джерела в art/sources/ та art/Hero/ на сайт не потрапляють.
// *-cut.png — справжні вирізки з прозорим тлом (знахідки): альфа просто зберігається у webp.
import { readdir, stat, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { unlink } from 'node:fs/promises';

sharp.cache(false); // на Windows кеш libvips тримає файли відкритими → «unable to open for write» при повторній конвертації

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'art');
const out = path.join(root, 'public', 'art');
const WIDTHS = [900, 1800];
// Ізольовані малюнки на білому: додатково робимо альфа-версію (<name>-a-<w>.webp),
// де біле стає прозорим, а туш лишається ТЕМНОЮ (червоне ока 09 зберігається).
const ISOLATED = ['03-monks-digging', '05-tunnel-frame', '11-monk-strike', '14-galley', '15-monk-ledge', '16-waves-fg'];
const INK = [23, 19, 15];
async function toAlpha(srcPath, w, dst) {
  const { data, info } = await sharp(srcPath).resize({ width: w, withoutEnlargement: true }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0, j = 0; i < data.length; i += 3, j += 4) {
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const a0 = 1 - Math.min(r, g, b); // найбільша альфа, при якій колір ще >= 0
    let a = Math.min(1, Math.max(0, (a0 - 0.045) / 0.93));
    a = Math.pow(a, 0.92);
    if (a0 < 0.02) { out[j] = INK[0]; out[j + 1] = INK[1]; out[j + 2] = INK[2]; out[j + 3] = 0; continue; }
    const px = [r, g, b];
    for (let k = 0; k < 3; k++) {
      const c = (px[k] - (1 - a0)) / a0; // колір «чорнила» без білого підкладу
      out[j + k] = Math.max(INK[k], Math.min(255, Math.round(c * 255)));
    }
    out[j + 3] = Math.round(a * 255);
  }
  await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).webp({ quality: 82, alphaQuality: 92 }).toFile(dst);
}

await mkdir(out, { recursive: true });
const files = (await readdir(src)).filter((f) => f.toLowerCase().endsWith('.png')).sort();
let done = 0, skipped = 0;
for (const f of files) {
  const name = path.basename(f, path.extname(f));
  const srcPath = path.join(src, f);
  const srcTime = (await stat(srcPath)).mtimeMs;
  for (const w of WIDTHS) {
    const dst = path.join(out, `${name}-${w}.webp`);
    if (existsSync(dst) && (await stat(dst)).mtimeMs >= srcTime) { skipped++; continue; }
    if (existsSync(dst)) await unlink(dst);
    const webpOpts = name.endsWith('-cut')
      ? { quality: 90, alphaQuality: 98, effort: 6 }
      : { quality: 80 };
    await sharp(srcPath).resize({ width: w, withoutEnlargement: true }).webp(webpOpts).toFile(dst);
    done++;
  }
  if (ISOLATED.includes(name)) {
    for (const w of WIDTHS) {
      const dst = path.join(out, `${name}-a-${w}.webp`);
      if (existsSync(dst) && (await stat(dst)).mtimeMs >= srcTime) { skipped++; continue; }
      await toAlpha(srcPath, w, dst);
      done++;
    }
  }
}
console.log(`images: ${files.length} png, converted ${done}, skipped ${skipped}`);
