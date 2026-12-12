# Дивопис — легенди українських міст

Сайт-антологія мальованих скрол-історій про легенди українських міст. Головна — гравюра-панорама, з якої камера заходить у браму й коридором веде до анонсу нової легенди; далі — каталог. Кожна легенда — окрема скрол-історія.

> Назва «Дивопис» і домен **dyvopys.com** — робочі (домен очікує реєстрації). Задача й принципи — `docs/legends-site-spec.md`.
> Права й умови використання — `LICENSE.md`.

## Запуск

```powershell
npm install
npm run dev        # http://localhost:5174/
npm run build      # збірка в dist/
npm run preview    # зібрана версія: http://localhost:5175/
npm run meta       # іконки, site.webmanifest і прев'ю для соцмереж → public/
```

Середовище: Node 24 (`.nvmrc`); для `scripts/*.py` — Python 3.12+ і `pip install -r requirements.txt`. CI (`.github/workflows/build.yml`) на кожну зміну робить `npm ci && npm run build`.

Гілки: `dev` — рівно те, що зараз задеплоєно на https://dyvopys.com; деплой (`npm run deploy`) — лише з `dev`: `scripts/deploy-guard.mjs` зупиняє його на іншій гілці або за незакомічених змін. Розробка — у фіча-гілках від свіжого `dev` (`feat/…`, `fix/…`); готову гілку переносимо на `dev`, збираємо, перевіряємо, пересуваємо `dev` і деплоїмо. Код — https://github.com/uanvi/cityLegends (гілка за замовчуванням `dev`). Незавершене лежить у фіча-гілках (`feat/na-plechakh`, `feat/home-atlas`).

Сторінки:

| Адреса | Файл | Скрипт |
|---|---|---|
| `/` | `index.html` | `src/home.js`, `src/home.css` |
| `/more-pid-lavroyu.html` | `more-pid-lavroyu.html` | `src/main.js`, `src/style.css` |
| `/about.html` | `about.html` | `src/page.js`, `src/page.css` |
| будь-яка неіснуюча | `404.html` | `src/page.js`, `src/page.css` (має `<base href="/">`) |

`dist/` — повністю статичний сайт: його можна викласти на будь-який статичний хостинг. Відкривати `dist/*.html` подвійним кліком (`file://`) можна, але тоді браузер не запускає модулі — показується статична версія без анімації.

## Режими сторінок

- **Сцена (`.fx`)** — закріплення, паралакс, полотно. Вмикається, якщо браузер підтримує модулі й у системі не ввімкнено зменшення руху.
- **Статична стаття** — без `.fx`: той самий текст і ілюстрації звичайним потоком. Її отримують reduced-motion, старі браузери та випадки, коли скрипт сцени не запустився (запобіжник у `<head>`).

Параметри для перевірки:

- `?static` — примусово статична версія;
- `?p=0.4` — відкрити сцену брами (головна) на певному прогресі;
- `?p=0.4&shot` — заморозити кадр (для знімків; у консолі `__p(0.6)` перемикає кадр);
- `?holes` (головна) — дірки між шарами героя фарбуються пурпуровим.

## Графіка

```
art/            PNG-майстри, що йдуть на сайт (npm run images → public/art/<назва>-900|1800.webp) — лише локально, не в git
art/sources/    джерела, що на сайт не йдуть: знахідки на білому (для scripts/cutout.py)
art/telegram/   картинки для анонсів у Telegram і соцмережах — на сайт не йдуть (не класти в корінь art/)
art/Hero/       джерела героя: чисті вирізки шарів, макет Hero.png, registration.json
public/art/     згенеровані webp — не редагувати вручну
```

`<x-img n="назва" w h class alt sizes eager>` у HTML розгортається плагіном у `vite.config.js` в `<img>` із `srcset` на `public/art/<назва>-900/1800.webp`.

### Герой головної

Шари — чисті вирізки з `art/Hero/`, складені під макет `Hero.png`:

1. `python scripts/hero-register.py > art/Hero/registration.json` — знайти масштаб і позицію кожної вирізки (довго, ~1 хв; позицію гір виставлено вручну);
2. `npm run hero` — скласти шари `art/g-*.png`, зведений кадр `art/g-exterior.png`, `src/hero-layers.json` і сконвертувати в webp.

Шар «земля» (`g-04b-ground`) — згенерована підкладка-луки (`scripts/gen-hero-ground.sh` → `art/Hero/ground-src-a.png`), що лежить під усім, що рухається. Глибину шарів і реакцію на курсор задає `DEPTH` у `src/home.js`; фази прокрутки — `PH`.

### Знахідки (картки каталогу)

`scripts/gen-finds-art.sh` (codex) → `art/sources/<назва>.png` → `python scripts/cutout.py <назва>[:k[:x,y;…]]` → `art/<назва>-cut.png` → `npm run images`.

Потрібні Python 3 з `numpy` і `Pillow` (для `scripts/*.py`) та `codex` CLI (лише для генерації нової графіки).

## Нова легенда

Повний процес — скіл `.claude/skills/create-legend-story/` (питання перед стартом, сценарій, дизайн-система, збірка, перевірка);
зображення — скіл `.claude/skills/legend-art/` (промпти, типи зображень, правила шарів паралаксу, контроль якості). Коротко:

1. Сторінка `<slug>.html` за зразком `more-pid-lavroyu.html` (свої `src/*.js|css` або спільні), додати її в `build.rollupOptions.input` у `vite.config.js`.
2. Графіка в `art/`, `npm run images`.
3. Картка в каталозі `index.html` (`#all`); якщо вона нова — анонс у секції брами (`.feature`), попередню перенести в «Наступну легенду» чи каталог.
4. Наприкінці історії — посилання «← Усі легенди» (`./#all`).

## Пошук, соцмережі, роботи

- Кожна сторінка має `canonical`, Open Graph / Twitter-картку (`public/og/<сторінка>.jpg`, 1200×630), іконки й `site.webmanifest`.
- `public/robots.txt` — пошуковим системам і ШІ-пошуку можна все; збирачам даних для навчання моделей — заборонено.
- `public/sitemap.xml`, `public/llms.txt` (опис сайту й умови для агентів), `public/.well-known/tdmrep.json` + `<meta name="tdm-reservation">`
  (зарезервоване право на TDM).
- Нова сторінка → додати її в `sitemap.xml`, `llms.txt`, зробити `og`-зображення (`scripts/meta-assets.mjs`) і мета-теги за зразком.

## Документи

- `docs/legends-site-spec.md` — задача й принципи сайту;
- `docs/legends-site-competitors.md` — аналіз конкурентів;
- `docs/BRIEF-more-pid-lavroyu.md` — бриф першої історії «Море під Лаврою».
