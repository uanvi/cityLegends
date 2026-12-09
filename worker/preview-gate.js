// Закритий показ сайту на Cloudflare Workers: доступ лише за посиланням-запрошенням.
//
// Посилання: https://<воркер>.workers.dev/?key=<ACCESS_KEY>
//   → воркер ставить HttpOnly-кукі й перенаправляє на ту саму адресу без ключа;
//   далі людина гуляє сайтом як звичайно (кукі живе KEY_DAYS днів).
// Без ключа чи кукі — сторінка «Закритий показ» (403), жоден файл сайту не віддається.
// ACCESS_KEY — секрет воркера (не в git), лише [0-9a-zA-Z_-], напр. 32 hex-символи — він же значення кукі.
// Відкликати всі запрошення: задати новий ACCESS_KEY (`npx wrangler secret put ACCESS_KEY`).
//
// Пошуковики й ШІ-краулери сюди не ходять: robots.txt завжди «Disallow: /», на всіх відповідях X-Robots-Tag: noindex.

const COOKIE = 'dyvopys_key';
const KEY_DAYS = 90;
const NOINDEX = 'noindex, nofollow, noarchive, nosnippet, noimageindex';

const ROBOTS = 'User-agent: *\nDisallow: /\n';

const DENIED = `<!doctype html>
<html lang="uk">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="${NOINDEX}">
<title>Закритий показ · Дивопис</title>
<style>
  html { background: #E6D4BB; color: #2a2118; font: 18px/1.5 Georgia, 'Times New Roman', serif; }
  body { min-height: 100svh; margin: 0; display: grid; place-items: center; padding: 2rem; box-sizing: border-box; }
  main { max-width: 30rem; text-align: center; }
  h1 { font-weight: normal; font-size: 1.6em; margin: 0 0 .6em; }
  p { margin: 0; opacity: .8; }
</style>
</head>
<body>
<main>
  <h1>Закритий показ</h1>
  <p>Ця версія «Дивопису» відкрита лише за посиланням-запрошенням. Якщо вам його надіслали — відкрийте саме те посилання повністю.</p>
</main>
</body>
</html>`;

function readCookie(header, name) {
  for (const part of (header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

// Порівняння без витоку через час відповіді
function sameKey(given, key) {
  if (typeof given !== 'string' || !given) return false;
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(key);
  if (a.byteLength !== b.byteLength) return false;
  return crypto.subtle.timingSafeEqual(a, b);
}

function withPrivateHeaders(res) {
  const out = new Response(res.body, res);
  out.headers.set('X-Robots-Tag', NOINDEX);
  out.headers.set('Referrer-Policy', 'no-referrer');
  return out;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const key = env.ACCESS_KEY;

    if (url.pathname === '/robots.txt') {
      return new Response(ROBOTS, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': NOINDEX } });
    }

    if (!key) {
      return new Response('ACCESS_KEY не задано: npx wrangler secret put ACCESS_KEY', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': NOINDEX },
      });
    }

    // Вхід за посиланням-запрошенням: ключ → кукі, і геть із адресного рядка
    if (url.searchParams.has('key') && sameKey(url.searchParams.get('key'), key)) {
      url.searchParams.delete('key');
      return new Response(null, {
        status: 302,
        headers: {
          Location: url.pathname + url.search + url.hash,
          'Set-Cookie': `${COOKIE}=${key}; Path=/; Max-Age=${KEY_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`,
          'Cache-Control': 'no-store',
          'Referrer-Policy': 'no-referrer',
          'X-Robots-Tag': NOINDEX,
        },
      });
    }

    const cookie = readCookie(request.headers.get('Cookie'), COOKIE);
    if (!sameKey(cookie, key)) {
      return new Response(DENIED, {
        status: 403,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': NOINDEX },
      });
    }

    return withPrivateHeaders(await env.ASSETS.fetch(request));
  },
};
