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
import './analytics.js';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { softAnchors } from './anchors.js';
import { createQuality, watchReducedMotion } from './story/quality.js';
import { fogTexture, grainTexture } from './story/textures.js';
import { createScroll, parseDebugParams } from './story/scroll.js';
import {
  clamp,
  flick,
  breath,
  createAnimatorRegistry,
  safePinTL,
  endTL,
  beat,
  createImpulse,
  createCameraDrift,
  createFitManager,
  createBgDepthDriver,
} from './story/engine.js';
import { createAtmosphere } from './story/atmosphere.js';
import { createAudioEngine } from './story/audio.js';
import { createControls, initPrefetcher } from './story/controls.js';

window.__scene = true; // модуль запустився — запобіжник у <head> лишає сцену ввімкненою

const root = document.documentElement;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const STATES = {
  paper: [234, 226, 210],
  clay: [110, 81, 57],
  dusk: [58, 43, 32],
  deep: [22, 17, 13],
  abyss: [12, 18, 20],
};

const CHAPTERS = [
  { id: 'caves', num: 'I', title: 'Печери' },
  { id: 'hum', num: 'II', title: 'Гул' },
  { id: 'finds', num: 'III', title: 'Знахідки' },
  { id: 'whisper', num: 'IV', title: 'Шепіт' },
  { id: 'wall', num: 'V', title: 'Стіна' },
  { id: 'sea', num: 'VI', title: 'Море' },
  { id: 'vault', num: 'VII', title: 'Склепіння' },
  { id: 'quiet', num: 'VIII', title: 'Тиша' },
];

// Режисерський розклад для авторежиму: швидкі прольоти порожніх ділянок + паузи на абзацах і кульмінаціях
const AUTO_CUES = [
  { sel: '.prologue', align: 'center', glide: 1.6, hold: 4.4 },
  { sel: '#descent', p: 0.04, glide: 1.1, hold: 4.0 },
  { sel: '#descent', p: 0.96, glide: 4.6, hold: 1.2 },
  { sel: '#caves', p: 0.04, glide: 1.3, hold: 1.4 },
  { sel: '#caves', p: 0.30, glide: 1.7, hold: 5.0 },
  { sel: '#caves', p: 0.68, glide: 2.2, hold: 7.8 },
  { sel: '#caves', p: 0.98, glide: 1.3, hold: 0.3 },
  { sel: '#silence', p: 0.24, glide: 1.1, hold: 1.0 },
  { sel: '#silence', p: 0.44, glide: 0.85, hold: 2.0 },
  { sel: '#silence', p: 0.94, glide: 1.2, hold: 0.2 },
  { sel: '#hum', p: 0.03, glide: 1.0, hold: 1.3 },
  { sel: '#hum', p: 0.25, glide: 1.5, hold: 4.8 },
  { sel: '#hum', p: 0.50, glide: 1.7, hold: 6.0 },
  { sel: '#hum', p: 0.72, glide: 1.4, hold: 3.6 },
  { sel: '#hum', p: 0.94, glide: 1.7, hold: 4.6 },
  { sel: '#finds .chapter--flow', align: 'top', offset: 40, glide: 1.5, hold: 2.4 },
  { sel: '#finds .find--l', align: 'center', glide: 1.5, hold: 3.6 },
  { sel: '#finds .find--r', align: 'center', glide: 1.4, hold: 3.4 },
  { sel: '#eye', p: 0.34, glide: 1.7, hold: 5.6 },
  { sel: '#eye', p: 0.62, glide: 1.5, hold: 4.0 },
  { sel: '#eye', p: 0.92, glide: 1.5, hold: 3.4 },
  { sel: '#whisper', p: 0.04, glide: 1.4, hold: 3.0 },
  { sel: '#whisper', p: 0.25, glide: 1.6, hold: 2.8 },
  { sel: '#whisper', p: 0.44, glide: 1.6, hold: 4.0 },
  { sel: '#whisper', p: 0.64, glide: 1.7, hold: 5.0 },
  { sel: '#whisper', p: 0.83, glide: 1.7, hold: 3.8 },
  { sel: '#wall', p: 0.03, glide: 1.3, hold: 1.3 },
  { sel: '#wall', p: 0.24, glide: 1.5, hold: 4.6 },
  { sel: '#wall', p: 0.44, glide: 1.5, hold: 5.4 },
  { sel: '#wall', p: 0.65, glide: 2.0, hold: 4.2 },
  { sel: '#wall', p: 0.78, glide: 1.1, hold: 0.7 },
  { sel: '#wall', p: 0.96, glide: 1.6, hold: 2.6 },
  { sel: '#sea', p: 0.03, glide: 1.3, hold: 1.5 },
  { sel: '#sea', p: 0.20, glide: 2.2, hold: 2.2 },
  { sel: '#sea', p: 0.34, glide: 1.5, hold: 3.2 },
  { sel: '#sea', p: 0.51, glide: 1.7, hold: 6.4 },
  { sel: '#sea', p: 0.71, glide: 2.0, hold: 6.0 },
  { sel: '#sea', p: 0.94, glide: 1.8, hold: 4.4 },
  { sel: '#vault', p: 0.03, glide: 1.3, hold: 1.4 },
  { sel: '#vault', p: 0.25, glide: 1.6, hold: 3.2 },
  { sel: '#vault', p: 0.53, glide: 2.2, hold: 5.8 },
  { sel: '#vault', p: 0.90, glide: 2.4, hold: 4.5 },
  { sel: '#quiet .chapter--flow', align: 'top', offset: 36, glide: 1.6, hold: 3.8 },
  { sel: '#quiet .bricks', align: 'center', glide: 2.0, hold: 4.6 },
  { sel: '#listen', p: 0.34, glide: 1.8, hold: 6.2 },
  { sel: '#listen', p: 0.88, glide: 2.2, hold: 3.6 },
  { sel: '#last', align: 'center', glide: 1.8, hold: 4.8 },
  { sel: '.colophon', align: 'center', glide: 1.6, hold: 0 },
];

