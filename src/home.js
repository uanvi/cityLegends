import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource/cormorant-garamond/cyrillic-500.css';
import '@fontsource/cormorant-garamond/cyrillic-500-italic.css';
import '@fontsource/cormorant-sc/latin-500.css';
import '@fontsource/cormorant-sc/cyrillic-500.css';
import 'lenis/dist/lenis.css';
import './home.css';
import './analytics.js';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { softAnchors } from './anchors.js';
import { grainTexture } from './story/textures.js';
import { createQuality, watchReducedMotion } from './story/quality.js';
import Lenis from 'lenis';
import HERO_LAYERS from './hero-layers.json'; // прямокутники чистих вирізок у полотні (scripts/hero-compose.py)
import HERO_M from './hero-layers-m.json';    // вертикальна (телефонна) панорама 1080×1920: шари й контур брами (art/Hero-m)

window.__scene = true; // модуль запустився — запобіжник у <head> лишає сцену ввімкненою

const root = document.documentElement;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const posMod = (a, n) => ((a % n) + n) % n;
// плавні min/max (без зламу швидкості там, де одне обмеження змінює інше); k — ширина згладжування; smin ≤ min, smax ≥ max
const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = clamp(0.5 + 0.5 * (b - a) / k); return lerp(b, a, h) - k * h * (1 - h); };
const smax = (a, b, k) => -smin(-a, -b, k);
// плавний max(0, x): точний (0 або x) при |x| ≥ k, квадратичний перехід між ними; завжди ≥ max(0, x)
const hinge = (x, k) => (x <= -k ? 0 : x >= k ? x : (x + k) * (x + k) / (4 * k));
// плавний максимум кількох додатних величин (p-норма): завжди ≥ найбільшої, тож «накрити» гарантовано
const pmax = (...v) => Math.pow(v.reduce((s, x) => s + Math.pow(Math.max(x, 1e-6), 12), 0), 1 / 12);
// детермінований PRNG (mulberry32)
const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const flick = (t, k = 1) => 0.84 + 0.07 * Math.sin(t * 7.3 * k) + 0.05 * Math.sin(t * 12.9 * k + 1.7) + 0.03 * Math.sin(t * 23.1 * k + 0.4);

/* ── гравюра: усі шари на спільному полотні 1930 × 815 ── */
const AW = 1930, AH = 815;
const T = { x: 988, y: 640 };        // приціл камери в отворі брами: на рівні очей (нижче — поріг, вище — склепіння)
const GLOW = { x: 1011, y: 660 };    // світло в глибині брами на зовнішньому кадрі
const VP = { x: 1180, y: 482 };      // точка сходу коридору
const LANTERN = { x: 1205, y: 427 }; // ліхтар у коридорі
const APERTURE = 'M 935 687 L 935 604 C 936 578 958 557.5 987.5 557.5 C 1016 557.5 1037 577 1040 604 L 1040 687 Q 987.5 684 935 687 Z';
const PARCH = '#E6D4BB';
// g — «глибина» шару: показник масштабу відносно брами (g < 1 — далі, g > 1 — ближче, вилітає з кадру);
// a — опорна точка масштабування (бруківка тримається порогу брами); m — зсув від курсора (у px гравюри).
// Шари — чисті цілісні вирізки, тож розходитися можуть сміливо; «земля» (луки з макета) підкладена під усе, що рухається.
const DEPTH = {
  'g-01-paper': { g: 0.3, m: -1 },
  'g-02-hills': { g: 0.55, m: -3, drift: 1 },
  'g-03-city': { g: 0.78, m: -5 },
  'g-04-fortress': { g: 0.8, m: -5 },
  'g-04b-ground': { g: 0.93, m: -1.5 },
  'g-05-gate': { g: 1, m: 0 },
  'g-06-road': { g: 1.12, m: 2.5, a: { x: 988, y: 688 } },
  'g-07-rocks': { g: 1.5, m: 7 },
};
const PLANES = HERO_LAYERS.map((r) => ({ a: T, ...DEPTH[r.n], ...r }));
// «земля» — найдальший шар, що тягнеться до низу кадру на всю ширину; камера не має показати нічого під нею (див. frame)
/* ── вертикальна сцена для телефонів (екран вужчий за 3:4): окрема панорама 1080×1920 і окремий тунель ──
   Камера «cover» на весь екран → наближення до брами (шари злегка розходяться) → у отворі проступає тунель →
   всередині повільний рух до ліхтаря. Фази PH ті самі, що на десктопі; анонс і решта сцени — спільні. */
const MW = HERO_M.canvas.w, MH = HERO_M.canvas.h, DOOR = HERO_M.door;
const M_GLOW = { x: 574, y: 1502 };    // тепле світло в глибині брами (g-exterior-m)
const M_LANTERN = { x: 851, y: 755 };  // ліхтар у тунелі (g-corridor-m)
const M_VP = { x: 560, y: 1140 };      // точка сходу тунелю — туди «йде» камера
const PORTRAIT = 0.75;                 // ширина/висота, нижче якої — вертикальна сцена (має збігатися з медіа-запитом у home.css)

