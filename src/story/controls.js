// Навігація та контроль темпу (орієнтир SBS The Boat):
// 1) інтерактивний лот I–VIII із переходами через .veil;
// 2) режим автопрокрутки (миттєво віддає керування читачу);
// 3) клавіатурні переходи по розділах;
// 4) попереднє завантаження зображень наступної секції.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const FADE_MS = 230;

/** Попереднє завантаження й декодування кадрів наступної секції при вході в поточну. */
export function initPrefetcher() {
  const sections = [...document.querySelectorAll('#story > header, #story > section')];
  const prefetched = new WeakSet();

  const warm = (sec) => {
    if (!sec || prefetched.has(sec)) return;
    prefetched.add(sec);
    sec.querySelectorAll('img').forEach((img) => {
      if (img.loading === 'lazy') img.loading = 'eager';
      if (!img.complete) img.decode?.().catch(() => {});
    });
  };

  // Одразу прогріваємо S1 (розріз землі) після першого кадру
  requestAnimationFrame(() => warm(sections[2]));

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const idx = sections.indexOf(e.target);
      if (idx >= 0) {
        warm(sections[idx]);
        warm(sections[idx + 1]);
      }
    }
  }, { rootMargin: '20% 0px' });

  sections.forEach((s) => io.observe(s));
  return () => io.disconnect();
}

