// Адаптивна якість рендеру + живий наглядач FPS + слухач prefers-reduced-motion.

const TIERS = ['high', 'medium', 'low'];

function detectInitialTier() {
  const saveData = navigator.connection?.saveData;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory;
  if (saveData || cores <= 2 || (mem && mem <= 2)) return 'low';
  if (cores <= 4 || (mem && mem <= 4)) return 'medium';
  return 'high';
}

/**
 * Контролер рівня якості: стежить за FPS під час активної прокрутки
 * й автоматично спрощує важкі шари, якщо кадри падають нижче 42 FPS.
 */
export function createQuality({ onChange, showFps = false } = {}) {
  const root = document.documentElement;
  let tier = detectInitialTier();
  root.dataset.q = tier;

  let hud = null;
  if (showFps) {
    hud = document.createElement('div');
    hud.className = 'fps-hud';
    hud.setAttribute('aria-hidden', 'true');
    document.body.append(hud);
  }

  let emaDt = 16.67;
  let lowStreakMs = 0;
  let hudTick = 0;

  const setTier = (next) => {
    if (next === tier) return;
    tier = next;
    root.dataset.q = tier;
    onChange?.(tier);
  };

  const sample = (dtMs, activeScroll) => {
    if (document.hidden || dtMs <= 0 || dtMs > 250) return;
    emaDt += (dtMs - emaDt) * 0.12;
    const fps = 1000 / Math.max(1, emaDt);

    if (activeScroll) {
      if (fps < 42) {
        lowStreakMs += dtMs;
        if (lowStreakMs >= 2500) {
          const idx = TIERS.indexOf(tier);
          if (idx < TIERS.length - 1) setTier(TIERS[idx + 1]);
          lowStreakMs = 0;
        }
      } else {
        lowStreakMs = Math.max(0, lowStreakMs - dtMs * 0.5);
      }
    } else {
      lowStreakMs = 0;
    }

    if (hud) {
      hudTick += dtMs;
      if (hudTick > 240) {
        hudTick = 0;
        hud.textContent = `${Math.round(fps)} fps · ${tier}`;
      }
    }
  };

  return {
    get tier() { return tier; },
    sample,
    destroy() { hud?.remove(); },
  };
}

/** Реакція на зміну налаштування prefers-reduced-motion у системі. */
export function watchReducedMotion(cb) {
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  const handler = () => cb(mq.matches);
  mq.addEventListener?.('change', handler);
  return () => mq.removeEventListener?.('change', handler);
}