// м'яке обмеження ±lim: точне всередині, плавне біля меж; на старті (lim = 0) — рівно по центру, без зсуву
const softLim = (d, lim) => (lim > 1e-6 ? smax(smin(d, lim, 0.4 * lim), -lim, 0.4 * lim) : 0);
function frameM(w, h, p) {
  const a = clamp(p / PH.app1);                                   // 0 — перший кадр, 1 — отвір брами накрив екран
  const fit = Math.max(w / MW, h / MH);                           // «cover»: панорама на весь екран
  const clear = Math.max(w / (fit * DOOR.clearWidth), h / (fit * DOOR.clearHeight));
  const s = fit * Math.pow(Math.max(1.1, clear * 1.11), Math.pow(a, 1.67));
  const follow = smooth(0.035, 0.79, a), settle = smooth(0.015, 0.68, a);
  const bend = Math.sin(Math.PI * smooth(0.1, 0.91, a));
  const hx = Math.max(0, MW / 2 - w / (2 * s)), hy = Math.max(0, MH / 2 - h / (2 * s));
  const cx = MW / 2 + softLim(lerp(MW / 2, DOOR.x, follow) + bend * 24 - MW / 2, hx);
  const cy = MH / 2 + softLim(lerp(MH / 2, DOOR.y, settle) - MH / 2, hy);
  const shear = s * -0.027 * bend;
  return { a, s, shear, ox: w / 2 - cx * s - shear * cy, oy: h / 2 - cy * s };
}

const GROUND = HERO_LAYERS.find((r) => r.n === 'g-04b-ground');
const GROUND_BOTTOM = GROUND.y + GROUND.h, GROUND_G = DEPTH[GROUND.n].g;

/* ── фази прокрутки секції брами (0…1) ── */
const PH = {
  app0: 0.02, app1: 0.64,  // підхід до брами: отвір заповнює кадр на app1
  intro1: 0.14,            // заголовок зникає
  open0: 0.32, open1: 0.52, // крізь отвір видно коридор
  push0: 0.52, push1: 0.9, // короткий крок коридором до ліхтаря
  dark0: 0.68, dark1: 0.84,
  ann0: 0.74, ann1: 0.88,  // анонс історії (далі — утримання до кінця секції)
  bar: 0.33,               // верхня смуга переходить на темну підкладку, щойно небо зникає з кадру
};

// Прокрутка → фаза сцени. Перші метри коридору (від кадру, де отвір заповнює екран, до початку анонсу) були задовгі:
// FLOW_SKIP фази проходимо прискорено, а секцію брами вкорочено на ту ж частку (.gate у home.css: 100svh + 280svh × FLOW_C),
// тож решта сцени має той самий темп. Прискорення плавне (smoothstep), без зламу швидкості камери.
const FLOW_SKIP = 0.09, FLOW_C = 1 - FLOW_SKIP;
const FLOW_A = 0.6 / FLOW_C, FLOW_B = (0.76 - FLOW_SKIP) / FLOW_C; // прискорення між фазами 0.6 і 0.76
const flow = (p) => FLOW_C * p + FLOW_SKIP * smooth(FLOW_A, FLOW_B, p);

// кадр камери: масштаб, точка прицілу й легкий «вигин» шляху (зсув)
function frame(w, h, p) {
  const portrait = w <= h;
  // панорама стоїть на низу кадру на всю ширину (портрет — на 80% висоти), над нею небо-папір; має збігатися з .gate__still у CSS
  const s0 = Math.max(w / AW, (portrait ? 0.8 : 0.62) * h / AH);
  const sEnd = Math.max(w / 75, h / 87) * 1.09;                    // прямокутник усередині арки накриває весь кадр
  const k = Math.pow(smooth(PH.app0, PH.app1, p), 1.5);
  const s = s0 * Math.pow(sEnd / s0, k);
  const x0 = portrait ? 975 : AW / 2;
  const bend = Math.sin(Math.PI * smooth(0.08, 0.55, p));
  // Межі кадру (не показати край гравюри). На старті камера стоїть рівно на межі (панорама на низу кадру, на десктопі — на всю ширину),
  // тож згладжування на кшталт smin тут не годиться: воно відтягує камеру від межі (на старті камера «підіймалась» і поверталась).
  // По вертикалі: камера тримає низ гравюри на низу кадру, доки брама не зможе стати в центр, тоді переходить на неї.
  // Перехід згладжений лише біля самої зміни (ширина kb), далеко від неї — точні значення; шлях монотонний.
  // Низ — це нижній край «землі», а не гравюри: земля далі за браму (g < 1), тож при наближенні її край
  // підіймається (масштаб навколо брами), і під ним проступав папір — «стрибок» зі світлою смугою внизу.
  // (+2 px запасу на екрані — згладжений край зображення не має просвічувати)
  const bottom = T.y + (GROUND_BOTTOM - T.y) * Math.pow(s / s0, GROUND_G - 1) - (h / 2 + 2) / s;
  const ay = bottom - hinge(bottom - T.y, 0.2 * h / s);
  // По горизонталі: м'яке обмеження tanh у межах вільного ходу; поки ходу немає (half = 0) — камера рівно по центру гравюри
  const half = Math.max(0, AW / 2 - w / (2 * s));
  const dx = lerp(x0, T.x, smooth(PH.app0, PH.app1 * 0.8, p)) - 21 * bend - AW / 2;
  const ax = AW / 2 + (half > 1e-6 ? half * Math.tanh(dx / half) : 0);
  const shear = s * bend * 0.027;
  return { s, s0, shear, ox: w / 2 - s * ax - shear * ay, oy: h / 2 - s * ay };
}

// «Усі легенди» (#all) і «На початок» — через коротке затемнення. У сцені init() підміняє стрибок (Lenis) і одразу ставить
// браму в потрібний кадр, щоб після затемнення камера не «доїжджала» згладжуванням.
let jumpTo = null, afterJump = null;
softAnchors({ jump: (y) => (jumpTo ? jumpTo(y) : window.scrollTo({ top: y, behavior: 'instant' })), after: (y) => afterJump?.(y) });
initArchive();

if (root.classList.contains('fx')) init();