export function createControls({ chapters = [], cues = [], jumpTo, audio, reduced = false } = {}) {
  const gauge = document.querySelector('.gauge');
  const marksWrap = gauge?.querySelector('.gauge__marks');
  const label = gauge?.querySelector('.gauge__label');
  const autoBtn = document.querySelector('[data-auto]');
  const soundBtn = document.querySelector('[data-sound]');

  // ---- 1. Побудова зарубок розділів на лоті
  let ticks = [];
  const veil = document.querySelector('.veil') || (() => {
    const v = document.createElement('div');
    v.className = 'veil';
    v.setAttribute('aria-hidden', 'true');
    document.body.append(v);
    return v;
  })();

  const jumpThroughVeil = (el) => {
    if (!el) return;
    stopAuto();
    if (reduced) {
      jumpTo(el.getBoundingClientRect().top + scrollY);
      return;
    }
    veil.classList.add('is-on');
    setTimeout(() => {
      const y = el.getBoundingClientRect().top + scrollY;
      jumpTo(y);
      requestAnimationFrame(() => requestAnimationFrame(() => veil.classList.remove('is-on')));
    }, FADE_MS);
  };

  const layoutMarks = () => {
    if (!marksWrap) return;
    const max = Math.max(1, ScrollTrigger.maxScroll(window));
    ticks.forEach(({ btn, el }) => {
      const y = el.getBoundingClientRect().top + scrollY;
      const pct = Math.min(98, Math.max(2, (y / max) * 100));
      btn.style.top = `${pct.toFixed(2)}%`;
    });
  };

  if (marksWrap && chapters.length) {
    marksWrap.innerHTML = '';
    ticks = chapters.map((ch) => {
      const el = document.getElementById(ch.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gauge__tick';
      btn.setAttribute('aria-label', `${ch.num}. ${ch.title}`);
      btn.dataset.num = ch.num;
      btn.addEventListener('click', () => jumpThroughVeil(el));
      const showTip = () => { if (label) { label.textContent = `${ch.num} · ${ch.title}`; label.style.top = btn.style.top; label.classList.add('is-on'); } };
      const hideTip = () => label?.classList.remove('is-on');
      btn.addEventListener('mouseenter', showTip);
      btn.addEventListener('focus', showTip);
      btn.addEventListener('mouseleave', hideTip);
      btn.addEventListener('blur', hideTip);
      marksWrap.append(btn);
      return { ...ch, el, btn };
    });
    layoutMarks();
    ScrollTrigger.addEventListener('refresh', layoutMarks);
  }

  let activeIdx = -1;
  const setActiveChapter = (sectionId) => {
    const idx = ticks.findIndex((t) => t.id === sectionId);
    if (idx === -1 || idx === activeIdx) return;
    activeIdx = idx;
    ticks.forEach((t, i) => t.btn.classList.toggle('is-active', i === idx));
  };

  // ---- 2. Режисерська автопрокрутка (Cinema Mode: плавні переходи + паузи для читання)
  let autoOn = false;
  let phase = 'glide';
  let elapsed = 0;
  let startY = 0;
  let targetY = 0;
  let glideDur = 1;
  let cueIdx = 0;
  let resolved = [];

  const setAutoUI = (on) => {
    autoOn = on;
    if (autoBtn) {
      autoBtn.setAttribute('aria-pressed', String(on));
      autoBtn.classList.toggle('is-on', on);
      const txt = autoBtn.querySelector('.tool-btn__txt');
      if (txt) txt.textContent = on ? 'Пауза' : 'Авто';
    }
  };
  const stopAuto = () => { if (autoOn) setAutoUI(false); };

  const resolveCues = () => {
    const max = Math.max(1, ScrollTrigger.maxScroll(window));
    const list = [];
    for (const c of cues) {
      const el = document.querySelector(c.sel);
      if (!el) continue;
      const top = el.getBoundingClientRect().top + scrollY;
      let y = top;
      if (typeof c.p === 'number') {
        const span = Math.max(0, el.offsetHeight - innerHeight);
        y = top + span * c.p;
      } else if (c.align === 'center') {
        y = top - (innerHeight - el.offsetHeight) / 2;
      } else {
        y = top - (c.offset || 0);
      }
      y = Math.min(max, Math.max(0, Math.round(y)));
      if (!list.length || y > list[list.length - 1].y + 8) {
        list.push({ y, glide: c.glide ?? 1.6, hold: c.hold ?? 3.2 });
      }
    }
    return list;
  };

  const beginCue = (idx, first = false) => {
    if (idx >= resolved.length) { stopAuto(); return; }
    cueIdx = idx;
    const c = resolved[idx];
    startY = scrollY;
    targetY = c.y;
    const dist = Math.abs(targetY - startY);
    glideDur = first ? Math.max(0.45, Math.min(c.glide, dist / 480)) : Math.max(0.3, c.glide);
    elapsed = 0;
    phase = 'glide';
  };

  const autoTick = (_, dt) => {
    if (!autoOn || reduced || document.hidden) return;
    const max = Math.max(1, ScrollTrigger.maxScroll(window));
    const dtSec = Math.min(dt || 16, 80) / 1000;

    if (!resolved.length) {
      // Резервний плавний хід для майбутніх історій без таблиці кадрів
      if (scrollY >= max - 2) { stopAuto(); return; }
      jumpTo(Math.min(max, scrollY + 210 * dtSec));
      return;
    }

    const c = resolved[cueIdx];
    if (!c) { stopAuto(); return; }

    elapsed += dtSec;
    if (phase === 'glide') {
      const u = Math.min(1, elapsed / glideDur);
      const e = 0.5 - 0.5 * Math.cos(Math.PI * u);
      jumpTo(startY + (targetY - startY) * e);
      if (u >= 1) {
        if (c.hold > 0) {
          phase = 'hold';
          elapsed = 0;
        } else {
          beginCue(cueIdx + 1);
        }
      }
    } else if (elapsed >= c.hold) {
      beginCue(cueIdx + 1);
    }
  };
  gsap.ticker.add(autoTick);

  const onAutoClick = () => {
    if (reduced) return;
    if (autoOn) { stopAuto(); return; }
    const max = Math.max(1, ScrollTrigger.maxScroll(window));
    if (scrollY >= max - 40) return;
    resolved = resolveCues();
    if (resolved.length) {
      const nextIdx = resolved.findIndex((c) => c.y > scrollY + 14);
      if (nextIdx === -1) return;
      beginCue(nextIdx, true);
    }
    setAutoUI(true);
  };
  autoBtn?.addEventListener('click', onAutoClick);

  // Миттєва зупинка автопрокрутки при будь-якій дії користувача
  const onUserInput = (e) => {
    if (!autoOn) return;
    if (e.target?.closest?.('[data-auto]')) return;
    stopAuto();
  };
  const onUserKey = (e) => {
    if (autoOn && ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Space', ' ', 'Home', 'End'].includes(e.key)) {
      stopAuto();
    }
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if ((e.altKey && e.key === 'ArrowDown') || (!e.altKey && !e.ctrlKey && !e.metaKey && e.key === 'j')) {
      const next = ticks[Math.min(ticks.length - 1, Math.max(0, activeIdx + 1))];
      if (next?.el) { e.preventDefault(); jumpThroughVeil(next.el); }
    } else if ((e.altKey && e.key === 'ArrowUp') || (!e.altKey && !e.ctrlKey && !e.metaKey && e.key === 'k')) {
      const prev = ticks[Math.max(0, activeIdx - 1)];
      if (prev?.el) { e.preventDefault(); jumpThroughVeil(prev.el); }
    }
  };
  addEventListener('wheel', onUserInput, { passive: true });
  addEventListener('touchstart', onUserInput, { passive: true });
  addEventListener('keydown', onUserKey);

  // ---- 3. Кнопка звуку (Lyria / Web Audio)
  const onSoundClick = async () => {
    if (!audio) return;
    const on = await audio.toggle();
    if (soundBtn) {
      soundBtn.setAttribute('aria-pressed', String(on));
      soundBtn.classList.toggle('is-on', on);
    }
  };
  soundBtn?.addEventListener('click', onSoundClick);

  return {
    setActiveChapter,
    stopAuto,
    destroy() {
      gsap.ticker.remove(autoTick);
      ScrollTrigger.removeEventListener('refresh', layoutMarks);
      autoBtn?.removeEventListener('click', onAutoClick);
      soundBtn?.removeEventListener('click', onSoundClick);
      removeEventListener('wheel', onUserInput);
      removeEventListener('touchstart', onUserInput);
      removeEventListener('keydown', onUserKey);
    },
  };
}
