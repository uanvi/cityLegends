// Іконки сайту й прев'ю для соцмереж → public/.  Запуск: npm run meta
// - favicon.svg (джерело), favicon.ico (32 px), apple-touch-icon.png (180), icon-192/512.png, icon-maskable-512.png, site.webmanifest
// - og/<сторінка>.jpg 1200×630 — кадр із майстер-зображення сторінки (без тексту: назву показує сама соцмережа з og:title)
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

sharp.cache(false);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');
const art = (n) => path.join(root, 'art', n);

// ── іконка: кам'яна арка брами з вогником ліхтаря на тлі «безодні» ──
const icon = (pad = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs><radialGradient id="g" cx="50%" cy="50%" r="50%">
    <stop offset="0" stop-color="#FFD58A"/><stop offset=".45" stop-color="#E8A945" stop-opacity=".55"/><stop offset="1" stop-color="#E8A945" stop-opacity="0"/>
  </radialGradient></defs>
  <rect width="64" height="64" rx="${pad ? 0 : 14}" fill="#0C1214"/>
  <g transform="translate(32 34) scale(${pad ? 0.72 : 1}) translate(-32 -34)">
    <circle cx="32" cy="41" r="13" fill="url(#g)"/>
    <path d="M17 56V31a15 15 0 0 1 30 0v25" fill="none" stroke="#EAE2D2" stroke-width="5.5" stroke-linecap="square"/>
    <path d="M32 33c3 4 4.5 6.5 4.5 9a4.5 4.5 0 0 1-9 0c0-2.5 1.5-5 4.5-9z" fill="#E8A945"/>
  </g>
</svg>
`;

// ICO-контейнер з одним PNG усередині (так роблять сучасні браузери й генератори)
function ico(png, size) {
  const h = Buffer.alloc(22);
  h.writeUInt16LE(0, 0); h.writeUInt16LE(1, 2); h.writeUInt16LE(1, 4);
  h.writeUInt8(size, 6); h.writeUInt8(size, 7); h.writeUInt8(0, 8); h.writeUInt8(0, 9);
  h.writeUInt16LE(1, 10); h.writeUInt16LE(32, 12); h.writeUInt32LE(png.length, 14); h.writeUInt32LE(22, 18);
  return Buffer.concat([h, png]);
}

await mkdir(path.join(pub, 'og'), { recursive: true });
const svg = icon();
await writeFile(path.join(pub, 'favicon.svg'), svg);
const png = (s, size) => sharp(Buffer.from(s), { density: 384 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
await writeFile(path.join(pub, 'favicon.ico'), ico(await png(svg, 32), 32));
await writeFile(path.join(pub, 'apple-touch-icon.png'), await png(icon(1), 180)); // iOS сам заокруглює кути — без rx
await writeFile(path.join(pub, 'icon-192.png'), await png(svg, 192));
await writeFile(path.join(pub, 'icon-512.png'), await png(svg, 512));
await writeFile(path.join(pub, 'icon-maskable-512.png'), await png(icon(1), 512)); // безпечна зона: малюнок у 72%
await writeFile(path.join(pub, 'site.webmanifest'), JSON.stringify({
  name: 'Дивопис — легенди українських міст',
  short_name: 'Дивопис',
  lang: 'uk',
  start_url: './',
  display: 'standalone',
  background_color: '#0C1214',
  theme_color: '#0C1214',
  icons: [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2) + '\n');

// ── прев'ю 1200×630 (1.905:1): кадр навколо головного об'єкта сторінки ──
async function og(src, out, cx, cy, zoom = 1) {
  const im = sharp(art(src));
  const { width: W, height: H } = await im.metadata();
  let h = Math.round(H / zoom), w = Math.round(h * 1200 / 630);
  if (w > W) { w = W; h = Math.round(w * 630 / 1200); }
  const left = Math.max(0, Math.min(W - w, Math.round(cx * W - w / 2)));
  const top = Math.max(0, Math.min(H - h, Math.round(cy * H - h / 2)));
  await sharp(art(src)).flatten({ background: '#E6D4BB' }).extract({ left, top, width: w, height: h }).resize(1200, 630).jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(pub, 'og', out));
}
await og('g-exterior.png', 'home.jpg', 988 / 1930, 0.66, 1.45);   // панорама з брамою в центрі, без порожнього неба
await og('01-kyiv-hills.png', 'more-pid-lavroyu.jpg', 0.5, 0.58); // пагорби й Лавра над Дніпром
await og('page-about.png', 'about.jpg', 0.55, 0.5);               // книга на підвіконні, місто за вікном
console.log('meta assets: icons, manifest, og images → public/');
