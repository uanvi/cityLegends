// Власна анонімна аналітика: без кукі, без ідентифікаторів відвідувача, без сторонніх скриптів і хостів.
// Події летять на /api/e (worker/public.js) і лягають у Cloudflare Analytics Engine; звіт — `npm run stats`.
//
// Що рахуємо:
//   view   — відкрито сторінку (label = ''), + звідки прийшли (зовнішній реферер), пристрій, режим (scene/static)
//   depth  — досягнуто 25/50/75/100 % довжини сторінки (label = відсоток)
//   sec    — читач дійшов до секції історії (label = id секції): видно, де відвалюються
//   end    — дочитав історію: дійшов до фінального рядка (#last)
//   click  — клік по посиланню (label = куди: внутрішня адреса або домен зовнішнього сайту)
//   leave  — пішов зі сторінки (value = секунди з видимою вкладкою, label = найглибший % прокрутки)
// Не працює поза dyvopys.com (dev/preview не засмічують дані), а також за DNT / Global Privacy Control і з ?p= / ?shot.

const ENDPOINT = '/api/e';
const HOSTS = ['dyvopys.com', 'www.dyvopys.com'];

const q = new URLSearchParams(location.search);
const on = HOSTS.includes(location.hostname)
  && navigator.doNotTrack !== '1'
  && !navigator.globalPrivacyControl
  && !q.has('p') && !q.has('shot');

const norm = (p) => (p.replace(/\.html$/, '').replace(/\/+$/, '') || '/');
const path = norm(location.pathname);

let ref = '';
try {
  const h = new URL(document.referrer).hostname;
  if (h && !HOSTS.includes(h)) ref = h;
} catch (e) { /* реферера немає */ }

const device = innerWidth < 768 ? 'm' : innerWidth < 1100 ? 't' : 'd';
const mode = document.documentElement.classList.contains('fx') ? 'scene' : 'static';

function send(e, l = '', v = 0) {
  if (!on) return;
  const body = JSON.stringify({ e, p: path, l: String(l).slice(0, 64), v: Math.round(v), r: ref, d: device, m: mode });
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, body)) return;
  } catch (err) { /* переходимо до fetch */ }
  fetch(ENDPOINT, { method: 'POST', body, keepalive: true }).catch(() => {});
}

if (on) {
  send('view');

  // Глибина прокрутки: 25/50/75/100 %
  let maxDepth = 0;
  const marks = [25, 50, 75, 100];
  let raf = 0;
  const depth = () => {
    raf = 0;
    const max = document.documentElement.scrollHeight - innerHeight;
    if (max <= 0) return;
    const pct = Math.min(100, (scrollY / max) * 100);
    for (const m of marks) {
      if (m > maxDepth && pct >= (m === 100 ? 98 : m)) { maxDepth = m; send('depth', m); }
    }
  };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(depth); }, { passive: true });

  // Секції історії: де саме читач дійшов; #last = дочитав
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        io.unobserve(en.target);
        send('sec', en.target.id);
        if (en.target.id === 'last') send('end');
      }
    }, { rootMargin: '0px 0px -45% 0px' });
    document.querySelectorAll('section[id]').forEach((s) => io.observe(s));
  }

  // Кліки по посиланнях (кнопка «Читати», картки каталогу, «← Усі легенди», зовнішні)
  document.addEventListener('click', (ev) => {
    const a = ev.target instanceof Element ? ev.target.closest('a[href]') : null;
    if (!a) return;
    try {
      const u = new URL(a.href, location.href);
      send('click', u.origin === location.origin ? norm(u.pathname) + u.hash : u.hostname);
    } catch (err) { /* нерозбірливе посилання */ }
  }, true);

  // Скільки часу з видимою вкладкою — один раз, коли людина йде (або ховає вкладку)
  let shown = document.visibilityState === 'visible' ? performance.now() : 0;
  let engaged = 0;
  let left = false;
  const leave = () => {
    if (shown) { engaged += performance.now() - shown; shown = 0; }
    if (left) return;
    left = true;
    send('leave', maxDepth, Math.min(engaged / 1000, 3600));
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') leave();
    else if (!left) shown = performance.now();
  });
  addEventListener('pagehide', leave);
}