let activeJump = (y) => window.scrollTo({ top: y, behavior: 'instant' });
softAnchors({ jump: (y) => activeJump(y), after: () => ScrollTrigger.update() });

if (root.classList.contains('fx')) boot();

function boot() {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
  root.classList.add('ready');

  const dbg = parseDebugParams();
  const quality = createQuality({ showFps: dbg.fps });
  const audio = createAudioEngine();
  const stopPrefetch = initPrefetcher();

  // Генеруємо безшовні текстури один раз при старті (нуль SVG-фільтрів при скролі)
  fogTexture(256, 11);
  if (quality.tier !== 'low') grainTexture(128, 7);

  let cleanup = null;

  const mount = (reduced) => {
    cleanup?.();

    const scroll = createScroll({
      reduced,
      onVelocity: (vel, dt) => quality.sample(dt, Math.abs(vel) > 0.01),
    });
    activeJump = scroll.jumpTo;

    const anims = createAnimatorRegistry({
      frozen: dbg.shot,
      getVelocity: () => scroll.velocity,
    });
    const impulse = createImpulse({ reduced });
    const drift = createCameraDrift({ reduced, getQuality: () => quality.tier });
    const fits = createFitManager();
    const atmoList = [];

    let controls = null;
    const bgDriver = createBgDepthDriver({
      states: STATES,
      onState: ({ depth, sectionId, progress }) => {
        controls?.setActiveChapter(sectionId);
        audio.update({ depth, sectionId, progress, velocity: scroll.velocity });
      },
    });

    controls = createControls({
      chapters: CHAPTERS,
      cues: AUTO_CUES,
      jumpTo: scroll.jumpTo,
      audio,
      reduced,
    });

    const ctx = gsap.context(() => {
      const scrub = scroll.scrubValue;
      const pin = (sec) => safePinTL(sec, { scrub });
      const wide = () => innerWidth >= 900;

      // Приховуємо всі сценічні біти перед побудовою (виправляє баг $ замість $$)
      gsap.set($$('.stage .beat'), { opacity: 0 });

      // Допоміжні драйвери світла й води
      const seaDrive = (sec, level) => {
        const tint = $$('.sea-tint', sec);
        const shim = $$('.sea-shimmer', sec);
        anims.animator(sec, (t) => {
          const b = breath(t);
          const L = level();
          tint.forEach((e) => { e.style.opacity = String(L * (0.5 + 0.05 * b)); });
          shim.forEach((e) => {
            e.style.opacity = String(L * (0.55 + 0.25 * b));
            e.style.transform = `translate3d(${(b * 2.5).toFixed(2)}%, ${(Math.sin(t * 0.6) * 1.2).toFixed(2)}%, 0)`;
          });
        });
      };

      const lampDrive = (sec, level) => {
        const ls = $$('[data-lamp]', sec);
        anims.animator(sec, (t) => {
          const L = level();
          ls.forEach((e, i) => {
            e.style.opacity = String(L * flick(t, 1 + (i % 3) * 0.3 + Math.floor(i / 3) * 0.17));
          });
        });
      };

      /* ───── S0 · Титул ───── */
      {
        const hero = $('.hero');
        const hImg = $('.hero__img', hero);
        const hTitle = $('.hero__title', hero);
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true },
        });
        tl.to(hImg, { yPercent: 14, scale: 1.06 }, 0)
          .to(hTitle, { y: () => -innerHeight * 0.22, opacity: 0 }, 0)
          .to('.hero__hint', { opacity: 0, duration: 0.2 }, 0)
          .to('.hero__line', { opacity: 0, duration: 0.2 }, 0);

        // Делікатний паралакс пагорбів від курсора на старті
        const setImgX = gsap.quickSetter(hImg, 'x', 'px');
        const setTitleX = gsap.quickSetter(hTitle, 'x', 'px');
        anims.animator(hero, (t, dt, vel) => {
          const d = drift.sample(t, dt, vel);
          setImgX(d.x * 8);
          setTitleX(-d.x * 4);
        });

        // Клік по «гортайте вниз» плавно переводить до прологу
        const startBtn = $('[data-start-story]', hero);
        startBtn?.addEventListener('click', () => {
          const prologue = $('.prologue');
          if (!prologue) return;
          const y = prologue.getBoundingClientRect().top + scrollY;
          if (scroll.lenis) scroll.lenis.scrollTo(y, { duration: 1.4 });
          else {
            const o = { v: scrollY };
            gsap.to(o, { v: y, duration: 1.4, ease: 'power2.inOut', onUpdate: () => window.scrollTo(0, o.v) });
          }
        });
      }

      /* ───── Звичайні читацькі «удари» ───── */
      $$('.reveal').forEach((el) => {
        gsap.fromTo(el, { opacity: 0, y: 26 }, {
          opacity: 1,
          y: 0,
          duration: el.classList.contains('reveal--late') ? 0.9 : 0.65,
          delay: el.classList.contains('reveal--late') ? 0.15 : 0,
          ease: 'power2.out',
          scrollTrigger: { trigger: el, start: 'top 90%', toggleActions: 'play none none reverse' },
        });
      });

      /* ───── S1 · Спуск ───── */
      {
        const sec = $('#descent');
        const stage = $('.stage', sec);
        const pan = $('.pan', sec);
        const img = $('.pan__img', sec);
        const dl = { a: 0 };
        const H = () => stage.clientHeight;

        const tl = pin(sec);
        tl.fromTo(pan, { y: () => H() * 0.72 }, { y: () => -(pan.offsetHeight - H()), duration: 100 }, 0)
          // Темна завіса стартує після того, як читач прочитав світлий .beat--paper
          .fromTo($('.shade', sec), { opacity: 0 }, { opacity: 0.84, duration: 78 }, 18)
          .fromTo(dl, { a: 0 }, { a: 1, duration: 30 }, 52)
          .fromTo($('.edge--b', sec), { opacity: 0 }, { opacity: 1, duration: 10 }, 90);
        beat(tl, $('.beat', sec), 0, 21, { visible: true, f: 10 });
        endTL(tl, 100, 'S1');

        // Море «дихає» лише в нижній частині розрізу, коли з'являється вода
        const setImgScale = gsap.quickSetter(img, 'scale');
        anims.animator(sec, (t) => {
          setImgScale(1 + dl.a * (0.012 + 0.012 * Math.sin(t * 0.9) + 0.004 * Math.sin(t * 2.3 + 1)));
        });
        seaDrive(sec, () => dl.a);
      }

      /* ───── S2 · Печери ───── */
      {
        const sec = $('#caves');
        const stage = $('.stage', sec);
        const beats = $$('.beat', sec);
        const farWrap = $$('.far-box, .farlamps-stage', sec);
        const monksWrap = $$('.monks, .monklamps', sec);
        const monksImg = $('.monks', sec);
        const frameImg = $('.frame', sec);
        const fl = $('.farlamps', sec);
        const mp = { o: 0 };
        const lv = { a: 1 };

        const tl = pin(sec);
        tl.fromTo(farWrap, { scale: 1.04 }, { scale: 1.44, duration: 100 }, 0)
          .fromTo(frameImg, { scale: 1, opacity: 1 }, { scale: 3.4, duration: 100, ease: 'power1.in' }, 0)
          .fromTo(frameImg, { opacity: 1 }, { opacity: 0, duration: 14, immediateRender: false }, 80)
          .fromTo(monksImg, { opacity: 0 }, { opacity: 1, duration: 14 }, 10)
          .fromTo(mp, { o: 0 }, { o: 1, duration: 14 }, 10)
          // Безперервний масштаб ченців без перекриття твінів (10..24 -> 24..90)
          .fromTo(monksWrap, { scale: 0.82, y: 0 }, { scale: 1.0, y: 0, duration: 14 }, 10)
          .to(monksWrap, { scale: 1.3, y: () => stage.clientHeight * 0.05, duration: 66 }, 24)
          .to(monksImg, { opacity: 0, duration: 10 }, 80)
          .to(mp, { o: 0, duration: 10 }, 80)
          .fromTo($('.night', sec), { opacity: 0.8 }, { opacity: 1, duration: 14 }, 86)
          .fromTo($('.caves__blackout', sec), { opacity: 0 }, { opacity: 1, duration: 13 }, 86)
          .to(lv, { a: 0, duration: 12 }, 86);

        beat(tl, beats[0], 0, 16, { visible: true, f: 8 });
        beat(tl, beats[1], 17, 46);
        beat(tl, beats[2], 49, 88, { f: 5 });
        endTL(tl, 100, 'S2');

        fits.measureBox(stage, ({ w, h }) => {
          const rh = Math.max(h, w * 1.5);
          const rw = rh / 1.5;
          Object.assign(fl.style, { width: `${rw}px`, height: `${rh}px`, left: `${(w - rw) / 2}px`, top: `${(h - rh) / 2}px` });
        });

        const farL = $$('[data-lamp]', fl);
        const monkL = $$('.monklamps [data-lamp]', sec);
        const atmo = createAtmosphere(stage, { mode: 'dust', seed: 23, getQuality: () => quality.tier, reduced });
        atmoList.push(atmo);

        const setFarX = gsap.quickSetter('.far-box', 'x', 'px');
        const setMonksX = gsap.quickSetter('.monks', 'x', 'px');
        const setFrameX = gsap.quickSetter(frameImg, 'x', 'px');

        anims.animator(sec, (t, dt, vel) => {
          const mo = mp.o;
          farL.forEach((e, i) => {
            e.style.opacity = String(lv.a * (i < 3 ? 1 - mo : 1) * flick(t, 1 + (i % 3) * 0.3 + Math.floor(i / 3) * 0.17));
          });
          monkL.forEach((e, i) => {
            e.style.opacity = String(lv.a * mo * flick(t, 1.15 + i * 0.3));
          });
          const d = drift.sample(t, dt, vel);
          setFarX(-d.x * 4);
          setMonksX(d.x * 6);
          setFrameX(d.x * 12);
          atmo.update(t, dt, { level: lv.a * (0.4 + 0.6 * mo), lx: 0.62, ly: 0.38, vel });
        });
      }

      /* ───── S2→S3 · Тиша й здриг ───── */
      {
        const sec = $('#silence');
        const shakeWrap = $('.silence__shake', sec);
        const line = $('.silence__line', sec);
        const ghostWrap = $('.silence__ghost-wrap', sec);
        const ghost = $('.silence__ghost', sec);
        const pulse = $('.silence__pulse', sec);

        const tl = pin(sec);
        tl.fromTo(line, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 18, ease: 'power1.out' }, 0)
          .fromTo(ghostWrap, { opacity: 0 }, { opacity: 0.85, duration: 22 }, 0)
          .fromTo($('.edge--t', sec), { opacity: 1 }, { opacity: 0.35, duration: 16 }, 0)
          .to(line, { opacity: 0, y: -18, duration: 18, ease: 'power1.in' }, 68)
          .to(ghostWrap, { opacity: 0, duration: 20 }, 68)
          .fromTo($('.edge--b', sec), { opacity: 0.35 }, { opacity: 1, duration: 18 }, 74);
        endTL(tl, 100, 'silence');

        impulse.attach(tl, 32, shakeWrap, {
          amp: wide() ? 16 : 20,
          rot: wide() ? 1.1 : 1.6,
          scale: 1.035,
          haptic: [28, 30, 52, 24, 18],
          onFire: () => {
            audio.sfx('shudder');
            if (!reduced) {
              gsap.fromTo(ghost, { opacity: 0.65 }, { opacity: 0.2, duration: 0.45, ease: 'power2.out', overwrite: 'auto' });
              gsap.fromTo(pulse, { scale: 0.22, opacity: 0.72 }, { scale: 1.48, opacity: 0, duration: 0.65, ease: 'power2.out', overwrite: 'auto' });
            }
          },
        });
      }

      /* ───── S3 · Гул ───── */
      {
        const sec = $('#hum');
        const stage = $('.stage', sec);
        const beats = $$('.beat', sec);
        const eb = $('.earbox', sec);
        const rings = $('.rings', sec);
        const drop = $('.drop', sec);
        const hl = { a: 0 };

        fits.fitBox(eb, stage, 2 / 3, 0.66, 0.5);

        const tl = pin(sec);
        tl.fromTo($('.edge--t', sec), { opacity: 1 }, { opacity: 0, duration: 10 }, 0)
          .fromTo(eb, { scale: 1 }, { scale: 1.14, duration: 100 }, 0)
          .fromTo(hl, { a: 0 }, { a: 1, duration: 10 }, 0)
          .fromTo(rings, { opacity: 0.12, scale: 0.85 }, { opacity: 0.92, scale: 1, duration: 36 }, 14)
          .to(rings, { opacity: 0.25, duration: 22 }, 76);

        lampDrive(sec, () => hl.a);
        beat(tl, beats[0], 0, 14, { visible: true, f: 8 });
        beat(tl, beats[1], 15, 36);
        beat(tl, beats[2], 38, 62);
        beat(tl, beats[3], 64, 79);
        beat(tl, beats[4], 81, 100, { hold: true });

        // Солона крапля стікає по глиняній стіні всередині .earbox
        tl.fromTo(drop, { opacity: 0, y: 0, scaleY: 1 }, { opacity: 0.92, duration: 3, ease: 'power1.out' }, 83)
          .to(drop, { y: () => stage.clientHeight * 0.38, scaleY: 1.85, duration: 13, ease: 'power1.in' }, 84)
          .to(drop, { opacity: 0, duration: 3 }, 97);
        endTL(tl, 100, 'S3');

        impulse.attach(tl, 83.2, null, { onFire: () => audio.sfx('drop') });

        // Гармонійна морська хвиля тексту .wv без горизонтального наїзду слів одне на одне
        const wvSetters = $$('.wv', sec).map((w) => ({
          y: gsap.quickSetter(w, 'y', 'px'),
          x: gsap.quickSetter(w, 'x', 'px'),
          r: gsap.quickSetter(w, 'rotation', 'deg'),
        }));
        let isWide = wide();
        fits.measureBox(stage, () => { isWide = wide(); });

        anims.animator(sec, (t) => {
          const ampY = isWide ? 3.5 : 2.2;
          const ampX = isWide ? 2.8 : 1.6;
          wvSetters.forEach((s, i) => {
            const ph = t * 1.1 + i * 0.55;
            s.y(Math.sin(ph) * ampY);
            s.x(Math.cos(ph * 0.7) * ampX);
            s.r(Math.sin(ph) * 0.55);
          });
        });
      }

      /* ───── S4 · Знахідки (дошка й мушля — прозорий GPU clip-path за прокруткою) ───── */
      {
        $$('#finds .find').forEach((fig) => {
          const art = $('.find__art', fig);
          const img = $('.find__img', fig);
          const glow = $('.find__glow', fig);
          const cap = $('figcaption', fig);

          const tl = gsap.timeline({
            defaults: { ease: 'none' },
            scrollTrigger: { trigger: fig, start: 'top 86%', end: 'top 38%', scrub },
          });
          tl.fromTo(glow, { opacity: 0, scale: 0.65 }, { opacity: 1, scale: 1, duration: 0.6 }, 0)
            .fromTo(img, { clipPath: 'inset(0% 0% 100% 0%)', opacity: 0.2, y: 18 }, { clipPath: 'inset(0% 0% 0% 0%)', opacity: 1, y: 0, duration: 0.78, ease: 'power1.out' }, 0.06)
            .fromTo(cap, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.5 }, 0.42);

          gsap.fromTo(art, { y: 24 }, {
            y: -24,
            ease: 'none',
            scrollTrigger: { trigger: fig, start: 'top bottom', end: 'bottom top', scrub: true },
          });
        });
      }

      /* ───── S4b · Головна знахідка: Око (4-крокова мікро-сцена, прозоре тло) ───── */
      {
        const sec = $('#eye');
        const fig = $('.find--eye', sec);
        const glow = $('.find__glow', fig);
        const img = $('.find__img--eye', fig);
        const cin = $('.eye__cinnabar', fig);
        const cap = $('.eye__cap', fig);
        const beats = $$('.beat', sec);

        const tl = pin(sec);
        tl.fromTo(glow, { opacity: 0, scale: 0.55 }, { opacity: 1, scale: 1.08, duration: 22 }, 0)
          .fromTo(img, { clipPath: 'inset(0% 0% 100% 0%)', scale: 0.9, opacity: 0.15 }, { clipPath: 'inset(0% 0% 0% 0%)', scale: 1.02, opacity: 1, duration: 34, ease: 'power1.out' }, 6)
          .fromTo(cin, { opacity: 0, scale: 0.8 }, { opacity: 0.75, scale: 1.1, duration: 20 }, 24)
          .fromTo(cap, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 14 }, 22)
          .to(cap, { opacity: 0, y: -14, duration: 10 }, 42)
          // Крок 3: око наближається на словах про ігумена
          .to(img, { scale: 1.16, yPercent: -4, duration: 30 }, 48)
          .to(cin, { opacity: 0.35, duration: 16 }, 56)
          // Крок 4: вицвітає під фінальну репліку ігумена
          .to([img, glow], { opacity: 0.55, duration: 16 }, 78);

        beat(tl, beats[0], 48, 76);
        beat(tl, beats[1], 76, 100, { hold: true, f: 6 });
        endTL(tl, 100, 'S4b-eye');
      }

      /* ───── S5 · Шепіт (повна синхронізація мапи, русла й тексту) ───── */
      {
        const sec = $('#whisper');
        const stage = $('.stage', sec);
        const map = $('.mapbox', sec);
        const H = () => stage.clientHeight;
        const rev = $('.route__reveal', sec);
        const line = $('.route__line', sec);
        const dot = $('.route__dot', sec);
        const len = line.getTotalLength();
        const routeProxy = { p: 0 };

        const tl = pin(sec);
        tl.fromTo(map, { x: () => -(map.offsetWidth - innerWidth) / 2 * 0.9, scale: 1.04 }, { x: () => (map.offsetWidth - innerWidth) / 2 * 0.9, scale: 1.12, duration: 100 }, 0)
          .fromTo(routeProxy, { p: 0 }, {
            p: 1,
            duration: 80,
            onUpdate: () => {
              const p = clamp(routeProxy.p);
              rev.style.strokeDashoffset = String(1 - p);
              const pt = line.getPointAtLength(p * len);
              dot.setAttribute('cx', String(pt.x));
              dot.setAttribute('cy', String(pt.y));
              dot.style.opacity = String(p > 0 && p < 1 ? 0.95 : p >= 1 ? 0.55 : 0);
            },
          }, 10);

        beat(tl, $('.beat', sec), 0, 15, { visible: true, f: 8 });

        // Розведені інтервали гарантують відсутність перетинів шепоту на вузькому екрані 375×812
        const ws = $$('.whisper', sec);
        const plan = [[10, 32], [28, 32], [48, 32], [66, 34]];
        ws.forEach((w, i) => {
          const [s, span] = plan[i];
          tl.fromTo(w, { y: () => H() * 0.84 }, { y: () => -H() * 0.28, duration: span }, s)
            .fromTo(w, { opacity: 0 }, { opacity: 0.45, duration: span * 0.16 }, s)
            .to(w, { opacity: 1, duration: span * 0.28 }, s + span * 0.16)
            .to(w, { opacity: 0.45, duration: span * 0.32 }, s + span * 0.52)
            .to(w, { opacity: 0, duration: span * 0.16 }, s + span * 0.84);
        });
        endTL(tl, 100, 'S5');
      }

      /* ───── S6 · Стіна ───── */
      {
        const sec = $('#wall');
        const stage = $('.stage', sec);
        const beats = $$('.beat', sec);
        const H = () => stage.clientHeight;
        const W = () => stage.clientWidth;
        const strike = $('.strike', sec);
        const paper = $('.strikepaper', sec);
        const wl = $('.wall--l', sec);
        const wr = $('.wall--r', sec);
        const night = $('.night--wall', sec);
        const flame = $('.flame', sec);
        const fl = { a: 1 };

        // Кеш розмірів контейнера полум'я (нуль reflow у кадрі — фікс B7)
        let boxW = 300, boxH = 450;
        fits.measureBox(flame.parentElement, ({ w, h }) => { boxW = w; boxH = h; });

        const tl = pin(sec);
        tl.fromTo(strike, { scale: 1 }, { scale: 1.07, duration: 64 }, 0)
          .fromTo([strike, paper], { opacity: 1 }, { opacity: 0, duration: 8, immediateRender: false }, 66)
          .fromTo([wl, wr], { opacity: 0 }, { opacity: 1, duration: 8 }, 66)
          .fromTo(fl, { a: 1 }, { a: 0, duration: 6 }, 66)
          .fromTo($('.crack__line', sec), { strokeDashoffset: 1, opacity: 1 }, { strokeDashoffset: 0, opacity: 1, duration: 12 }, 70)
          .fromTo($('.crack__glow', sec), { strokeDashoffset: 1, opacity: 1 }, { strokeDashoffset: 0, opacity: 1, duration: 12 }, 70)
          .fromTo($('.crack__aura', sec), { strokeDashoffset: 1, opacity: 1 }, { strokeDashoffset: 0, opacity: 1, duration: 12 }, 70)
          // Розкол і падіння половин стіни
          .fromTo(wl, { x: 0, y: 0, rotation: 0, opacity: 1 }, { x: () => -W() * 0.5, y: () => H() * 0.55, rotation: -7, opacity: 0, duration: 16, ease: 'power2.in', immediateRender: false }, 84)
          .fromTo(wr, { x: 0, y: 0, rotation: 0, opacity: 1 }, { x: () => W() * 0.5, y: () => H() * 0.6, rotation: 8, opacity: 0, duration: 16, ease: 'power2.in', immediateRender: false }, 84)
          .to([$('.crack__line', sec), $('.crack__glow', sec), $('.crack__aura', sec)], { opacity: 0, duration: 6 }, 84)
          .fromTo(night, { opacity: 1 }, { opacity: 0.15, duration: 12, immediateRender: false }, 84)
          .fromTo($('.wall__void', sec), { scale: 1 }, { scale: 1.26, duration: 20 }, 80);

        beat(tl, beats[0], 0, 13, { visible: true, f: 7 });
        beat(tl, beats[1], 14, 34);
        beat(tl, beats[2], 35, 52);
        beat(tl, beats[3], 53, 75, { f: 5 });
        beat(tl, beats[4], 82, 100, { hold: true, f: 4 });
        endTL(tl, 100, 'S6');

        const atmo = createAtmosphere(stage, { mode: 'debris', seed: 41, getQuality: () => quality.tier, reduced });
        atmoList.push(atmo);

        impulse.attach(tl, 53, stage, { amp: 9, rot: 0.35, onFire: () => { atmo.burst(0.9); audio.sfx('strike'); } });
        impulse.attach(tl, 60, stage, { amp: 12, rot: 0.45, onFire: () => { atmo.burst(1.2); audio.sfx('strike'); } });
        impulse.attach(tl, 84, stage, { amp: 14, rot: 0.6, onFire: () => { atmo.burst(1.8); audio.sfx('collapse'); } });

        const getStrikeScale = gsap.getProperty(strike);
        anims.animator(sec, (t, dt, vel) => {
          const f = flick(t, 0.9);
          const ss = +getStrikeScale('scale') || 1;
          const sx = +getStrikeScale('x') || 0;
          gsap.set(flame, {
            opacity: f * fl.a,
            scale: (0.9 + 0.2 * f) * ss,
            x: sx + 0.18 * boxW * (ss - 1) + boxW * (0.04 + 0.03 * Math.sin(t * 2.1)),
            y: -0.29 * boxH * (ss - 1),
            skewX: 16 + 7 * Math.sin(t * 3.3) + 3 * Math.sin(t * 7.1) + vel * 6,
          });
          atmo.update(t, dt, { level: 1, lx: 0.68, ly: 0.21, vel });
        });
      }

      /* ───── S7 · Море (Кульмінація) ───── */
      {
        const sec = $('#sea');
        const stage = $('.stage', sec);
        const beats = $$('.beat', sec);
        const H = () => stage.clientHeight;
        const W = () => stage.clientWidth;
        const abyssbox = $('.abyssbox', sec);
        const galleybox = $('.galleybox', sec);
        const gimg = $('.galley', sec);
        const gpad = $('.pad--galley', sec);
        const spark = $('.spark', sec);
        const ledgebox = $('.ledgebox', sec);
        const ledge = $('.ledge', sec);
        const halo = $('.halo', sec);
        const lpad = $('.pad--ledge', sec);
        const waves = $('.waves', sec);
        const fogA = $('.fog--a', sec);
        const fogB = $('.fog--b', sec);
        const fogC = $('.fog--c', sec);
        const pr = { la: 0, ly: 40, wy: 0, spark: 0, tint: 0 };

        const tl = pin(sec);
        tl.fromTo(abyssbox, { scale: 1.28 }, { scale: 1.03, duration: 74, ease: 'power1.out' }, 0)
          .fromTo([gimg, gpad], { x: () => W() * 0.5, opacity: 0 }, { x: 0, opacity: 1, duration: 26, ease: 'power1.out' }, 42)
          .fromTo(pr, { la: 0, ly: 40 }, { la: 1, ly: 0, duration: 16 }, 18)
          .fromTo(pr, { wy: () => H() * 0.06 }, { wy: () => -H() * 0.03, duration: 100 }, 0)
          .fromTo(pr, { spark: 0 }, { spark: 1, duration: 6 }, 86)
          .fromTo(pr, { tint: 0 }, { tint: 1, duration: 20 }, 4)
          .fromTo($('.edge--t', sec), { opacity: 1 }, { opacity: 0, duration: 8 }, 0)
          .fromTo($('.edge--b', sec), { opacity: 0 }, { opacity: 1, duration: 8 }, 92);

        // Заголовок -> пауза без слів >= 1 екран (11..27) -> абзаци по одному
        beat(tl, beats[0], 0, 11, { visible: true, f: 5 });
        beat(tl, beats[1], 27, 40);
        beat(tl, beats[2], 42, 60);
        beat(tl, beats[3], 62, 80);
        beat(tl, beats[4], 82, 100, { hold: true });
        endTL(tl, 100, 'S7');

        seaDrive(sec, () => pr.tint);
        const atmo = createAtmosphere(stage, { mode: 'abyss', seed: 77, getQuality: () => quality.tier, reduced });
        atmoList.push(atmo);

        const setAbyssXY = { x: gsap.quickSetter(abyssbox, 'x', 'px'), y: gsap.quickSetter(abyssbox, 'y', 'px') };
        const setGalleyXY = { x: gsap.quickSetter(galleybox, 'x', 'px'), y: gsap.quickSetter(galleybox, 'y', 'px') };
        const setLedgeXY = { x: gsap.quickSetter(ledgebox, 'x', 'px'), y: gsap.quickSetter(ledgebox, 'y', 'px') };
        const setFogX = [fogA, fogB, fogC].map((el) => gsap.quickSetter(el, 'x', 'px'));

        anims.animator(sec, (t, dt, vel) => {
          const f = flick(t, 0.8);
          const d = drift.sample(t, dt, vel);
          const focusShift = pr.spark * -10; // на «Друге.» кадр трохи зміщується в бік галери

          setAbyssXY.x(-d.x * 5 + focusShift * 0.4);
          setAbyssXY.y(-d.y * 4);
          setGalleyXY.x(d.x * 9 + focusShift);
          setGalleyXY.y(d.y * 5);
          setLedgeXY.x(d.x * 16);
          setLedgeXY.y(d.y * 8);
          setFogX[0](d.x * 7);
          setFogX[1](d.x * 12);
          setFogX[2](d.x * 18);

          gsap.set(halo, { opacity: f * pr.la, scale: 0.94 + 0.12 * f });
          gsap.set(lpad, { opacity: pr.la * (0.85 + 0.15 * f) });
          gsap.set(ledge, { opacity: pr.la, y: pr.ly + Math.sin(t * 0.7) * 2, rotation: Math.sin(t * 0.5) * 0.35 });
          gsap.set(waves, {
            y: pr.wy + Math.sin(t * 0.9) * (8 + Math.abs(vel) * 7) + Math.sin(t * 1.7 + 1) * 3,
            x: Math.sin(t * 0.6) * 14 + d.x * 22,
            scale: 1.02 + 0.012 * Math.sin(t * 0.8 + 2),
          });
          gsap.set(spark, {
            opacity: pr.spark * (0.58 + 0.42 * Math.abs(Math.sin(t * 2.2) * Math.sin(t * 0.75 + 1))),
            scale: 0.72 + 0.58 * pr.spark + 0.09 * Math.sin(t * 3.1),
          });
          atmo.update(t, dt, { level: 0.3 + 0.7 * pr.la, lx: 0.16, ly: 0.64, vel });
        });
      }

      /* ───── S8 · Склепіння ───── */
      {
        const sec = $('#vault');
        const stage = $('.stage', sec);
        const pan = $('.pan', sec);
        const img = $('.pan__img', sec);
        const beats = $$('.beat', sec);
        const vl = { a: 1 };
        const H = () => stage.clientHeight;

        const tl = pin(sec);
        tl.fromTo(pan, { y: () => -(pan.offsetHeight - H()) }, { y: 0, duration: 100 }, 0)
          .fromTo($('.shade', sec), { opacity: 0.9 }, { opacity: 0, duration: 88 }, 2)
          .fromTo($('.pan-sky', sec), { opacity: 0 }, { opacity: 1, duration: 26 }, 66)
          .fromTo($('.edge--t', sec), { opacity: 1 }, { opacity: 0, duration: 8 }, 0)
          .fromTo($('.edge--b', sec), { opacity: 0 }, { opacity: 1, duration: 8 }, 92)
          .to(vl, { a: 0, duration: 55 }, 30);

        beat(tl, beats[0], 0, 12, { visible: true, f: 6 });
        beat(tl, beats[1], 14, 36);
        beat(tl, beats[2], 38, 68);
        beat(tl, beats[3], 72, 100, { hold: true, f: 6 });

        // 4 кільця дзвону вкладені строго в 74..100 (фікс B6)
        $$('.bell__r', sec).forEach((r, i) => {
          tl.fromTo(r, { scale: 0.08, opacity: 0.7 }, { scale: 1.25, opacity: 0, duration: 14, ease: 'power1.out' }, 74 + i * 4);
        });
        endTL(tl, 100, 'S8');

        impulse.attach(tl, 74, stage, { amp: 4, rot: 0.15, onFire: () => audio.sfx('bell') });

        const setImgScale = gsap.quickSetter(img, 'scale');
        anims.animator(sec, (t) => {
          setImgScale(1 + vl.a * (0.012 + 0.012 * Math.sin(t * 0.9)));
        });
        seaDrive(sec, () => vl.a);
      }

      /* ───── S9 · Тиша ───── */
      {
        const b = $('.bricks__img');
        gsap.fromTo(
          b,
          { clipPath: 'inset(0% 100% 0% 0%)', opacity: 0.25 },
          {
            clipPath: 'inset(0% 0% 0% 0%)',
            opacity: 1,
            ease: 'none',
            scrollTrigger: { trigger: '.bricks', start: 'top 90%', end: 'top 46%', scrub },
          },
        );

        const sec = $('#listen');
        const beats = $$('.beat', sec);
        const stage9 = $('.stage', sec);
        const lb = $('.listenbox', sec);
        const vig = $('.vig', sec);
        const ll = { a: 1 };

        // Синхронізуємо центр віньєтки .vig із реальним положенням фігури ченця (фікс P2)
        fits.fitBox(lb, stage9, 2 / 3, 0.56, 0.5, ({ W, H: Hh, rw, rh, left, top }) => {
          const vx = ((left + rw * 0.56) / Math.max(1, W)) * 100;
          const vy = ((top + rh * 0.62) / Math.max(1, Hh)) * 100;
          vig.style.setProperty('--vx', `${vx.toFixed(1)}%`);
          vig.style.setProperty('--vy', `${vy.toFixed(1)}%`);
        });
        lampDrive(sec, () => ll.a);

        const tl = pin(sec);
        tl.fromTo(vig, { scale: 2.2 }, { scale: 0.72, duration: 100 }, 0)
          .fromTo(lb, { scale: 1 }, { scale: 1.1, duration: 100 }, 0)
          .fromTo(ll, { a: 1 }, { a: 0.12, duration: 100, ease: 'power2.in' }, 0)
          .fromTo($('.edge--t', sec), { opacity: 1 }, { opacity: 0, duration: 10 }, 0);

        beat(tl, beats[0], 10, 58);
        beat(tl, beats[1], 62, 100, { hold: true });
        endTL(tl, 100, 'S9');

        const last = $('.last__line');
        gsap.fromTo(last, { opacity: 0, y: 24 }, {
          opacity: 1,
          y: 0,
          duration: 0.9,
          ease: 'power2.out',
          scrollTrigger: { trigger: last, start: 'top 88%', toggleActions: 'play none none reverse' },
        });
        $$('.colophon p').forEach((p, i) => {
          gsap.fromTo(p, { opacity: 0 }, {
            opacity: i ? 0.65 : 0.78,
            duration: 1.6,
            scrollTrigger: { trigger: p, start: 'top 98%', toggleActions: 'play none none reverse' },
          });
        });
      }
    });

    fits.run();
    ScrollTrigger.refresh();
    bgDriver.apply(scrollY);

    window.__p = (v, secId = null) => {
      scroll.gotoProgress(v, secId);
      ScrollTrigger.update();
      bgDriver.apply(scrollY);
      anims.renderFrozen();
    };

    cleanup = () => {
      ctx.revert();
      controls.destroy();
      bgDriver.destroy();
      fits.destroy();
      drift.destroy();
      atmoList.forEach((a) => a.destroy());
      anims.destroy();
      scroll.destroy();
    };

    return scroll;
  };

  let currentScroll = mount(matchMedia('(prefers-reduced-motion: reduce)').matches);

  const restoreWhenReady = () => currentScroll.restoreScroll(dbg);
  document.fonts?.ready.then(() => { ScrollTrigger.refresh(); restoreWhenReady(); });
  addEventListener('load', () => { ScrollTrigger.refresh(); restoreWhenReady(); });

  // Перезбирання сцени лише при зміні ширини чи орієнтації (ігноруємо висоту адресного рядка на телефонах)
  let lastW = innerWidth;
  let lastPortrait = innerHeight > innerWidth;
  let resizeTimer = 0;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const portrait = innerHeight > innerWidth;
      if (innerWidth === lastW && portrait === lastPortrait) return;
      lastW = innerWidth;
      lastPortrait = portrait;
      currentScroll = mount(matchMedia('(prefers-reduced-motion: reduce)').matches);
    }, 180);
  });

  watchReducedMotion((reduced) => {
    currentScroll = mount(reduced);
  });

  addEventListener('pagehide', () => {
    stopPrefetch();
    audio.destroy();
    quality.destroy();
  });
}
