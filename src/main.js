import '@fontsource/cormorant-garamond/latin-400.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-400-italic.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource/cormorant-garamond/cyrillic-400.css';
import '@fontsource/cormorant-garamond/cyrillic-500.css';
import '@fontsource/cormorant-garamond/cyrillic-400-italic.css';
import '@fontsource/cormorant-garamond/cyrillic-500-italic.css';
import '@fontsource/cormorant-sc/latin-500.css';
import '@fontsource/cormorant-sc/cyrillic-500.css';
import 'lenis/dist/lenis.css';
import './style.css';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { softAnchors } from './anchors.js';

window.__scene = true; // модуль запустився — запобіжник у <head> лишає сцену ввімкненою

const root = document.documentElement;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const TAU = Math.PI * 2;

// «На початок» та інші якорі — через коротке затемнення (з Lenis — його миттєвим стрибком, щоб не було відкату)
let lenis = null;
softAnchors({ jump: (y) => (lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : window.scrollTo({ top: y, behavior: 'instant' })), after: () => ScrollTrigger.update() });

// Без .fx (reduced-motion або без JS) сторінка — звичайна стаття: нічого не чіпаємо.
if (root.classList.contains('fx')) init();

function init() {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
  root.classList.add('ready');

  /* ───── плавна прокрутка лише для миші ───── */
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  /* ───── допоміжне ───── */
  const animators = [];
  // Безперервна анімація (сума синусів від часу), активна лише поки секція в кадрі.
  function animator(el, fn) {
    const a = { on: false, fn };
    animators.push(a);
    ScrollTrigger.create({
      trigger: el, start: 'top bottom', end: 'bottom top',
      onToggle: (s) => { a.on = s.isActive; el.classList.toggle('on', a.on); },
    });
    return a;
  }
  gsap.ticker.add((time) => { for (const a of animators) if (a.on) a.fn(time); });

  const pinTL = (sec, scrub = 0.6) => gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: sec, start: 'top top', end: 'bottom bottom', scrub, invalidateOnRefresh: true },
  });
  const end = (tl, len = 100) => tl.set({}, {}, len); // довжина = 100 умовних одиниць
  // Текстовий «удар»: зʼявляється на a, зникає на b. visible — уже видимий на старті.
  function beat(tl, el, a, b, { f = 4, hold = false, visible = false } = {}) {
    if (!visible) tl.fromTo(el, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: f, ease: 'power1.out' }, a);
    else gsap.set(el, { opacity: 1 });
    if (!hold) tl.to(el, { opacity: 0, y: -26, duration: f, ease: 'power1.in' }, b - f);
  }
  const flick = (t, k = 1) =>
    0.84 + 0.07 * Math.sin(t * 7.3 * k) + 0.05 * Math.sin(t * 12.9 * k + 1.7) + 0.03 * Math.sin(t * 23.1 * k + 0.4);
  const wide = () => innerWidth >= 900;

  gsap.set($('.stage .beat'), { opacity: 0 });

  // Коробка, що точно збігається з відрендереним зображенням (cover + object-position), щоб лампи лягали на полум'я.
  const fits = [];
  function fitBox(box, stage, aspect, px, py) {
    fits.push(() => {
      const W = stage.clientWidth, Hh = stage.clientHeight;
      let cx = 0, cw = W;
      if (W / Hh > 1) { cw = (Hh * 2) / 3; cx = W - W * 0.07 - cw; } // широкий екран: панель справа
      const rh = Math.max(Hh, cw / aspect), rw = rh * aspect;
      Object.assign(box.style, { width: rw + 'px', height: rh + 'px', left: cx + (cw - rw) * px + 'px', top: (Hh - rh) * py + 'px' });
    });
  }
  ScrollTrigger.addEventListener('refreshInit', () => fits.forEach((f) => f()));
  const breath = (t) => Math.sin(t * 0.9) * 0.5 + Math.sin(t * 0.37 + 1.3) * 0.5; // -1…1, повільно
  // Морський тон: opacity = рівень × «дихання», на кожному змішуваному елементі окремо.
  function seaDrive(sec, level) {
    const tint = $$('.sea-tint', sec), shim = $$('.sea-shimmer', sec);
    animator(sec, (t) => {
      const b = breath(t), L = level();
      tint.forEach((e) => (e.style.opacity = String(L * (0.5 + 0.05 * b))));
      shim.forEach((e) => { e.style.opacity = String(L * (0.55 + 0.25 * b)); e.style.transform = `translate3d(${b * 2.5}%, ${Math.sin(t * 0.6) * 1.2}%, 0)`; });
    });
  }
  // Тепле світло лампи: opacity = рівень × мерехтіння (сума синусів).
  function lampDrive(sec, level) {
    const ls = $$('[data-lamp]', sec);
    animator(sec, (t) => { const L = level(); ls.forEach((e, i) => (e.style.opacity = String(L * flick(t, 1 + (i % 3) * 0.3 + Math.floor(i / 3) * 0.17)))); });
  }

  /* ───── S0 · титул ───── */
  {
    const hero = $('.hero');
    const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
    tl.to('.hero__img', { yPercent: 14, scale: 1.06 }, 0)
      .to('.hero__title', { y: () => -innerHeight * 0.22, opacity: 0.0 }, 0)
      .to('.hero__hint', { opacity: 0, duration: 0.2 }, 0)
      .to('.hero__line', { opacity: 0, duration: 0.2 }, 0);
  }

  /* ───── читацькі «удари» ───── */
  $$('.reveal').forEach((el) => {
    gsap.fromTo(el, { opacity: 0, y: 34 }, {
      opacity: 1, y: 0, duration: el.classList.contains('reveal--late') ? 1.8 : 1.1,
      delay: el.classList.contains('reveal--late') ? 0.5 : 0, ease: 'power2.out',
      scrollTrigger: { trigger: el, start: 'top 84%', toggleActions: 'play none none reverse' },
    });
  });

  /* ───── S1 · спуск (камера опускається крізь землю) ───── */
  {
    const sec = $('#descent'), stage = $('.stage', sec), pan = $('.pan', sec), img = $('.pan__img', sec);
    const H = () => stage.clientHeight;
    const tl = pinTL(sec);
    tl.fromTo(pan, { y: () => H() * 0.72 }, { y: () => -(pan.offsetHeight - H()), duration: 100 }, 0)
      .fromTo($('.shade', sec), { opacity: 0 }, { opacity: 0.82, duration: 90 }, 6);
    beat(tl, $('.beat', sec), 0, 22, { visible: true, f: 12 });
    end(tl);
    animator(sec, (t) => gsap.set(img, { scale: 1.012 + 0.012 * Math.sin(t * 0.9) + 0.004 * Math.sin(t * 2.3 + 1) })); // море «дихає»
    const dl = { a: 0 };
    tl.fromTo(dl, { a: 0 }, { a: 1, duration: 30 }, 50);
    seaDrive(sec, () => dl.a);
  }

  /* ───── S2 · печери ───── */
  {
    const sec = $('#caves'), stage = $('.stage', sec);
    const beats = $$('.beat', sec);
    const pr = { g: 0.35 };
    const tl = pinTL(sec);
    tl.fromTo($$('.far-box, .farlamps-stage', sec), { scale: 1.04 }, { scale: 1.45, duration: 100 }, 0)
      .fromTo($('.frame', sec), { scale: 1 }, { scale: 3.4, duration: 100, ease: 'power1.in' }, 0)
      .fromTo($('.frame', sec), { opacity: 1 }, { opacity: 0, duration: 14 }, 80)
      .fromTo($('.monks', sec), { opacity: 0 }, { opacity: 1, duration: 14 }, 10)
      .fromTo($$('.monks, .monklamps', sec), { scale: 0.82 }, { scale: 1.0, duration: 14 }, 10)
      .to($$('.monks, .monklamps', sec), { scale: 1.3, y: () => stage.clientHeight * 0.05, duration: 86 }, 14)
      .to($('.monks', sec), { opacity: 0, duration: 10 }, 80)
      .to(pr, { g: 1, duration: 60 }, 0)
      .fromTo($('.night', sec), { opacity: 0.8 }, { opacity: 1, duration: 14 }, 86);
    beat(tl, beats[0], 0, 16, { visible: true, f: 8 });
    beat(tl, beats[1], 17, 46);
    beat(tl, beats[2], 49, 88, { f: 5 });
    end(tl);
    // лампадка вглибині ходу й свічка в ніші: світло лягає на полум'я, а не плямою по центру.
    // Коли з'являються ченці, лампа в глибині ходу (перші три шари farlamps) гасне повністю — лампадка в кадрі одна, Анфімова;
    // свічка в ніші (наступні три) горить далі, до кінця сцени.
    const fl = $('.farlamps', sec);
    fits.push(() => {
      const W = stage.clientWidth, Hh = stage.clientHeight, rh = Math.max(Hh, W * 1.5), rw = rh / 1.5;
      Object.assign(fl.style, { width: rw + 'px', height: rh + 'px', left: (W - rw) / 2 + 'px', top: (Hh - rh) / 2 + 'px' });
    });
    const lv = { a: 1 };
    tl.to(lv, { a: 0, duration: 12 }, 86);
    const monksImg = $('.monks', sec), farL = $$('[data-lamp]', fl), monkL = $$('.monklamps [data-lamp]', sec);
    animator(sec, (t) => {
      const mo = +gsap.getProperty(monksImg, 'opacity') || 0;
      farL.forEach((e, i) => (e.style.opacity = String(lv.a * (i < 3 ? 1 - mo : 1) * flick(t, 1 + (i % 3) * 0.3 + Math.floor(i / 3) * 0.17))));
      monkL.forEach((e, i) => (e.style.opacity = String(lv.a * mo * flick(t, 1.15 + i * 0.3))));
    });
  }

  /* ───── S2→S3 · тиша й здриг ───── */
  {
    const sec = $('#silence');
    const els = [$('.silence__line', sec), $('.silence__ghost', sec)];
    const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: sec, start: 'top 75%', end: 'bottom 35%', scrub: 0.5 } });
    tl.fromTo(els[0], { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power1.out' }, 0)
      .fromTo(els[1], { opacity: 0 }, { opacity: 0.16, duration: 0.4 }, 0)
      .to(els, { keyframes: { x: [0, -9, 8, -6, 4, -2, 0], y: [0, 3, -4, 2, -2, 1, 0], easeEach: 'none' }, duration: 0.18 }, 0.5)
      .to(els[0], { opacity: 0, y: -30, duration: 0.2, ease: 'power1.in' }, 0.8);
    end(tl, 1);
  }

  /* ───── S3 · гул ───── */
  {
    const sec = $('#hum'), stage = $('.stage', sec), beats = $$('.beat', sec);
    const tl = pinTL(sec);
    const eb = $('.earbox', sec); fitBox(eb, stage, 2 / 3, 0.66, 0.5);
    const hl = { a: 0 };
    tl.fromTo(eb, { scale: 1 }, { scale: 1.14, duration: 100 }, 0).fromTo(hl, { a: 0 }, { a: 1, duration: 10 }, 0);
    lampDrive(sec, () => hl.a);
    beat(tl, beats[0], 0, 14, { visible: true, f: 8 });
    beat(tl, beats[1], 15, 36);
    beat(tl, beats[2], 38, 62);
    beat(tl, beats[3], 64, 79);
    beat(tl, beats[4], 81, 100, { hold: true });
    const drop = $('.drop', sec);
    tl.fromTo(drop, { opacity: 0, y: 0, scaleY: 1 }, { opacity: 0.9, duration: 3, ease: 'power1.out' }, 84)
      .to(drop, { y: () => stage.clientHeight * 0.74, scaleY: 1.9, duration: 15, ease: 'power1.in' }, 85)
      .to(drop, { opacity: 0, duration: 3 }, 97);
    end(tl);
    const wv = $$('.wv', sec);
    animator(sec, (t) => {
      const amp = wide() ? 16 : 9;
      wv.forEach((w, i) => gsap.set(w, { x: Math.sin(t * 1.15 + i * 1.7) * amp + Math.sin(t * 0.43 + i) * amp * 0.4 }));
    });
  }

  /* ───── S4 · знахідки ───── */
  {
    $$('.find').forEach((fig) => {
      const img = $('.find__img', fig), cap = $('figcaption', fig), art = $('.find__art', fig), glow = $('.find__glow', fig);
      const eye = fig.classList.contains('find--eye');
      const st = () => ({ trigger: fig, start: 'top 72%', toggleActions: 'play none none reverse' });
      gsap.set(img, { '--r': 0, y: 18 });
      gsap.set(glow, { opacity: 0, scale: 0.6 });
      gsap.set(cap, { opacity: 0, y: 24 });
      gsap.to(glow, { opacity: 1, scale: 1, duration: 1.4, ease: 'power2.out', scrollTrigger: st() });
      gsap.to(img, { '--r': 118, y: 0, duration: eye ? 2.2 : 1.7, delay: 0.15, ease: 'power2.out', scrollTrigger: st() });
      gsap.to(cap, { opacity: 1, y: 0, duration: 1.2, delay: 0.6, ease: 'power2.out', scrollTrigger: st() });
      gsap.fromTo(art, { y: eye ? 20 : 44 }, { y: eye ? -20 : -44, ease: 'none', scrollTrigger: { trigger: fig, start: 'top bottom', end: 'bottom top', scrub: true } });
      if (eye) gsap.fromTo(img, { scale: 1 }, { scale: 1.1, ease: 'none', scrollTrigger: { trigger: fig, start: 'top 70%', end: 'bottom 30%', scrub: true } });
    });
  }

  /* ───── S5 · шепіт ───── */
  {
    const sec = $('#whisper'), stage = $('.stage', sec);
    const H = () => stage.clientHeight;
    const tl = pinTL(sec);
    const map = $('.mapbox', sec);
    tl.fromTo(map, { x: () => -(map.offsetWidth - innerWidth) / 2 * 0.9, scale: 1.04 }, { x: () => (map.offsetWidth - innerWidth) / 2 * 0.9, scale: 1.12, duration: 100 }, 0);
    beat(tl, $('.beat', sec), 0, 16, { visible: true, f: 8 });
    const ws = $$('.whisper', sec);
    const plan = [[12, 36], [30, 42], [52, 32], [62, 36]];
    ws.forEach((w, i) => {
      const [s, len] = plan[i];
      tl.fromTo(w, { y: () => H() * 0.86 }, { y: () => -H() * 0.34, duration: len }, s);
      tl.fromTo(w, { opacity: 0 }, { opacity: 0.4, duration: len * 0.15 }, s)
        .to(w, { opacity: 1, duration: len * 0.3 }, s + len * 0.15)
        .to(w, { opacity: 0.4, duration: len * 0.3 }, s + len * 0.55)
        .to(w, { opacity: 0, duration: len * 0.15 }, s + len * 0.85);
    });
    end(tl);
    // лінія русла домальовується від моря до Києва
    const rev = $('.route__reveal', sec), line = $('.route__line', sec), dot = $('.route__dot', sec), len = line.getTotalLength();
    ScrollTrigger.create({
      trigger: sec, start: 'top top', end: 'bottom bottom', scrub: true,
      onUpdate: (self) => {
        const p = clamp((self.progress - 0.1) / 0.8);
        rev.style.strokeDashoffset = 1 - p;
        const pt = line.getPointAtLength(p * len);
        dot.setAttribute('cx', pt.x); dot.setAttribute('cy', pt.y);
        dot.style.opacity = p > 0 && p < 1 ? 0.95 : p >= 1 ? 0.5 : 0;
      },
    });
  }

  /* ───── S6 · стіна ───── */
  {
    const sec = $('#wall'), stage = $('.stage', sec), beats = $$('.beat', sec);
    const H = () => stage.clientHeight, W = () => stage.clientWidth;
    const strike = $('.strike', sec), paper = $('.strikepaper', sec);
    const wl = $('.wall--l', sec), wr = $('.wall--r', sec);
    const fl = { a: 1 };
    const tl = pinTL(sec);
    tl.fromTo(strike, { scale: 1 }, { scale: 1.07, duration: 62 }, 0);
    beat(tl, beats[0], 0, 14, { visible: true, f: 7 });
    beat(tl, beats[1], 15, 44);
    beat(tl, beats[2], 46, 70, { f: 5 });
    // два удари
    [50, 57].forEach((at) => tl.to(strike, { keyframes: { x: [0, -14, 8, -3, 0], easeEach: 'none' }, duration: 2.4 }, at));
    // стіна проступає, зображення чернеця відступає
    tl.to([strike, paper], { opacity: 0, duration: 8 }, 66)
      .to([wl, wr], { opacity: 1, duration: 8 }, 66)
      .to(fl, { a: 0, duration: 6 }, 66)
      .to($('.crack__line', sec), { strokeDashoffset: 0, duration: 12 }, 70)
      .to($('.crack__glow', sec), { strokeDashoffset: 0, duration: 12 }, 70);
    // розкол і падіння
    tl.to([wl, wr], { keyframes: { x: [0, 4, -3, 0], easeEach: 'none' }, duration: 2 }, 82)
      .to(wl, { x: () => -W() * 0.5, y: () => H() * 0.55, rotation: -7, opacity: 0, duration: 16, ease: 'power2.in' }, 84)
      .to(wr, { x: () => W() * 0.5, y: () => H() * 0.6, rotation: 8, opacity: 0, duration: 16, ease: 'power2.in' }, 84)
      .to([$('.crack__line', sec), $('.crack__glow', sec)], { opacity: 0, duration: 6 }, 84)
      .fromTo($('.wall__void', sec), { scale: 1 }, { scale: 1.3, duration: 30 }, 80);
    beat(tl, beats[3], 82, 100, { hold: true, f: 4 });
    end(tl);
    const flame = $('.flame', sec);
    animator(sec, (t) => {
      const f = flick(t, 0.9);
      const ss = gsap.getProperty(strike, 'scale'), sx = gsap.getProperty(strike, 'x'), bw = flame.parentElement.clientWidth, bh = flame.parentElement.clientHeight;
      gsap.set(flame, { opacity: f * fl.a, scale: (0.9 + 0.2 * f) * ss, x: sx + (0.18 * bw * (ss - 1)) + bw * (0.04 + 0.03 * Math.sin(t * 2.1)), y: -0.29 * bh * (ss - 1), skewX: 16 + 7 * Math.sin(t * 3.3) + 3 * Math.sin(t * 7.1) }); // вогник хилиться до стіни
    });
  }

  /* ───── S7 · море (кульмінація) ───── */
  {
    const sec = $('#sea'), stage = $('.stage', sec), beats = $$('.beat', sec);
    const H = () => stage.clientHeight, W = () => stage.clientWidth;
    const gimg = $('.galley', sec), gpad = $('.pad--galley', sec), spark = $('.spark', sec);
    const ledge = $('.ledge', sec), halo = $('.halo', sec), lpad = $('.pad--ledge', sec), waves = $('.waves', sec);
    const pr = { la: 0, ly: 0, wy: 0, spark: 0, tint: 0 };
    const tl = pinTL(sec, 0.8);
    tl.fromTo($('.abyssbox', sec), { scale: 1.28 }, { scale: 1, duration: 72, ease: 'power1.out' }, 0)
      .fromTo([gimg, gpad], { x: () => W() * 0.5, opacity: 0 }, { x: 0, opacity: 1, duration: 26, ease: 'power1.out' }, 40)
      .fromTo(pr, { la: 0, ly: 40 }, { la: 1, ly: 0, duration: 16 }, 16)
      .fromTo(pr, { wy: () => H() * 0.06 }, { wy: () => -H() * 0.03, duration: 100 }, 0)
      .fromTo(pr, { spark: 0 }, { spark: 1, duration: 6 }, 86)
      .fromTo(pr, { tint: 0 }, { tint: 1, duration: 20 }, 4)
      .fromTo($('.edge--t', sec), { opacity: 1 }, { opacity: 0, duration: 8 }, 0)
      .fromTo($('.edge--b', sec), { opacity: 0 }, { opacity: 1, duration: 8 }, 92);
    // [титул розділу] — [пауза без слів: щонайменше екран] — абзаци по одному
    beat(tl, beats[0], 0, 11, { visible: true, f: 5 });
    beat(tl, beats[1], 24, 37);
    beat(tl, beats[2], 39, 57);
    beat(tl, beats[3], 59, 77);
    beat(tl, beats[4], 79, 100, { hold: true });
    end(tl);
    seaDrive(sec, () => pr.tint);
    animator(sec, (t) => {
      const f = flick(t, 0.8);
      gsap.set(halo, { opacity: f * pr.la, scale: 0.94 + 0.12 * f });
      gsap.set(lpad, { opacity: pr.la * (0.85 + 0.15 * f) });
      gsap.set(ledge, { opacity: pr.la, y: pr.ly + Math.sin(t * 0.7) * 2, rotation: Math.sin(t * 0.5) * 0.35 });
      gsap.set(waves, { y: pr.wy + Math.sin(t * 0.9) * 8 + Math.sin(t * 1.7 + 1) * 3, x: Math.sin(t * 0.6) * 14, scale: 1.01 + 0.012 * Math.sin(t * 0.8 + 2) });
      gsap.set(spark, { opacity: pr.spark * (0.55 + 0.4 * Math.sin(t * 2.1) * Math.sin(t * 0.7 + 1)), scale: 0.7 + 0.6 * pr.spark + 0.08 * Math.sin(t * 3.1) });
    });
  }

  /* ───── S8 · склепіння (камера піднімається) ───── */
  {
    const sec = $('#vault'), stage = $('.stage', sec), pan = $('.pan', sec), img = $('.pan__img', sec), beats = $$('.beat', sec);
    const H = () => stage.clientHeight;
    const tl = pinTL(sec);
    tl.fromTo(pan, { y: () => -(pan.offsetHeight - H()) }, { y: 0, duration: 100 }, 0)
      .fromTo($('.shade', sec), { opacity: 0.9 }, { opacity: 0, duration: 88 }, 2)
      .fromTo($('.pan-sky', sec), { opacity: 0 }, { opacity: 1, duration: 26 }, 66); // небо проступає, коли камера виходить на поверхню
    tl.fromTo($('.edge--t', sec), { opacity: 1 }, { opacity: 0, duration: 8 }, 0).fromTo($('.edge--b', sec), { opacity: 0 }, { opacity: 1, duration: 8 }, 92);
    beat(tl, beats[0], 0, 12, { visible: true, f: 6 });
    beat(tl, beats[1], 14, 36);
    beat(tl, beats[2], 38, 68);
    beat(tl, beats[3], 72, 100, { hold: true, f: 6 });
    $$('.bell__r', sec).forEach((r, i) => {
      tl.fromTo(r, { scale: 0.08, opacity: 0.7 }, { scale: 1.25, opacity: 0, duration: 20, ease: 'power1.out' }, 76 + i * 5);
    });
    end(tl);
    animator(sec, (t) => gsap.set(img, { scale: 1.012 + 0.012 * Math.sin(t * 0.9) }));
    const vl = { a: 1 };
    tl.to(vl, { a: 0, duration: 55 }, 30);
    seaDrive(sec, () => vl.a);
  }

  /* ───── S9 · тиша ───── */
  {
    const b = $('.bricks__img');
    gsap.set(b, { clipPath: 'inset(0% 100% 0% 0%)' });
    gsap.to(b, { clipPath: 'inset(0% 0% 0% 0%)', duration: 2.4, ease: 'power1.inOut', scrollTrigger: { trigger: '.bricks', start: 'top 72%', toggleActions: 'play none none reverse' } });

    const sec = $('#listen'), beats = $$('.beat', sec), stage9 = $('.stage', sec);
    const lb = $('.listenbox', sec), ll = { a: 1 };
    fitBox(lb, stage9, 2 / 3, 0.56, 0.5);
    lampDrive(sec, () => ll.a);
    const tl = pinTL(sec);
    tl.fromTo($('.vig', sec), { scale: 2.4 }, { scale: 0.62, duration: 100 }, 0) // віньєтка повільно стягується
      .fromTo(lb, { scale: 1 }, { scale: 1.1, duration: 100 }, 0)
      .fromTo(ll, { a: 1 }, { a: 0.1, duration: 100, ease: 'power2.in' }, 0);
    tl.fromTo($('.edge--t', sec), { opacity: 1 }, { opacity: 0, duration: 8 }, 0);
    beat(tl, beats[0], 3, 56);
    beat(tl, beats[1], 60, 100, { hold: true });
    end(tl);

    const last = $('.last__line');
    gsap.fromTo(last, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 2.4, ease: 'power2.out', scrollTrigger: { trigger: last, start: 'top 75%', toggleActions: 'play none none reverse' } });
    $$('.colophon p').forEach((p, i) => gsap.fromTo(p, { opacity: 0 }, { opacity: i ? 0.55 : 0.7, duration: 2, scrollTrigger: { trigger: p, start: 'top 92%', toggleActions: 'play none none reverse' } }));
  }

  fits.forEach((f) => f());

  /* ───── Тло, глибина, віньєтка: за прогресом прокрутки ───── */
  {
    const STATES = { paper: [234, 226, 210], clay: [110, 81, 57], dusk: [58, 43, 32], deep: [22, 17, 13], abyss: [12, 18, 20] };
    const gauge = $('.gauge'), lot = $('.gauge__lot'), vig = $('.vignette');
    let marks = [], gaugeH = 1, lastBg = '';
    const measure = () => {
      const sy = scrollY;
      marks = $$('[data-bg]').map((el) => {
        const r = el.getBoundingClientRect();
        const [a, b] = el.dataset.bg.split(' ');
        const [d0, d1] = el.dataset.depth.split(' ').map(Number);
        return { top: r.top + sy, h: r.height, a: STATES[a], b: STATES[b], span: +(el.dataset.bgSpan || 1), d0, d1 };
      });
      gaugeH = gauge.clientHeight - 13;
    };
    const apply = (y) => {
      if (!marks.length) return;
      const ref = y + innerHeight * 0.5;
      let m = marks[marks.length - 1];
      for (const k of marks) if (ref < k.top + k.h) { m = k; break; }
      const p = clamp((ref - m.top) / m.h);
      let q = clamp(p / m.span); q = q * q * (3 - 2 * q);
      const c = m.a.map((v, i) => Math.round(v + (m.b[i] - v) * q));
      const s = `rgb(${c[0]},${c[1]},${c[2]})`;
      if (s !== lastBg) {
        lastBg = s; root.style.setProperty('--bg', s);
        root.classList.toggle('bg-dark', 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] < 120); // навігація перемикає підкладку
      }
      const d = m.d0 + (m.d1 - m.d0) * p;
      gsap.set(lot, { y: d * gaugeH });
      vig.style.opacity = (0.12 + 0.88 * Math.pow(d, 1.3)).toFixed(3);
      gauge.style.opacity = (clamp(y / (innerHeight * 0.7)) * 0.9).toFixed(3);
    };
    ScrollTrigger.addEventListener('refresh', () => { measure(); apply(scrollY); });
    // навігація: ховається, коли гортаєш углиб історії, повертається при прокрутці назад і на самому верху
    const topbar = $('.topbar');
    let topY = scrollY;
    const topbarState = (y) => {
      if (y < innerHeight * 0.5 || y < topY - 6) topbar.classList.remove('is-hidden');
      else if (y > topY + 6) topbar.classList.add('is-hidden');
      if (Math.abs(y - topY) > 6) topY = y;
    };
    topbar.addEventListener('focusin', () => topbar.classList.remove('is-hidden'));
    ScrollTrigger.create({ start: 0, end: 'max', onUpdate: (s) => { apply(s.scroll()); topbarState(s.scroll()); } });
    measure(); apply(scrollY);
  }

  /* ───── розміри після завантаження шрифтів/картинок ───── */
  const refresh = () => ScrollTrigger.refresh();
  document.fonts?.ready.then(refresh);
  addEventListener('load', refresh);
}
