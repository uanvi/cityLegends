import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource/cormorant-garamond/cyrillic-500.css';
import '@fontsource/cormorant-garamond/cyrillic-500-italic.css';
import '@fontsource/cormorant-sc/latin-500.css';
import '@fontsource/cormorant-sc/cyrillic-500.css';
import 'lenis/dist/lenis.css';
import './home.css';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import HERO_LAYERS from './hero-layers.json'; // прямокутники чистих вирізок у полотні (scripts/hero-compose.py)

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

if (root.classList.contains('fx')) init();

function init() {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  let lenis = null, wheelGuide = null;
  if (fine) {
    // virtualScroll: м'які упори на початку секцій (див. wheelGuide нижче) — жест колеса не перелітає через анонс і секції
    lenis = new Lenis({ lerp: 0.1, smoothWheel: true, virtualScroll: (d) => (wheelGuide ? wheelGuide(d) : true) });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  const q = new URLSearchParams(location.search);
  const gate = $('#gate'), stage = $('.gate__stage', gate), canvas = $('.gate__scene', gate);
  const intro = $('.intro', gate), hint = $('.gate__hint', gate), bar = $('.bar'), dive = $('.dive');
  const feature = $('.feature', gate), fArt = $('.feature__art', feature), fImg = $('.feature__img', feature);
  const fGlow = $('.feature__glow', feature), fText = $('.feature__text', feature);
  const fade = $('.gate__fade', gate);
  const ctx = canvas.getContext('2d', { alpha: false });
  const aperture = new Path2D(APERTURE);
  const holes = q.has('holes'); // перевірка: дірки між шарами фарбуються пурпуровим

  /* ── завантаження: спершу шари панорами, потім фасад і коридор ── */
  const ART = new URL('art/', document.baseURI).href;
  const load = (n) => new Promise((ok, fail) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => ok(im));
    im.onerror = () => fail(new Error(n));
    im.src = `${ART}${n}-1800.webp`;
  });
  let planes = null, corridor = null;
  Promise.all(PLANES.map((L) => load(L.n).then((img) => ({ ...L, img }))))
    .then((ps) => {
      planes = holes ? ps.slice(1) : ps;
      gate.classList.add('is-live');
      load('g-corridor').then((im) => (corridor = im)).catch(() => {});
    })
    .catch(() => { /* лишається нерухома гравюра (img) */ });

  /* ── розміри полотна ── */
  let W = 0, H = 0, D = 1;
  function measure() {
    W = stage.clientWidth; H = stage.clientHeight;
    D = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.4e6 / Math.max(1, W * H)));
    canvas.width = Math.max(1, Math.round(W * D));
    canvas.height = Math.max(1, Math.round(H * D));
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
  }
  measure();
  if (q.has('shot')) canvas.style.transition = 'none';
  new ResizeObserver(() => { measure(); paint(flow(cur), performance.now() / 1000); }).observe(stage);

  let visible = true;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(stage);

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

    // ліхтар: тепле мерехтливе світло
    const lx = x + LANTERN.x * cs, ly = y + LANTERN.y * cs, fl = flick(time, 1.1);
    const lr = 90 * cs * (0.92 + 0.08 * fl);
    c.globalCompositeOperation = 'lighter';
    let g = c.createRadialGradient(lx, ly, 0, lx, ly, lr);
    g.addColorStop(0, `rgba(255, 214, 150, ${0.42 * fl})`);
    g.addColorStop(0.35, `rgba(232, 169, 69, ${0.16 * fl})`);
    g.addColorStop(1, 'rgba(232, 169, 69, 0)');
    c.fillStyle = g;
    c.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);

    // пил
    const md = smooth(0.52, 0.68, p) * alpha;
    if (md > 0) {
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

  /* ── кадр полотна ── */
  function paint(p, time) {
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

  /* ── прогрес прокрутки → згладжений «кадр» ── */
  let target = 0, cur = 0;
  const st = ScrollTrigger.create({ trigger: gate, start: 'top top', end: 'bottom bottom', onUpdate: (s) => (target = s.progress) });

  function render(p, time) {
    if (visible) paint(p, time);
    const io = 1 - smooth(0.01, PH.intro1, p);
    intro.style.opacity = String(io);
    intro.style.transform = `translate3d(0, ${-smooth(0, 0.25, p) * H * 0.14}px, 0)`;
    intro.inert = io < 0.3;
    hint.style.opacity = String(io);
    hint.inert = io < 0.3;

    const a = smooth(PH.ann0, PH.ann1, p);
    feature.style.visibility = a > 0.001 ? 'visible' : 'hidden';
    feature.inert = a < 0.6;
    fImg.style.setProperty('--r', (118 * smooth(PH.ann0, PH.ann0 + 0.11, p)).toFixed(1));
    fGlow.style.opacity = String(smooth(PH.ann0 - 0.02, PH.ann0 + 0.07, p) * flick(time, 1.2));
    const tx = smooth(PH.ann0 + 0.05, PH.ann1, p);
    fText.style.opacity = String(tx);
    fText.style.transform = `translate3d(0, ${(1 - tx) * 26}px, 0)`;
    fade.style.opacity = String(smooth(0.9, 1, p));
    bar.classList.toggle('is-dark', p > PH.bar);
  }

  // ?p=0.4 — відкрити сцену одразу на певному прогресі; &shot — заморозити кадр (headless-знімки)
  const p0 = parseFloat(q.get('p'));
  if (p0 >= 0) {
    target = cur = clamp(p0);
    if (q.has('shot')) { st.disable(false); window.__p = (v) => (target = cur = clamp(v)); }
    else scrollTo(0, st.start + cur * (st.end - st.start));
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
    if (!(y > 0)) { if (nav === 'reload' && !location.hash) scrollTo(0, 0); return; }
    if (y < st.end) {
      const p = (y - st.start) / (st.end - st.start);
      y = flow(p) >= PH.ann0 ? st.end : 0;
      target = cur = y ? 1 : 0; // одразу потрібний кадр, без «перемотки» від нуля
    }
    scrollTo(0, y);
  }

  const frozen = q.has('shot');
  gsap.ticker.add((time, dt) => {
    // прогрес читаємо щокадру з ScrollTrigger (а не лише з onUpdate): після перезавантаження посеред сторінки
    // чи програмного стрибка сцена одразу стає в правильний кадр
    if (!frozen) target = st.progress;
    // згладжування за часом, а не за кадром: однаково м'яко на 60, 120 Гц і при просіданні кадрів (τ ≈ 130 мс)
    cur += (target - cur) * (1 - Math.exp(-Math.min(dt, 100) / 130));
    if (Math.abs(target - cur) < 1e-5) cur = target;
    const km = 1 - Math.exp(-Math.min(dt, 100) / 270); // те саме м'яке слідування курсора на будь-якій частоті кадрів
    mx += (mxT - mx) * km; my += (myT - my) * km;
    render(flow(cur), time);
  });

  /* ── підказка «Гортайте, щоб увійти» (клік / клавіатура): камера сама проходить браму до анонсу ── */
  let auto = null;
  const stopAuto = () => { if (auto) { auto.kill(); auto = null; } };
  ['wheel', 'touchstart', 'keydown'].forEach((ev) => addEventListener(ev, stopAuto, { passive: true }));
  $$('[data-descend]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    const y = st.end;
    // плавність «одразу рушає — гальмує на анонсі» (квадратична out): початок сцени й так повільний (наближення
    // стартує м'яко), тож розгін із місця давав секунду нерухомості, а потім ривок крізь браму
    if (lenis) lenis.scrollTo(y, { duration: 4.4, easing: (t) => 1 - (1 - t) * (1 - t) });
    else {
      stopAuto();
      const o = { v: scrollY };
      auto = gsap.to(o, { v: y, duration: 4.4, ease: 'power1.out', onUpdate: () => scrollTo(0, o.v), onComplete: () => (auto = null) });
    }
    setTimeout(() => { if (cur > 0.95) $('.feature__cta', feature).focus({ preventScroll: true }); }, 4600);
  }));

  /* ── «Влетіти» в історію: коло паперу розкривається з предмета, потім перехід ── */
  $$('[data-dive]').forEach((a) => a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    const src = a.closest('.feature') ? fArt : ($('.card__art', a) || a);
    const r = src.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    gsap.fromTo(dive, { clipPath: `circle(0px at ${cx}px ${cy}px)` },
      { clipPath: `circle(${Math.hypot(innerWidth, innerHeight) * 1.05}px at ${cx}px ${cy}px)`, duration: 0.95, ease: 'power2.inOut', onComplete: () => (location.href = a.href) });
  }));
  // повернення «назад» з історії: прибрати коло
  addEventListener('pageshow', () => gsap.set(dive, { clipPath: 'circle(0px at 50% 50%)' }));

  /* ── після брами: легкий наїзд камери на «Наступну легенду» й каталог (лише transform, за прокруткою) ── */
  const beyond = $('.beyond'), all = $('#all');
  const soft = { ease: 'none', immediateRender: false };
  const pass = { trigger: beyond, start: 'top bottom', end: 'bottom top', scrub: 0.8 };
  gsap.fromTo($('.beyond__img', beyond), { scale: 1.12, yPercent: 4 }, { scale: 1, yPercent: -2, ...soft, scrollTrigger: pass });
  gsap.fromTo($('.beyond__text', beyond), { y: 36 }, { y: -12, ...soft, scrollTrigger: { ...pass } });
  // заголовок і картки підпливають та трохи «наближаються» по черзі; вміст видно від початку (нічого не ховаємо)
  [...$$('.all__h, .card', all), $('.next')].forEach((el, i) => {
    gsap.fromTo(el, { y: 40, scale: 0.94 }, {
      y: 0, scale: 1, ...soft,
      scrollTrigger: { trigger: el, start: `top ${100 - Math.min(i, 5) * 2}%`, end: 'top 62%', scrub: 0.8 },
    });
  });

  /* ── м'які упори (миша/тачпад). Прокрутка вільна: дрібні рухи, часткова прокрутка, читання секцій, вищих за екран.
        Але один жест — разом з інерцією тачпада — не перелітає через початок секції (анонс, «Наступна легенда», «Усі легенди»):
        ціль прокрутки обрізається рівно по упору, Lenis плавно доводить сторінку туди, а решта подій цього жесту гаситься.
        Наступний жест (після паузи GAP або в інший бік) рушає далі. Дотик — звичайна прокрутка з CSS scroll-snap (home.css). ── */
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
    const swallow = (d) => { if (d.event?.cancelable) d.event.preventDefault(); return false; }; // інакше браузер прокрутить сам повз Lenis
    wheelGuide = (d) => {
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
}
