// Спільні примітиви побудови сцен: таймлайни без переповнення, біти без багів ресайзу,
// фізичні імпульси, паралакс камери, кешований fitBox і синхронний драйвер тла/глибини.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const flick = (t, k = 1) =>
  0.84 + 0.07 * Math.sin(t * 7.3 * k) + 0.05 * Math.sin(t * 12.9 * k + 1.7) + 0.03 * Math.sin(t * 23.1 * k + 0.4);
export const breath = (t) => Math.sin(t * 0.9) * 0.5 + Math.sin(t * 0.37 + 1.3) * 0.5;

/** Реєстр безперервних анімацій: активні лише поки секція в кадрі (та вмикають .on для CSS). */
export function createAnimatorRegistry({ frozen = false, getVelocity = () => 0, onTick } = {}) {
  const list = [];

  const animator = (el, fn) => {
    const a = { on: false, fn };
    list.push(a);
    ScrollTrigger.create({
      trigger: el,
      start: 'top bottom',
      end: 'bottom top',
      onToggle: (s) => {
        a.on = s.isActive;
        el.classList.toggle('on', a.on);
        if (frozen && a.on) fn(0, 16, 0);
      },
    });
    return a;
  };

  const tick = (time, dt) => {
    const t = frozen ? 0 : time;
    const d = Math.min(dt || 16, 100);
    const vel = getVelocity();
    for (const a of list) if (a.on) a.fn(t, d, vel);
    onTick?.(d, Math.abs(vel) > 0.01);
  };

  gsap.ticker.add(tick);
  return {
    animator,
    renderFrozen() { for (const a of list) if (a.on) a.fn(0, 16, 0); },
    destroy() { gsap.ticker.remove(tick); list.length = 0; },
  };
}

/** Закріплена сцена з єдиним scrub. Без invalidateOnRefresh — перебудова йде через gsap.context(). */
export function safePinTL(sec, { scrub = 0.14 } = {}) {
  return gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: sec, start: 'top top', end: 'bottom bottom', scrub },
  });
}

/** Завершує таймлайн на рівні len (100); у dev попереджає про вихід твінів за межі секції. */
export function endTL(tl, len = 100, label = '') {
  if (import.meta.env?.DEV && tl.duration() > len + 0.01) {
    console.warn(`[story] Таймлайн ${label} перевищує ${len}: ${tl.duration().toFixed(2)}`);
  }
  return tl.set({}, {}, len);
}

/**
 * Текстовий «удар» (beat): з'являється на a, зникає на b.
 * visible: явний set + fromTo, тому при реверсі чи перебудові заголовок гарантовано лишається видимим.
 */
export function beat(tl, el, a, b, { f = 4, hold = false, visible = false } = {}) {
  if (!el) return;
  if (visible) {
    tl.set(el, { opacity: 1, y: 0 }, 0);
    if (!hold) {
      tl.fromTo(el, { opacity: 1, y: 0 }, { opacity: 0, y: -24, duration: f, ease: 'power1.in', immediateRender: false }, b - f);
    }
  } else {
    tl.fromTo(el, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: f, ease: 'power1.out' }, a);
    if (!hold) {
      tl.to(el, { opacity: 0, y: -24, duration: f, ease: 'power1.in' }, b - f);
    }
  }
}

