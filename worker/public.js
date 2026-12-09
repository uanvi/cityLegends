// Публічний сайт: статика віддається напряму (wrangler.public.jsonc → run_worker_first лише для /api/*),
// а цей воркер приймає анонімні події аналітики від src/analytics.js і пише їх в Analytics Engine (binding EVENTS).
// IP і User-Agent не зберігаються; країна береться з заголовка Cloudflare (request.cf.country).

const HOSTS = ['dyvopys.com', 'www.dyvopys.com'];
const EVENTS = ['view', 'depth', 'sec', 'end', 'click', 'leave'];
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit/i;

const text = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/e') return env.ASSETS.fetch(request);

    if (request.method !== 'POST') {
      return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    }

    const origin = request.headers.get('Origin');
    if (origin) {
      let host = '';
      try { host = new URL(origin).hostname; } catch (e) { /* нечитабельний Origin */ }
      if (!HOSTS.includes(host)) return new Response(null, { status: 403 });
    }

    // Боти й завеликі тіла мовчки ігноруємо
    if (BOT.test(request.headers.get('User-Agent') || '')) return new Response(null, { status: 204 });
    const raw = await request.text();
    if (raw.length > 1024) return new Response(null, { status: 413 });

    let d;
    try { d = JSON.parse(raw); } catch (e) { return new Response(null, { status: 400 }); }
    if (!d || !EVENTS.includes(d.e)) return new Response(null, { status: 400 });

    // Шлях: лише безпечні символи; усе інше (у т. ч. сміття) — «/other». Помилкові адреси з 404 лишаються видимими.
    const p = /^\/[a-z0-9-]{0,60}$/.test(d.p) ? d.p : '/other';
    const v = Number.isFinite(d.v) ? Math.max(0, Math.min(d.v, 86400)) : 0;
    const device = ['m', 't', 'd'].includes(d.d) ? d.d : '';
    const mode = ['scene', 'static'].includes(d.m) ? d.m : '';

    env.EVENTS.writeDataPoint({
      // Analytics Engine проріджує події з однаковим індексом; індекс «подія:шлях» не дає частим sec/depth
      // з'їсти рідкісні end/click (звіт сумує _sample_interval, тож підсумки лишаються правильними).
      indexes: [`${d.e}:${p}`],
      blobs: [d.e, p, text(d.l, 64), text(d.r, 64), device, mode, request.cf?.country || ''],
      doubles: [v],
    });
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  },
};
