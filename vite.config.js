import { defineConfig } from 'vite';

// <x-img n="назва" w="1536" h="1024" class="..." alt="..." eager sizes="..."></x-img>
// -> <img> із srcset на public/art/<назва>-900.webp / -1800.webp (+ onerror -> .missing)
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
          return `<img class="${a.class || ''}" src="/art/${n}-900.webp" ` +
            `srcset="/art/${n}-900.webp 900w, /art/${n}-1800.webp 1800w" sizes="${a.sizes || '100vw'}" ` +
            `width="${a.w}" height="${a.h}" alt="${a.alt || ''}" ` +
            (eager ? 'fetchpriority="high" decoding="async" ' : 'loading="lazy" decoding="async" ') +
            `onerror="this.classList.add('missing')">`;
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

export default defineConfig({
  base: './',
  plugins: [xImg(), noCrossoriginCss()],
  server: { port: 5174, strictPort: true },
  preview: { port: 5175, strictPort: true },
  build: {
    target: 'es2020', chunkSizeWarningLimit: 600,
    rollupOptions: { input: { home: 'index.html', story: 'more-pid-lavroyu.html', about: 'about.html', notFound: '404.html' } },
  },
});