function initArchive() {
  const cards = $$('.card[data-status]');
  const filters = $$('.archive__filter');
  if (!cards.length || !filters.length) return;

  const setFilter = (value) => {
    filters.forEach((button) => {
      const active = button.dataset.filter === value;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    cards.forEach((card) => {
      card.hidden = value !== 'all' && (value === 'open' ? card.dataset.status !== 'open' : card.dataset.status === 'open');
    });
    if (root.classList.contains('fx')) requestAnimationFrame(() => ScrollTrigger.refresh());
  };

  filters.forEach((button) => button.addEventListener('click', () => setFilter(button.dataset.filter)));
  // Піни атласу ведуть до карток; повертаємо весь архів перед переходом, якщо користувач лишив фільтр.
  $$('.atlas__pin').forEach((pin) => pin.addEventListener('click', () => setFilter('all')));
}

function init() {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
  grainTexture().catch(() => {});

  const q = new URLSearchParams(location.search);
  const frozen = q.has('shot');
  const p0 = parseFloat(q.get('p'));
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  let lenis = null, wheelGuide = null, resetWheelGuide = null;
  if (fine) {
    // virtualScroll: м'які упори на початку секцій (див. wheelGuide нижче) — жест колеса не перелітає через анонс і секції
    lenis = new Lenis({ lerp: 0.12, wheelMultiplier: 0.96, smoothWheel: true, virtualScroll: (d) => (wheelGuide ? wheelGuide(d) : true) });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.lagSmoothing(0);
  }
  const onRefresh = () => lenis?.resize();
  ScrollTrigger.addEventListener('refresh', onRefresh);

  const gate = $('#gate'), stage = $('.gate__stage', gate), canvas = $('.gate__scene', gate);
  const intro = $('.intro', gate), hint = $('.gate__hint', gate), bar = $('.bar'), dive = $('.dive');
  const feature = $('.feature', gate), fArt = $('.feature__art', feature), fImg = $('.feature__img', feature);
  const fGlow = $('.feature__glow', feature), fText = $('.feature__text', feature);
  const fade = $('.gate__fade', gate), beyond = $('.beyond'), all = $('#all');
  const themeMeta = $('meta[name="theme-color"]');
  const ctx = canvas.getContext('2d', { alpha: false });
  const aperture = new Path2D(APERTURE), door = new Path2D(DOOR.path);
  const holes = q.has('holes'); // перевірка: дірки між шарами фарбуються пурпуровим
  const quality = createQuality({
    showFps: q.has('fps'),
    onChange: () => { measure(); if (visible) paint(flow(cur), performance.now() / 1000); },
  });

  /* ── завантаження: шари панорами й коридор паралельно, щоб отвір не блимав чорним ── */
  const ART = new URL('art/', document.baseURI).href;
  const load = (n) => new Promise((ok, fail) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => ok(im));
    im.onerror = () => fail(new Error(n));
    im.src = `${ART}${n}-1800.webp`;
  });
  let planes = null, corridor = null;               // десктопна панорама
  let mPlanes = null, mHero = null, mTunnel = null;   // вертикальна (телефон)
  let mode = '', loading = {};
  const loadFile = (url) => new Promise((ok, fail) => {
    const im = new Image(); im.decoding = 'async';
    im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => ok(im));
    im.onerror = () => fail(new Error(url)); im.src = url;
  });
  // завантажуємо лише набір для поточної орієнтації; другий — якщо екран повернули
  function ensure(m) {
    if (loading[m]) return;
    if (m === 'd') {
      load('g-corridor').then((im) => {
        corridor = im;
        if (visible && mode === 'd') paint(flow(cur), performance.now() / 1000);
      }).catch(() => {});
      loading.d = Promise.all(PLANES.map((L) => load(L.n).then((img) => ({ ...L, img }))))
        .then((ps) => {
          planes = holes ? ps.slice(1) : ps;
          if (mode === 'd') {
            gate.classList.add('is-live');
            if (visible) paint(flow(cur), performance.now() / 1000);
          }
        })
        .catch(() => { /* лишається нерухома гравюра (img) */ });
    } else {
      load('g-corridor-m').then((im) => {
        mTunnel = im;
        if (visible && mode === 'm') paint(flow(cur), performance.now() / 1000);
      }).catch(() => {});
      loading.m = Promise.all([
        load('g-exterior-m'),
        ...HERO_M.planes.map((L) => loadFile(`${ART}${L.n}.webp`).then((img) => ({ ...L, img }))),
      ]).then(([hero, ...ps]) => {
        mHero = hero; mPlanes = ps;
        if (mode === 'm') {
          gate.classList.add('is-live');
          if (visible) paint(flow(cur), performance.now() / 1000);
        }
      }).catch(() => {});
    }
  }

  /* ── розміри полотна ── */
  let W = 0, H = 0, D = 1;
  function measure() {
    W = stage.clientWidth; H = stage.clientHeight;
    const m = W / Math.max(1, H) <= PORTRAIT ? 'm' : 'd';
    if (m !== mode) {
      mode = m;
      gate.classList.toggle('is-portrait', m === 'm');
      // нерухома гравюра лишається видимою, доки не готовий набір для нової орієнтації
      if (!(m === 'm' ? mHero : planes)) gate.classList.remove('is-live');
      else gate.classList.add('is-live');
      ensure(m);
    }
    const maxDpr = quality.tier === 'low' ? 1.25 : 2;
    D = Math.min(devicePixelRatio || 1, maxDpr, Math.sqrt(3.4e6 / Math.max(1, W * H)));
    canvas.width = Math.max(1, Math.round(W * D));
    canvas.height = Math.max(1, Math.round(H * D));
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
  }
  measure();
  if (frozen) canvas.style.transition = 'none';
  let lastRefreshW = W, refreshTimer = 0;
  const ro = new ResizeObserver(() => {
    const prevMode = mode;
    measure();
    paint(flow(cur), performance.now() / 1000);
    if (Math.abs(W - lastRefreshW) > 2 || mode !== prevMode) {
      lastRefreshW = W;
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => ScrollTrigger.refresh(), 150);
    }
  });
  ro.observe(stage);

  let visible = true;
  const ioVis = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
  ioVis.observe(stage);

  // курсор: шари злегка розходяться (лише миша, лише на початку)
  let mx = 0, my = 0, mxT = 0, myT = 0;
  if (fine) addEventListener('pointermove', (e) => { mxT = e.clientX / innerWidth * 2 - 1; myT = e.clientY / innerHeight * 2 - 1; }, { passive: true });

  // пил у світлі ліхтаря
  const R = rng(11), motes = Array.from({ length: 34 }, () => ({ x: R(), y: R(), s: 0.5 + R() * 1.5, ph: R() * TAU, sp: 0.25 + R() * 0.6, vx: (R() - 0.5) * 0.6 }));

  /* ── коридор (екранні координати) ── */
  function drawCorridor(p, time, f, alpha) {
    const c = ctx;
    // видима частина отвору на екрані (перетин з кадром) — коридор мусить накрити її повністю
    const px = (x, y) => f.s * x + f.shear * y + f.ox, py = (y) => f.s * y + f.oy;
    // межі згладжені й узяті з запасом (smax − k/4 ≤ max, smin + k/4 ≥ min), щоб масштаб коридору змінювався без зламів
    const kb = 0.12 * Math.min(W, H);
    const bl = smax(0, Math.min(px(935, 687), px(935, 558)), kb) - kb / 4, br = smin(W, Math.max(px(1040, 687), px(1040, 558)), kb) + kb / 4;
    const bt = smax(0, py(558), kb) - kb / 4, bb = smin(H, py(687), kb) + kb / 4;
    // коридор глибший за браму, тож росте повільніше за неї (паралакс)
    const push = smooth(PH.push0, PH.push1, p);
    // точка сходу коридору: спершу там, де світло в глибині брами, потім — у центрі кадру; погляд завжди вздовж коридору
    const u = smooth(PH.open0, PH.app1, p);
    const gx = px(GLOW.x, GLOW.y), gy = py(GLOW.y);
    // під анонс на широкому екрані камера трохи повертає ліхтар за предмет (ліва колонка), щоб світло не било в текст
    const turn = W >= 900 || W >= H ? smooth(PH.dark0, PH.ann1, p) : 0;
    const fx = lerp(lerp(gx, W * 0.5, u), W * 0.3, turn), fy = lerp(gy, H * 0.47, u);
    const ix = lerp(VP.x, LANTERN.x, 0.3 * push), iy = lerp(VP.y, LANTERN.y, 0.3 * push);
    // масштаб: глибина (росте повільніше за браму) і стільки, скільки треба, щоб накрити видиму частину отвору
    // БЕЗ зсуву точки сходу — інакше картинка «з'їжджає» і камера дивиться в склепіння
    const need = pmax((fx - bl) / ix, (br - fx) / (AW - ix), (fy - bt) / iy, (bb - fy) / (AH - iy)) * 1.02;
    const depth = 1.4 * smin(130 * f.s, H, 0.25 * H) / AH;
    const cs = pmax(depth, need) * (1 + 0.45 * push);
    const x = fx - ix * cs, y = fy - iy * cs;
    c.globalAlpha = alpha;
    c.drawImage(corridor, x, y, AW * cs, AH * cs);
    lampAndAir(x + LANTERN.x * cs, y + LANTERN.y * cs, 90 * cs, push, p, time, alpha);
  }

  // ліхтар: тепле мерехтливе світло, пил у його промені, віньєтка й затемнення під анонс (екранні координати)
  function lampAndAir(lx, ly, r0, push, p, time, alpha) {
    const c = ctx, fl = flick(time, 1.1);
    const lr = r0 * (0.92 + 0.08 * fl);
    c.globalCompositeOperation = 'lighter';
    let g = c.createRadialGradient(lx, ly, 0, lx, ly, lr);
    g.addColorStop(0, `rgba(255, 214, 150, ${0.42 * fl})`);
    g.addColorStop(0.35, `rgba(232, 169, 69, ${0.16 * fl})`);
    g.addColorStop(1, 'rgba(232, 169, 69, 0)');
    c.fillStyle = g;
    c.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);

    // пил
    const md = smooth(0.52, 0.68, p) * alpha;
    if (md > 0 && quality.tier !== 'low') {
      for (const m of motes) {
        const mx2 = posMod(m.x * W * 1.2 + time * m.vx * 24 - push * W * 0.35 * m.s, W * 1.2) - W * 0.1;
        const my2 = m.y * H + Math.sin(time * m.sp + m.ph) * 14 - push * H * 0.08 * m.s;
        const d = Math.hypot(mx2 - lx, my2 - ly) / Math.max(W, H);
        const a = md * (0.25 + 0.75 * Math.exp(-d * d * 9)) * (0.55 + 0.45 * Math.sin(time * m.sp * 2 + m.ph));
        c.fillStyle = `rgba(255, 226, 176, ${0.5 * a})`;
        c.beginPath(); c.arc(mx2, my2, m.s * 1.3, 0, TAU); c.fill();
      }
    }
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;

    // віньєтка навколо ліхтаря й затемнення під анонс
    const vg = smooth(0.5, 0.7, p) * alpha;
    if (vg > 0) {
      const R2 = Math.hypot(W, H) * 0.75;
      g = c.createRadialGradient(lx, ly, R2 * 0.12, lx, ly, R2);
      g.addColorStop(0, 'rgba(10, 8, 6, 0)');
      g.addColorStop(1, `rgba(10, 8, 6, ${0.78 * vg})`);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    }
    const dk = smooth(PH.dark0, PH.dark1, p) * alpha;
    if (dk > 0) { c.fillStyle = `rgba(11, 10, 9, ${0.62 * dk})`; c.fillRect(0, 0, W, H); }
  }

  /* ── вертикальний тунель: «cover» на весь екран, рух до точки сходу; всередині брами — у тих самих екранних координатах ── */
  function drawTunnelM(p, time, alpha) {
    if (!mTunnel) return;
    const c = ctx, fit = Math.max(W / MW, H / MH), push = smooth(PH.push0, PH.push1, p);
    const x0 = (W - MW * fit) / 2, y0 = (H - MH * fit) / 2;
    const zs = fit * (1 + 0.22 * push);                    // камера йде коридором — масштаб навколо точки сходу
    const x = x0 + M_VP.x * fit - M_VP.x * zs, y = y0 + M_VP.y * fit - M_VP.y * zs;
    c.globalAlpha = alpha;
    c.drawImage(mTunnel, x, y, MW * zs, MH * zs);
    lampAndAir(x + M_LANTERN.x * zs, y + M_LANTERN.y * zs, 150 * zs, push, p, time, alpha);
  }

  /* ── вертикальний кадр (телефон) ── */
  function paintM(p, time) {
    const c = ctx, f = frameM(W, H, p);
    c.setTransform(D, 0, 0, D, 0, 0);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    if (f.a >= 1) { c.fillStyle = '#100d0a'; c.fillRect(0, 0, W, H); drawTunnelM(p, time, 1); return; }
    c.fillStyle = PARCH; c.fillRect(0, 0, W, H);
    c.setTransform(D * f.s, 0, D * f.shear, D * f.s, D * f.ox, D * f.oy);
    // на початку руху шари злегка розходяться від брами (глибина), потім знову складаються в одну гравюру
    const sep = smooth(0, 0.16, f.a) * (1 - smooth(0.24, 0.445, f.a));
    if (sep > 0.001) {
      for (const L of mPlanes) {
        const k = 1 + L.depth * sep;
        c.drawImage(L.img, L.x * k - sep * L.depth * DOOR.x, L.y * k - sep * L.depth * MH, L.w * k, L.h * k);
      }
    } else c.drawImage(mHero, 0, 0, MW, MH);
    const open = smooth(0.45, 0.81, f.a), fl = flick(time, 0.9);
    c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(M_GLOW.x, M_GLOW.y, 0, M_GLOW.x, M_GLOW.y, 40);
    g.addColorStop(0, `rgba(255, 205, 130, ${0.38 * fl * (1 - open)})`);
    g.addColorStop(1, 'rgba(232, 169, 69, 0)');
    c.fillStyle = g; c.fillRect(M_GLOW.x - 40, M_GLOW.y - 40, 80, 80);
    c.globalCompositeOperation = 'source-over';
    const shade = 0.16 * smooth(0.62, 1, f.a);
    if (shade > 0) { c.fillStyle = `rgba(24, 18, 13, ${shade})`; c.fillRect(-MW, -MH, MW * 3, MH * 3); }
    if (open > 0) {
      c.save();
      c.clip(door);
      c.setTransform(D, 0, 0, D, 0, 0);
      c.fillStyle = `rgba(16, 13, 10, ${open})`; c.fillRect(0, 0, W, H);
      drawTunnelM(p, time, open);
      c.restore();
      const rim = open * (1 - smooth(0.8, 1, f.a));
      if (rim > 0) { c.strokeStyle = `rgba(26, 20, 15, ${0.6 * rim})`; c.lineWidth = 3; c.stroke(door); }
    }
  }

  /* ── кадр полотна ── */
  function paint(p, time) {
    if (mode === 'm') { if (mHero && mPlanes && W) paintM(p, time); return; }
    if (!planes || !W) return;
    const c = ctx, f = frame(W, H, p);
    c.setTransform(D, 0, 0, D, 0, 0);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    if (p >= PH.app1) { // уже всередині брами
      c.fillStyle = '#100d0a'; c.fillRect(0, 0, W, H);
      if (corridor) drawCorridor(p, time, f, 1);
      return;
    }
    c.fillStyle = holes ? '#f0f' : PARCH; c.fillRect(0, 0, W, H);
    c.setTransform(D * f.s, 0, D * f.shear, D * f.s, D * f.ox, D * f.oy);
    const rel = f.s / f.s0, calm = 1 - smooth(0, 0.12, p);
    for (const L of planes) {
      const r = Math.pow(rel, L.g - 1);
      let dx = mx * L.m * calm;
      const dy = my * L.m * 0.4 * calm;
      if (L.drift) dx += Math.sin(TAU * time / 48) * 5; // серпанок повільно дихає
      c.save();
      c.translate(L.a.x + dx, L.a.y + dy); c.scale(r, r); c.translate(-L.a.x, -L.a.y);
      c.drawImage(L.img, L.x, L.y, L.w, L.h);
      c.restore();
    }
    // світло в глибині брами кличе всередину
    const open = smooth(PH.open0, PH.open1, p), fl = flick(time, 0.9);
    c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(GLOW.x, GLOW.y, 0, GLOW.x, GLOW.y, 30);
    g.addColorStop(0, `rgba(255, 205, 130, ${0.38 * fl * (1 - open)})`);
    g.addColorStop(1, 'rgba(232, 169, 69, 0)');
    c.fillStyle = g; c.fillRect(GLOW.x - 30, GLOW.y - 30, 60, 60);
    c.globalCompositeOperation = 'source-over';
    // фасад темнішає, коли підходимо впритул
    const shade = 0.16 * smooth(0.4, PH.app1, p);
    if (shade > 0) { c.fillStyle = `rgba(24, 18, 13, ${shade})`; c.fillRect(-AW, -AH, AW * 3, AH * 3); }
    if (open > 0) {
      c.save();
      c.clip(aperture);
      c.setTransform(D, 0, 0, D, 0, 0);
      c.fillStyle = `rgba(16, 13, 10, ${open})`; c.fillRect(0, 0, W, H);
      if (corridor) drawCorridor(p, time, f, open);
      c.restore();
      const rim = open * (1 - smooth(0.52, PH.app1, p));
      if (rim > 0) { c.strokeStyle = `rgba(26, 20, 15, ${0.6 * rim})`; c.lineWidth = 2.4; c.stroke(aperture); }
    }
  }

  /* ── прогрів зображень каталогу та передзавантаження історії ── */
  const warmed = new WeakSet();
  const warmImages = (el) => {
    if (!el || warmed.has(el)) return;
    warmed.add(el);
    $$('img', el).forEach((im) => { im.loading = 'eager'; im.decode?.().catch(() => {}); });
  };
  const prefetched = new Set();
  const prefetchHref = (href) => {
    if (!href || prefetched.has(href)) return;
    prefetched.add(href);
    const l = document.createElement('link');
    l.rel = 'prefetch';
    l.as = 'document';
    l.href = href;
    document.head.append(l);
  };
  if (location.hash === '#all') { warmImages(beyond); warmImages(all); }
  $$('a[href="#all"]').forEach((a) => {
    const warmAll = () => { warmImages(beyond); warmImages(all); };
    a.addEventListener('pointerenter', warmAll, { passive: true });
    a.addEventListener('focus', warmAll, { passive: true });
    a.addEventListener('click', warmAll, { passive: true });
  });

  /* ── прогрес прокрутки → згладжений «кадр» ── */
  let target = 0, cur = 0;
  let auto = null, autoActive = false, settleTimer = 0;
  let touching = false, pointerDown = false;
  let prevScrollY = scrollY, lastDir = 1;
  let userHasScrolled = !(p0 >= 0);

  const st = ScrollTrigger.create({ trigger: gate, start: 'top top', end: 'bottom bottom', onUpdate: (s) => (target = s.progress) });
  const stopAuto = () => {
    clearTimeout(settleTimer);
    if (auto) { auto.kill(); auto = null; }
    if (autoActive) {
      autoActive = false;
      if (lenis) lenis.scrollTo(lenis.scroll, { immediate: true, force: true });
      resetWheelGuide?.();
    }
  };
  jumpTo = (y) => {
    stopAuto();
    if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
    else window.scrollTo({ top: y, behavior: 'instant' });
    prevScrollY = y;
  };
  afterJump = () => {
    stopAuto();
    resetWheelGuide?.();
    ScrollTrigger.update();
    target = cur = st.progress;
    prevScrollY = lenis ? lenis.scroll : scrollY;
    warmImages(beyond);
    warmImages(all);
  };

  let lastDark = null, lastRenderedCur = -1, catalogWarmed = false;
  function render(p, time) {
    if (visible) paint(p, time);
    if (!visible && Math.abs(cur - lastRenderedCur) < 1e-5) return;
    lastRenderedCur = cur;

    gate.style.setProperty('--portal', String(smooth(0, 0.15, p)));
    const io = 1 - smooth(0.01, PH.intro1, p);
    intro.style.opacity = String(io);
    intro.style.transform = `translate3d(0, ${-smooth(0, 0.25, p) * H * 0.14}px, 0)`;
    intro.inert = io < 0.3;
    hint.style.opacity = String(io);
    hint.inert = io < 0.3;

    const a = smooth(PH.ann0, PH.ann1, p);
    feature.style.visibility = a > 0.001 ? 'visible' : 'hidden';
    feature.inert = a < 0.6;
    const rev = smooth(PH.ann0, PH.ann0 + 0.11, p);
    fImg.style.clipPath = `inset(0% 0% ${(100 * (1 - rev)).toFixed(2)}% 0%)`;
    fImg.style.opacity = String(smooth(PH.ann0, PH.ann0 + 0.06, p));
    fImg.style.transform = `translate3d(0, ${((1 - rev) * 14).toFixed(1)}px, 0) scale(${(0.96 + 0.04 * rev).toFixed(4)})`;
    fGlow.style.opacity = String(smooth(PH.ann0 - 0.02, PH.ann0 + 0.07, p) * flick(time, 1.2));
    const tx = smooth(PH.ann0 + 0.05, PH.ann1, p);
    fText.style.opacity = String(tx);
    fText.style.transform = `translate3d(0, ${(1 - tx) * 26}px, 0)`;
    fade.style.opacity = String(smooth(0.9, 1, p));

    const dark = p > PH.bar;
    if (dark !== lastDark) {
      lastDark = dark;
      bar.classList.toggle('is-dark', dark);
      if (themeMeta) themeMeta.content = dark ? '#0C1214' : '#E6D4BB';
    }
    if (p > 0.55 && !catalogWarmed) {
      catalogWarmed = true;
      warmImages(beyond);
      warmImages(all);
    }
  }

  // ?p=0.4 — відкрити сцену одразу на певному прогресі; &shot — заморозити кадр (headless-знімки)
  if (p0 >= 0) {
    target = cur = clamp(p0);
    if (frozen) { st.disable(false); window.__p = (v) => (target = cur = clamp(v)); }
    else jumpTo(st.start + cur * (st.end - st.start));
  } else restoreScroll();

  // Перезавантаження / «Назад»: браузер сам повертав прокрутку — і посеред сцени брами це півдороги анімації.
  // Тому відновлюємо самі: поза сценою — те саме місце; у сцені — з початку, а якщо анонс уже почався — на її кінці.
  // Звичайний перехід (зокрема на ./#all) нічого не відновлює — якір працює як завжди.
  function restoreScroll() {
    const key = 'scroll:' + location.pathname;
    const nav = performance.getEntriesByType?.('navigation')[0]?.type;
    let y = NaN;
    try {
      if (nav === 'reload' || nav === 'back_forward') y = parseFloat(sessionStorage.getItem(key));
      addEventListener('pagehide', () => { try { sessionStorage.setItem(key, String(scrollY)); } catch {} });
    } catch {}
    if (!(y > 0)) { if (nav === 'reload' && !location.hash) jumpTo(0); return; }
    if (y < st.end) {
      const p = (y - st.start) / (st.end - st.start);
      y = flow(p) >= PH.ann0 ? st.end : 0;
      target = cur = y ? 1 : 0; // одразу потрібний кадр, без «перемотки» від нуля
    }
    jumpTo(y);
  }

  const tau = fine ? 65 : 95;
  const tickerFn = (time, dt) => {
    if (document.hidden) return;
    if (lenis) lenis.raf(time * 1000);
    // прогрес читаємо щокадру з ScrollTrigger (а не лише з onUpdate): після перезавантаження посеред сторінки
    // чи програмного стрибка сцена одразу стає в правильний кадр
    if (!frozen) target = st.progress;
    const d = Math.min(Math.max(dt || 16, 4), 100);
    quality.sample(d, Math.abs(target - cur) > 1e-4);
    // згладжування за часом, а не за кадром: однаково м'яко на 60, 120 Гц і при просіданні кадрів
    cur += (target - cur) * (1 - Math.exp(-d / tau));
    if (Math.abs(target - cur) < 1e-5) cur = target;
    const km = 1 - Math.exp(-d / 270); // те саме м'яке слідування курсора на будь-якій частоті кадрів
    mx += (mxT - mx) * km; my += (myT - my) * km;
    render(flow(cur), time);
  };
  gsap.ticker.add(tickerFn);

  /* ── доведення брами до цілого кадру: читач ніколи не застрягає посеред порожнього коридору ── */
  function glideTo(destY, duration, { easing, onComplete } = {}) {
    stopAuto();
    autoActive = true;
    resetWheelGuide?.();
    if (lenis) {
      lenis.scrollTo(destY, {
        duration,
        easing: easing || ((t) => 1 - Math.pow(1 - t, 3)),
        lock: false,
        onComplete: () => {
          if (!autoActive) return;
          autoActive = false;
          prevScrollY = lenis.scroll;
          resetWheelGuide?.();
          onComplete?.();
        },
      });
    } else {
      const o = { v: scrollY };
      auto = gsap.to(o, {
        v: destY,
        duration,
        ease: 'power3.out',
        onUpdate: () => window.scrollTo(0, o.v),
        onComplete: () => {
          auto = null;
          autoActive = false;
          prevScrollY = scrollY;
          onComplete?.();
        },
      });
    }
  }

  function scheduleSettle(delay = 280) {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(trySettle, delay);
  }

  function trySettle() {
    if (frozen || autoActive || touching || pointerDown || document.hidden || !userHasScrolled) return;
    if (lenis && Math.abs(lenis.velocity) > 0.35) { scheduleSettle(160); return; }
    const y = lenis ? lenis.scroll : scrollY;
    const span = st.end - st.start;
    if (span <= 0) return;
    const p = (y - st.start) / span;
    if (p <= 0.025 || p >= 0.975) return;
    const destP = lastDir >= 0 ? (p >= 0.12 ? 1 : 0) : (p <= 0.88 ? 0 : 1);
    const destY = destP === 1 ? st.end : st.start;
    const duration = clamp(0.55 + Math.abs(destP - p) * 1.15, 0.55, 1.55);
    glideTo(destY, duration);
  }

  const onTouchStart = () => { touching = true; userHasScrolled = true; stopAuto(); };
  const onTouchEnd = () => { touching = false; scheduleSettle(260); };
  const onPointerDown = () => { pointerDown = true; if (autoActive) stopAuto(); };
  const onPointerUp = () => { pointerDown = false; if (userHasScrolled) scheduleSettle(260); };
  const onWheel = () => { userHasScrolled = true; if (autoActive) stopAuto(); };
  const navKeys = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'Spacebar', 'Home', 'End']);
  const onKeyDown = (e) => {
    if (!navKeys.has(e.key)) return;
    userHasScrolled = true;
    stopAuto();
    scheduleSettle(320);
  };
  const onScrollMove = () => {
    const y = lenis ? lenis.scroll : scrollY;
    if (Math.abs(y - prevScrollY) > 1.5) {
      lastDir = y > prevScrollY ? 1 : -1;
      prevScrollY = y;
    }
    if (!autoActive && userHasScrolled) scheduleSettle(280);
  };
  const onScrollEnd = () => { if (!autoActive && userHasScrolled) scheduleSettle(80); };

  addEventListener('touchstart', onTouchStart, { passive: true });
  addEventListener('touchend', onTouchEnd, { passive: true });
  addEventListener('touchcancel', onTouchEnd, { passive: true });
  addEventListener('pointerdown', onPointerDown, { passive: true });
  addEventListener('pointerup', onPointerUp, { passive: true });
  addEventListener('pointercancel', onPointerUp, { passive: true });
  addEventListener('wheel', onWheel, { passive: true });
  addEventListener('keydown', onKeyDown, { passive: true });
  lenis?.on('scroll', onScrollMove);
  addEventListener('scroll', onScrollMove, { passive: true });
  addEventListener('scrollend', onScrollEnd, { passive: true });

  /* ── підказка «Гортайте, щоб увійти» (клік / клавіатура): камера сама проходить браму до анонсу ── */
  $$('[data-descend]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    glideTo(st.end, 2.2, {
      easing: (t) => 1 - Math.pow(1 - t, 2.4),
      onComplete: () => $('.feature__cta', feature)?.focus({ preventScroll: true }),
    });
  }));

  /* ── «Влетіти» в історію: коло паперу розкривається з предмета, потім перехід ── */
  $$('[data-dive]').forEach((a) => {
    a.addEventListener('pointerenter', () => prefetchHref(a.href), { passive: true, once: true });
    a.addEventListener('touchstart', () => prefetchHref(a.href), { passive: true, once: true });
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      stopAuto();
      const src = a.closest('.feature') ? fArt : ($('.card__art', a) || a);
      const r = src.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      gsap.fromTo(dive, { clipPath: `circle(0px at ${cx}px ${cy}px)` },
        { clipPath: `circle(${Math.hypot(innerWidth, innerHeight) * 1.05}px at ${cx}px ${cy}px)`, duration: 0.95, ease: 'power2.inOut', onComplete: () => (location.href = a.href) });
    });
  });
  // повернення «назад» з історії: прибрати коло
  addEventListener('pageshow', () => gsap.set(dive, { clipPath: 'circle(0px at 50% 50%)' }));

  /* ── після брами: легкий наїзд камери на «Наступну легенду» й каталог (лише transform, за прокруткою) ── */
  const ctxGsap = gsap.context(() => {
    const scrub = fine ? 0.16 : 0.32;
    const soft = { ease: 'none', immediateRender: false };
    const pass = { trigger: beyond, start: 'top bottom', end: 'bottom top', scrub, fastScrollEnd: true };
    gsap.fromTo($('.beyond__img', beyond), { scale: 1.12, yPercent: 4 }, { scale: 1, yPercent: -2, ...soft, scrollTrigger: pass });
    gsap.fromTo($('.beyond__text', beyond), { y: 36 }, { y: -12, ...soft, scrollTrigger: { ...pass } });
    // заголовок і картки підпливають та трохи «наближаються» по черзі; вміст видно від початку (нічого не ховаємо)
    [...$$('.all__h, .card', all), $('.next')].forEach((el, i) => {
      gsap.fromTo(el, { y: 40, scale: 0.94 }, {
        y: 0, scale: 1, ...soft,
        scrollTrigger: { trigger: el, start: `top ${100 - Math.min(i, 5) * 2}%`, end: 'top 62%', scrub, fastScrollEnd: true },
      });
    });
  });

  /* ── м'які упори (миша/тачпад). Прокрутка вільна: дрібні рухи, часткова прокрутка, читання секцій, вищих за екран.
        Але один жест — разом з інерцією тачпада — не перелітає через початок секції (анонс, «Наступна легенда», «Усі легенди»):
        ціль прокрутки обрізається рівно по упору, Lenis плавно доводить сторінку туди, а решта подій цього жесту гаситься.
        Наступний жест (після паузи GAP або в інший бік) рушає далі. Дотик — звичайна прокрутка з автодоведенням у брамі. ── */
  if (lenis) {
    const pageY = (el) => el.getBoundingClientRect().top + lenis.scroll;
    const stops = () => {
      const b = beyond.getBoundingClientRect();
      return [
        st.end,                                                        // фінальний кадр брами з анонсом
        lenis.scroll + b.top + Math.min(0, (b.height - innerHeight) / 2), // «Наступна легенда» по центру кадру (або від верху, якщо вища за екран)
        pageY(all),                                                    // «Усі легенди» на весь екран
      ].map((v) => Math.min(lenis.limit, v));
    };
    const GAP = 220; // мс без подій колеса — це вже новий жест
    let last = 0, held = 0, origin = 0; // held: напрямок жесту, що вперся в упор (1 вниз, -1 вгору), 0 — вільний
    resetWheelGuide = () => { held = 0; origin = lenis.scroll; };
    const swallow = (d) => { if (d.event?.cancelable) d.event.preventDefault(); return false; }; // інакше браузер прокрутить сам повз Lenis
    wheelGuide = (d) => {
      if (autoActive) stopAuto();
      const dy = d.deltaY, now = performance.now();
      if (!dy || d.event?.type?.includes('touch')) return true;
      if (now - last > GAP || (held && Math.sign(dy) !== held)) { held = 0; origin = lenis.targetScroll; }
      last = now;
      if (held) return swallow(d);
      const to = lenis.targetScroll + dy, pts = stops();
      const stop = dy > 0
        ? pts.find((v) => v > origin + 4 && v < to)
        : [...pts].reverse().find((v) => v < origin - 4 && v > to);
      if (stop === undefined) return true;
      held = Math.sign(dy);
      const rest = stop - lenis.targetScroll;
      if (Math.abs(rest) < 0.5) return swallow(d);
      d.deltaY = rest; // Lenis читає deltaY уже після цього хука
      return true;
    };
  }

  /* ── реакція на увімкнення prefers-reduced-motion наживо ── */
  watchReducedMotion((reduced) => {
    if (!reduced) return;
    stopAuto();
    clearTimeout(refreshTimer);
    ro.disconnect();
    ioVis.disconnect();
    st.kill();
    ctxGsap.revert();
    gsap.ticker.remove(tickerFn);
    ScrollTrigger.removeEventListener('refresh', onRefresh);
    lenis?.destroy();
    lenis = null;
    quality.destroy();
    [
      ['touchstart', onTouchStart], ['touchend', onTouchEnd], ['touchcancel', onTouchEnd],
      ['pointerdown', onPointerDown], ['pointerup', onPointerUp], ['pointercancel', onPointerUp],
      ['wheel', onWheel], ['keydown', onKeyDown], ['scroll', onScrollMove], ['scrollend', onScrollEnd],
    ].forEach(([ev, fn]) => removeEventListener(ev, fn));
    [intro, hint, feature, fImg, fGlow, fText, fade].forEach((el) => el?.removeAttribute('style'));
    [intro, hint, feature].forEach((el) => { if (el) el.inert = false; });
    bar.classList.remove('is-dark');
    if (themeMeta) themeMeta.content = '#E6D4BB';
    root.classList.remove('fx');
  });
}