/** Фізичні затухаючі імпульси (здриг тиші, удар лопати, дзвін) при перетині порога вперед. */
export function createImpulse({ reduced = false } = {}) {
  const attach = (tl, at, target, { amp = 9, rot = 0.4, scale = 1, haptic = null, onFire } = {}) => {
    let last = -1;
    let armed = true;
    let cooldown = 0;
    tl.eventCallback('onUpdate', (() => {
      const prev = tl.eventCallback('onUpdate');
      return function updateImpulse() {
        prev?.call(this);
        const t = tl.time();
        const now = performance.now();
        if (t < at * 0.75) armed = true;
        if (armed && last >= 0 && last < at && t >= at && now - cooldown > 420) {
          armed = false;
          cooldown = now;
          onFire?.();
          try { if (haptic && !reduced && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(haptic); } catch {}
          if (!reduced && target) {
            gsap.fromTo(
              target,
              { x: 0, y: 0, rotation: 0, scale: 1 },
              {
                keyframes: [
                  { x: -amp, y: amp * 0.55, rotation: -rot, scale, duration: 0.05 },
                  { x: amp * 0.85, y: -amp * 0.5, rotation: rot * 0.8, scale: 1 + (scale - 1) * 0.7, duration: 0.06 },
                  { x: -amp * 0.6, y: amp * 0.35, rotation: -rot * 0.5, scale: 1 + (scale - 1) * 0.4, duration: 0.07 },
                  { x: amp * 0.35, y: -amp * 0.2, rotation: rot * 0.25, scale: 1, duration: 0.08 },
                  { x: -amp * 0.14, y: amp * 0.08, rotation: 0, scale: 1, duration: 0.1 },
                  { x: 0, y: 0, rotation: 0, scale: 1, duration: 0.16 },
                ],
                ease: 'power1.out',
                overwrite: 'auto',
              },
            );
          }
        }
        last = t;
      };
    })());
  };
  return { attach };
}

/** Плавний мікро-паралакс від курсора (на миші) або легкого дихання (на високій якості). */
export function createCameraDrift({ reduced = false, getQuality = () => 'high' } = {}) {
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  let tx = 0, ty = 0, x = 0, y = 0;

  const onMove = (e) => {
    tx = (e.clientX / Math.max(1, innerWidth)) * 2 - 1;
    ty = (e.clientY / Math.max(1, innerHeight)) * 2 - 1;
  };
  if (fine && !reduced) addEventListener('pointermove', onMove, { passive: true });

  const sample = (t, dt, vel = 0) => {
    if (reduced || getQuality() === 'low') { x = 0; y = 0; return { x: 0, y: 0 }; }
    const atten = 1 - Math.min(0.68, Math.abs(vel));
    const k = 1 - Math.exp(-Math.min(dt, 100) / 260);
    if (fine) {
      x += (tx * atten - x) * k;
      y += (ty * atten - y) * k;
    } else if (getQuality() === 'high') {
      x = Math.sin(t * 0.24) * 0.16 * atten;
      y = Math.cos(t * 0.19) * 0.12 * atten;
    } else {
      x = 0; y = 0;
    }
    return { x, y };
  };

  return {
    sample,
    destroy() { if (fine && !reduced) removeEventListener('pointermove', onMove); },
  };
}

/** Кешовані виміри контейнерів зображень (cover + object-position) без reflow у кадрі. */
export function createFitManager() {
  const list = [];

  const fitBox = (box, stage, aspect, px, py, onMeasure) => {
    const fn = () => {
      if (!box || !stage) return;
      const W = stage.clientWidth;
      const H = stage.clientHeight;
      let cx = 0, cw = W;
      if (W / Math.max(1, H) > 1) { cw = (H * 2) / 3; cx = W - W * 0.07 - cw; }
      const rh = Math.max(H, cw / aspect);
      const rw = rh * aspect;
      const left = cx + (cw - rw) * px;
      const top = (H - rh) * py;
      Object.assign(box.style, { width: `${rw}px`, height: `${rh}px`, left: `${left}px`, top: `${top}px` });
      onMeasure?.({ W, H, rw, rh, left, top, cx, cw });
    };
    list.push(fn);
    return fn;
  };

  const measureBox = (el, onMeasure) => {
    const fn = () => {
      if (!el) return;
      onMeasure({ w: el.clientWidth, h: el.clientHeight });
    };
    list.push(fn);
    return fn;
  };

  const run = () => list.forEach((f) => f());
  ScrollTrigger.addEventListener('refreshInit', run);

  return {
    fitBox,
    measureBox,
    run,
    destroy() { ScrollTrigger.removeEventListener('refreshInit', run); list.length = 0; },
  };
}

/**
 * Єдиний драйвер тла (--bg, --bg-rgb, theme-color), глибини лота й віньєтки.
 * Синхронізується в тому ж тику, що й ScrollTrigger.
 */
export function createBgDepthDriver({ states, onState } = {}) {
  const root = document.documentElement;
  const gauge = document.querySelector('.gauge');
  const lot = document.querySelector('.gauge__lot');
  const vig = document.querySelector('.vignette');
  const topbar = document.querySelector('.topbar');
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  const setLotY = lot ? gsap.quickSetter(lot, 'y', 'px') : null;

  let marks = [];
  let gaugeH = 1;
  let lastBg = '';
  let topY = scrollY;

  const measure = () => {
    const sy = scrollY;
    marks = [...document.querySelectorAll('[data-bg]')].map((el) => {
      const r = el.getBoundingClientRect();
      const [a, b] = el.dataset.bg.split(' ');
      const [d0, d1] = el.dataset.depth.split(' ').map(Number);
      return {
        id: el.id || '',
        top: r.top + sy,
        h: Math.max(1, r.height),
        a: states[a],
        b: states[b],
        span: +(el.dataset.bgSpan || 1),
        d0,
        d1,
      };
    });
    if (gauge) gaugeH = Math.max(1, gauge.clientHeight - 13);
  };

  const topbarState = (y) => {
    if (!topbar) return;
    if (y < innerHeight * 0.5 || y < topY - 6) topbar.classList.remove('is-hidden');
    else if (y > topY + 6) topbar.classList.add('is-hidden');
    if (Math.abs(y - topY) > 6) topY = y;
  };

  const onFocusIn = () => topbar?.classList.remove('is-hidden');
  topbar?.addEventListener('focusin', onFocusIn);

  const apply = (y) => {
    if (!marks.length) return;
    const ref = y + innerHeight * 0.5;
    let m = marks[marks.length - 1];
    for (const k of marks) if (ref < k.top + k.h) { m = k; break; }
    const p = clamp((ref - m.top) / m.h);
    let q = clamp(p / m.span);
    q = q * q * (3 - 2 * q);
    const c = m.a.map((v, i) => Math.round(v + (m.b[i] - v) * q));
    const s = `rgb(${c[0]},${c[1]},${c[2]})`;
    if (s !== lastBg) {
      lastBg = s;
      root.style.setProperty('--bg', s);
      root.style.setProperty('--bg-rgb', `${c[0]} ${c[1]} ${c[2]}`);
      root.classList.toggle('bg-dark', 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] < 120);
      if (metaTheme) metaTheme.setAttribute('content', s);
    }
    const d = m.d0 + (m.d1 - m.d0) * p;
    setLotY?.(d * gaugeH);
    if (vig) vig.style.opacity = (0.12 + 0.88 * Math.pow(d, 1.3)).toFixed(3);
    if (gauge) gauge.style.opacity = (clamp(y / (innerHeight * 0.65)) * 0.92).toFixed(3);

    const maxScroll = Math.max(1, ScrollTrigger.maxScroll(window));
    onState?.({ depth: d, sectionId: m.id, progress: clamp(y / maxScroll), bgRgb: c });
  };

  const onRefresh = () => { measure(); apply(scrollY); };
  ScrollTrigger.addEventListener('refresh', onRefresh);
  const st = ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate: (s) => { const y = s.scroll(); apply(y); topbarState(y); },
  });
  measure();
  apply(scrollY);

  return {
    apply,
    destroy() {
      st.kill();
      ScrollTrigger.removeEventListener('refresh', onRefresh);
      topbar?.removeEventListener('focusin', onFocusIn);
    },
  };
}
