import { defineConfig } from 'vite';

// <x-img n="назва" w="1536" h="1024" class="..." alt="..." eager sizes="..."></x-img>
// -> <img> із srcset на public/art/<назва>-900.webp / -1800.webp (+ onerror -> .missing)
// Вертикальна версія для телефона: m="назва-m" mw="1080" mh="1920" [mmedia="(max-width: 699px)"]
// -> <picture><source media=… srcset=…><img …></picture>; за замовчуванням media = (max-aspect-ratio: 3/4)
function xImg() {
  return {
    name: 'x-img',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html.replace(/<x-img\s+([^>]*?)><\/x-img>/g, (_, attrs) => {
          const a = {};
          attrs.replace(/([\w-]+)(?:="([^"]*)")?/g, (m, k, v) => { a[k] = v ?? true; return m; });
          const n = a.alpha ? a.n + '-a' : a.n;
          const eager = a.eager === true;
          const set = (x) => `/art/${x}-900.webp 900w, /art/${x}-1800.webp 1800w`;
          const source = a.m ? `<source media="${a.mmedia || '(max-aspect-ratio: 3/4)'}" srcset="${set(a.m)}" sizes="100vw" width="${a.mw}" height="${a.mh}">` : '';
          const img = `<img class="${a.class || ''}" src="/art/${n}-900.webp" ` +
            `srcset="/art/${n}-900.webp 900w, /art/${n}-1800.webp 1800w" sizes="${a.sizes || '100vw'}" ` +
            `width="${a.w}" height="${a.h}" alt="${a.alt || ''}" ` +
            (eager ? 'fetchpriority="high" decoding="async" ' : 'loading="lazy" decoding="async" ') +
            `onerror="this.classList.add('missing')">`;
          return source ? `<picture>${source}${img}</picture>` : img;
        });
      },
    },
  };
}

// Vite ставить crossorigin на <link rel=stylesheet>; при відкритті dist/*.html як файлу (file://) через це блокуються
// стилі й сторінка розвалюється. Без атрибута стилі вантажаться звичайним запитом — і з file://, і з сервера.
function noCrossoriginCss() {
  return {
    name: 'no-crossorigin-css',
    apply: 'build',
    transformIndexHtml: { order: 'post', handler: (html) => html.replace(/<link rel="stylesheet" crossorigin /g, '<link rel="stylesheet" ') },
  };
}

// Шрифти з @fontsource беруться з CSS, тож без підказки браузер дізнається про них пізно: текст спершу малюється запасним
// шрифтом і «стрибає» при заміні (особливо помітно при переході між сторінками). Підставляємо <link rel=preload> для основних
// гарнітур тих CSS, що підключені на сторінці: Garamond 500 (прямий і курсив) та Cormorant SC 500 (кирилиця + латиниця), лише woff2.
function preloadFonts() {
  const WANT = /cormorant-(garamond|sc)-(cyrillic|latin)-500-(normal|italic)-[\w-]+\.woff2$/;
  return {
    name: 'preload-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html;
        const fonts = new Set();
        for (const [, href] of html.matchAll(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)"/g)) {
          const css = ctx.bundle[href];
          if (!css || css.type !== 'asset') continue;
          for (const [, f] of String(css.source).matchAll(/url\(([^)]*?\.woff2)\)/g)) {
            const file = f.replace(/^["']|["']$/g, '').replace(/^\.\//, '');
            if (WANT.test(file)) fonts.add(file.startsWith('assets/') ? file : `assets/${file.split('/').pop()}`);
          }
        }
        if (!fonts.size) return html;
        const tags = [...fonts].map((f) => `<link rel="preload" href="./${f}" as="font" type="font/woff2" crossorigin>`).join('\n  ');
        return html.replace('</head>', `  ${tags}\n</head>`);
      },
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [xImg(), noCrossoriginCss(), preloadFonts()],
  server: { port: 5174, strictPort: true, allowedHosts: ['.e2b.app'] },
  preview: { port: 5175, strictPort: true, allowedHosts: ['.e2b.app'] },
  build: {
    target: 'es2020', chunkSizeWarningLimit: 600,
    rollupOptions: { input: { home: 'index.html', story: 'more-pid-lavroyu.html', about: 'about.html', notFound: '404.html' } },
  },
});
