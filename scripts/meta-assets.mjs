// Іконки сайту й прев'ю для соцмереж → public/.  Запуск: npm run meta
// - іконки з набору бренду art/dyvopys-brand-elements (favicon.svg/.ico, apple-touch-icon) + icon-192/512 і maskable з avatar-512, site.webmanifest
// - og/<сторінка>.jpg 1200×630 — кадр із майстер-зображення сторінки; головна й «Про проєкт» — зі знаком «Дивопис»
import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

sharp.cache(false);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');
const art = (n) => path.join(root, 'art', n);

// ── іконки — з набору бренду (art/dyvopys-brand-elements: монограма «Д» з прорізом арки на темному тлі) ──
const brand = (n) => path.join(root, 'art', 'dyvopys-brand-elements', n);
await mkdir(path.join(pub, 'og'), { recursive: true });
await copyFile(brand('icons/favicon.svg'), path.join(pub, 'favicon.svg'));
await copyFile(brand('icons/favicon.ico'), path.join(pub, 'favicon.ico'));
await copyFile(brand('icons/apple-touch-icon.png'), path.join(pub, 'apple-touch-icon.png'));
const avatar = brand('icons/avatar-512.png');
await sharp(avatar).resize(192, 192).png({ compressionLevel: 9 }).toFile(path.join(pub, 'icon-192.png'));
await sharp(avatar).png({ compressionLevel: 9 }).toFile(path.join(pub, 'icon-512.png'));
// maskable: Android обрізає до кола/«краплі» — знак зменшуємо до безпечної зони (~72%) на тому ж тлі
const mark = await sharp(avatar).resize(368, 368).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#101415' } })
  .composite([{ input: mark, left: 72, top: 72 }]).png({ compressionLevel: 9 }).toFile(path.join(pub, 'icon-maskable-512.png'));
await writeFile(path.join(pub, 'site.webmanifest'), JSON.stringify({
  name: 'Дивопис — легенди українських міст',
  short_name: 'Дивопис',
  lang: 'uk',
  start_url: './',
  display: 'standalone',
  background_color: '#101415',
  theme_color: '#101415',
  icons: [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2) + '\n');

// ── знак для прев'ю: brand/social-lockup-*.svg (монограма «Д» — перша літера, далі «ивопис»; під ним гасло) ──
// viewBox 620×223, вміст займає x 39.7…580.3, y 33…190.1 (одиниці viewBox) — звідси зсуви нижче
const LOCK_W = 734, LOCK_K = LOCK_W / 620; // вміст ≈ 640 px завширшки
const brandMark = (ink) => sharp(brand(`brand/social-lockup-${ink ? 'ink' : 'ivory'}.svg`), { density: 72 * 2 * LOCK_K })
  .resize({ width: LOCK_W }).png().toBuffer();

// ── прев'ю 1200×630 (1.905:1): кадр навколо головного об'єкта сторінки; для сторінок сайту — зі знаком «Дивопис» ──
async function og(src, out, cx, cy, zoom = 1, lockup = null) {
  const im = sharp(art(src));
  const { width: W, height: H } = await im.metadata();
  let h = Math.round(H / zoom), w = Math.round(h * 1200 / 630);
  if (w > W) { w = W; h = Math.round(w * 630 / 1200); }
  const left = Math.max(0, Math.min(W - w, Math.round(cx * W - w / 2)));
  const top = Math.max(0, Math.min(H - h, Math.round(cy * H - h / 2)));
  let frame = await sharp(art(src)).flatten({ background: '#E6D4BB' }).extract({ left, top, width: w, height: h }).resize(1200, 630).png().toBuffer();
  if (lockup === 'top') {
    // світла сторінка (папір неба): знак чорнилом угорі, під ним м'яко проступає гравюра
    const veil = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#E6D4BB" stop-opacity=".96"/><stop offset=".34" stop-color="#E6D4BB" stop-opacity=".8"/><stop offset=".52" stop-color="#E6D4BB" stop-opacity="0"/></linearGradient></defs>
      <rect width="1200" height="630" fill="url(#g)"/></svg>`);
    const mark = await brandMark(true); // верх вмісту — на 47 px
    frame = await sharp(frame).composite([{ input: veil }, { input: mark, left: (1200 - LOCK_W) >> 1, top: Math.round(47 - 33 * LOCK_K) }]).png().toBuffer();
  } else if (lockup) {
    // темна смуга знизу, знак слоновою кісткою по центру нижньої половини
    const shade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset=".25" stop-color="#101415" stop-opacity="0"/><stop offset=".62" stop-color="#101415" stop-opacity=".78"/><stop offset="1" stop-color="#101415" stop-opacity=".94"/></linearGradient></defs>
      <rect width="1200" height="630" fill="url(#g)"/></svg>`);
    const mark = await brandMark(false); // низ гасла — на 572 px
    frame = await sharp(frame).composite([{ input: shade }, { input: mark, left: (1200 - LOCK_W) >> 1, top: Math.round(572 - 190.1 * LOCK_K) }]).png().toBuffer();
  }
  await sharp(frame).jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(pub, 'og', out));
}
await og('g-exterior.png', 'home.jpg', 988 / 1930, 0.6, 1.2, 'top'); // панорама з брамою; знак чорнилом на папері неба
await og('01-kyiv-hills.png', 'more-pid-lavroyu.jpg', 0.5, 0.58);     // історія: лише кадр (назву показує соцмережа з og:title)
await og('page-about.png', 'about.jpg', 0.55, 0.5, 1, true);          // книга на підвіконні + знак
console.log('meta assets: icons (brand set), manifest, og images → public/');
