// Посилання в межах сторінки (#all, «На початок» = href="#"): замість миттєвого стрибка — коротке затемнення:
// сторінка тоне в темряві (.veil, стилі в transitions.css), переходить на місце й проявляється.
// Плавну прокрутку тут свідомо не робимо: дорога від верху головної до каталогу — уся сцена брами,
// прокрутка прогнала б її за секунду, як прискорене відео.
// Посилання на інші сторінки, з модифікаторами, data-descend і data-dive (свої переходи) не чіпаємо.
// Хто вимкнув анімації в системі — звичайний миттєвий перехід браузера.

const FADE_OUT = 240; // мс — як .veil.is-on у transitions.css

/**
 * @param {object} [o]
 * @param {(y: number) => void} [o.jump]  миттєво стати на y (сторінки з Lenis передають свою прокрутку)
 * @param {(y: number) => void} [o.after] після стрибка, ще під завісою (напр. одразу поставити сцену в потрібний кадр)
 */
export function softAnchors({ jump, after } = {}) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const veil = document.createElement('div');
  veil.className = 'veil';
  veil.setAttribute('aria-hidden', 'true');
  document.body.append(veil);
  const go = jump || ((y) => window.scrollTo({ top: y, behavior: 'instant' }));
  let busy = false;

  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.hasAttribute('data-descend') || a.hasAttribute('data-dive') || a.target) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || url.pathname !== location.pathname || url.search !== location.search) return;
    if (!a.getAttribute('href').includes('#')) return;
    const id = decodeURIComponent(url.hash.slice(1));
    const el = id ? document.getElementById(id) : null;
    if (id && !el) return; // невідомий якір — хай браузер робить своє

    e.preventDefault();
    if (busy) return;
    busy = true;
    veil.classList.add('is-on');
    setTimeout(() => {
      const y = el ? el.getBoundingClientRect().top + window.scrollY : 0;
      go(y);
      after?.(y);
      history.pushState(null, '', id ? '#' + id : location.pathname + location.search);
      if (el) { // фокус — туди, куди перейшли (клавіатура й зчитувачі екрана)
        if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
        el.focus({ preventScroll: true });
      }
      // два кадри — щоб нове місце встигло намалюватися під завісою
      requestAnimationFrame(() => requestAnimationFrame(() => { veil.classList.remove('is-on'); busy = false; }));
    }, FADE_OUT);
  });
}
