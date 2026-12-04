// Єдина система скролу, синхронізації Lenis ↔ ScrollTrigger, швидкості прокрутки та дебагу (?p=, ?sec=, ?shot, ?fps).
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export function parseDebugParams() {
  const q = new URLSearchParams(location.search);
  const pRaw = parseFloat(q.get('p'));
  return {
    p: Number.isFinite(pRaw) ? clamp(pRaw) : null,
    sec: q.get('sec') || null,
    shot: q.has('shot'),
    fps: q.has('fps'),
  };
}

/**
 * Створює координатор прокрутки:
 * - без подвійного згладжування (Lenis lerp 0.12 + мінімальний scrub 0.14 на миші);
 * - експоненційно згладжена швидкість прокрутки `velocity` (-1..1);
 * - переходи без відкату (`jumpTo`) та відновлення позиції при reload.
 */
export function createScroll({ reduced = false, onVelocity } = {}) {
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  let lenis = null;

  if (fine && !reduced) {
    lenis = new Lenis({ lerp: 0.12, wheelMultiplier: 0.94, smoothWheel: true, syncTouch: false });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.lagSmoothing(0);
  }

  const scrubValue = reduced ? true : fine ? 0.14 : 0.32;

  const jumpTo = (y) => {
    if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
    else window.scrollTo({ top: y, behavior: 'instant' });
    ScrollTrigger.update();
  };

  const onRefresh = () => lenis?.resize();
  ScrollTrigger.addEventListener('refresh', onRefresh);

  let prevY = scrollY;
  let vel = 0;

  const tickerFn = (time, dt) => {
    if (lenis) lenis.raf(time * 1000);
    const d = Math.min(Math.max(dt || 16, 4), 100);
    const y = scrollY;
    const raw = clamp((y - prevY) / d / 2.2, -1, 1);
    prevY = y;
    vel += (raw - vel) * (1 - Math.exp(-d / 140));
    if (Math.abs(vel) < 1e-4) vel = 0;
    onVelocity?.(vel, d);
  };
  gsap.ticker.add(tickerFn);

  const gotoProgress = (p, secId = null) => {
    const v = clamp(p);
    if (secId) {
      const el = document.getElementById(secId);
      if (el) {
        const rect = el.getBoundingClientRect();
        const top = rect.top + scrollY;
        const span = Math.max(1, el.offsetHeight - innerHeight);
        jumpTo(top + span * v);
        return;
      }
    }
    const max = Math.max(1, ScrollTrigger.maxScroll(window));
    jumpTo(max * v);
  };

  const restoreScroll = (dbg) => {
    if (dbg.p !== null || dbg.sec) {
      gotoProgress(dbg.p ?? 0, dbg.sec);
      return;
    }
    const key = 'scroll:' + location.pathname;
    const nav = performance.getEntriesByType?.('navigation')[0]?.type;
    let y = NaN;
    try {
      if (nav === 'reload' || nav === 'back_forward') y = parseFloat(sessionStorage.getItem(key));
      addEventListener('pagehide', () => { try { sessionStorage.setItem(key, String(scrollY)); } catch {} });
    } catch {}
    if (y > 0 && !location.hash) jumpTo(y);
    else if (nav === 'reload' && !location.hash) jumpTo(0);
  };

  return {
    get lenis() { return lenis; },
    get velocity() { return vel; },
    fine,
    scrubValue,
    jumpTo,
    gotoProgress,
    restoreScroll,
    destroy() {
      gsap.ticker.remove(tickerFn);
      ScrollTrigger.removeEventListener('refresh', onRefresh);
      lenis?.destroy();
      lenis = null;
    },
  };
}
