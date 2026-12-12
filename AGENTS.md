# AGENTS.md — cityLegends

Instructions for AI coding agents (Codex, Claude Code, Cursor, Copilot, Jules, …) working in this repository.
Human-oriented docs live in `README.md`; this file holds what an agent needs to work safely and in the project's style.
Keep it current: when you change a command, a path or a convention, update this file in the same change.

## 1. Project overview

**«Дивопис» — легенди українських міст** (working name; domain `dyvopys.com`, pending registration) — a visual-first anthology of Ukrainian city legends. Each legend is a hand-drawn
scroll story: the reader scrolls and the scene moves with the text (layers, camera, light). Static site, no backend.

- Home (`/`): engraved panorama → camera flies through a gate → corridor → announcement of the newest legend; below it, static sections
  (next legend teaser, catalog `#all`, upcoming cities).
- Story pages (`/<slug>.html`): one per legend. Live now: `more-pid-lavroyu.html` («Море під Лаврою», Київ, XVII ст.).
- Simple pages: `about.html` («Про проєкт») and `404.html` (served by the host for unknown URLs; it has `<base href="/">`
  so relative assets work at any depth — keep it). Both use `src/page.js|page.css`; shared tokens and top bar live in `src/base.css`, the site footer in `src/foot.css`.
- Delivery reference: SBS *The Boat* — follow its **principles** (scroll-driven reveal, text inside the frame, pauses), not its look.
- Product spec: `docs/legends-site-spec.md` (Ukrainian). Read it before product or UX decisions.

## 2. Commands

Run from the repo root. Requirements: Node 24+ (`.nvmrc`), npm; Python 3.12+ with `pip install -r requirements.txt` for `scripts/*.py`; `codex` CLI only to generate new art.
CI: `.github/workflows/build.yml` runs `npm ci && npm run build` on every push to `dev` and every PR. Remote: https://github.com/uanvi/cityLegends (public; default branch `dev`).

| Task | Command |
|---|---|
| Install | `npm install` |
| Dev server | `npm run dev` → http://localhost:5174/ |
| Production build | `npm run build` → `dist/` |
| Serve the build | `npm run preview` → http://localhost:5175/ |
| Art PNG → WebP | `npm run images` (`art/*.png` → `public/art/<name>-900|1800.webp`) |
| Rebuild home hero layers | `npm run hero` (= `python scripts/hero-compose.py` + `npm run images`) |
| Re-register hero cutouts | `python scripts/hero-register.py > art/Hero/registration.json` (~1 min; then fix `mountains` by hand, see §7) |
| Icons, manifest, social previews | `npm run meta` (`scripts/meta-assets.mjs` → `public/favicon.*`, `icon-*.png`, `site.webmanifest`, `og/*.jpg`) |
| Cut out a find | `python scripts/cutout.py --all` or `<name>[:k[:x,y;x,y]]` (`art/sources/<name>.png` → `art/<name>-cut.png`; 1024×1024, 84% fill, zero-halo) |
| Phone versions of full-screen art | `bash scripts/gen-mobile-art.sh [story\|404]` (→ `art/sources/*-m.png`, then copy to `art/` and `npm run images`) |
| Public deploy (Cloudflare) | `npm run deploy` (build + `wrangler deploy -c wrangler.public.jsonc` → https://dyvopys.com; publishes — ask first; `scripts/deploy-guard.mjs` refuses unless on a clean `dev`, see §10) |
| Analytics report | `npm run stats [-- days]` (needs `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` with Account Analytics: Read) |
| Generate story audio stems (Lyria) | `npm run audio:lavra` (requires `GEMINI_API_KEY`; outputs `public/audio/lavra-*.mp3` + `manifest.json`) |

Launch configs for agents with a preview tool: `.claude/launch.json` (`city-legends` → 5174, `city-legends-preview` → 5175).
There is no linter or test runner yet; see §8 for how changes are verified.

## 3. Tech stack

- **Vite** multi-page build (`vite.config.js`, `build.rollupOptions.input`), `base: './'` (relative URLs everywhere).
- **Vanilla ES modules**, no UI framework. Runtime deps: `gsap` + `ScrollTrigger`, `lenis` (smooth wheel, mouse/trackpad only), `@fontsource/cormorant-garamond`, `@fontsource/cormorant-sc`.
- Rendering: DOM/CSS layers (story) and **Canvas 2D** (home hero). The spec mentions WebGL2 as a goal — do not switch renderers without asking.
- Dev only: `sharp` (image pipeline), Python scripts for art processing.

## 4. Project structure

```
index.html                 home page (markup + inline <head> mode bootstrap)
about.html, 404.html       simple pages (no scroll scenes)
more-pid-lavroyu.html      story «Море під Лаврою»
src/home.js|home.css       home: gate scene (canvas), feature, catalog
src/main.js|style.css      story engine + styles («Море під Лаврою»)
src/story/                 reusable story modules: scroll, engine, quality, textures, atmosphere, audio, controls
src/page.js|page.css       «Про проєкт» and 404
src/base.css               shared tokens, reset, top bar (imported by home.css and page.css)
src/foot.css               site footer, shared by all pages incl. stories (imported by base.css and style.css)
src/transitions.css        page-to-page View Transitions + in-page fade veil + `.plate` (brand «Читати» frame) — imported by base.css and style.css
src/assets/ornaments/      brand ornaments (section opener arch, engraved divider, read frame) used as CSS masks/border-image
public/brand/              brand mark for <img> (header-ivory.svg = monogram «Д» as the initial + «ивопис»)
art/dyvopys-brand-elements/ brand source set (local only, like all of art/): mark, icons, ornaments, README
src/anchors.js             softAnchors(): in-page anchor links fade through the veil instead of jumping
src/hero-layers.json       GENERATED by scripts/hero-compose.py — layer rects on the 1930×815 hero canvas
src/hero-layers-m.json     phone hero (1080×1920): plane rects, depths and the gate door path (from art/Hero-m/artwork.js)
art/                       PNG masters that ship (converted by npm run images). NOT in git (.gitignore) — local only, backed up separately
art/sources/               source drawings that do NOT ship (finds on white, input for cutout.py)
art/telegram/              social/Telegram announcement images that do NOT ship (never put them in art/ root: npm run images converts every art/*.png)
art/Hero/                  hero sources: clean layer cutouts, mockup Hero.png, registration.json, generated ground plate
art/Hero-m/                phone hero sources: 1080×1920 layers, original demo (portal.js), README; planes ship as public/art/gm-plane-0N.webp
public/art/                GENERATED WebP — never edit by hand (committed, so CI builds without Python/sharp conversion)
public/                    also: robots.txt, sitemap.xml, llms.txt, .well-known/tdmrep.json, icons, site.webmanifest, og/*.jpg
LICENSE.md                 rights: legends are public heritage; adaptation, art, design and code are authorial
scripts/                   art pipeline (images.mjs, hero-*.py, cutout.py, gen-*.sh)
docs/                      spec, competitor analysis, story briefs
.claude/skills/            agent workflows: create-legend-story, legend-art (see §12)
.claude/launch.json        dev/preview launch configs
dist/                      build output (git-ignored)
```

## 5. Architecture you must respect

**Two modes per page.**
- *Scene* — `html.fx`: pinned/sticky sections, parallax, canvas. All motion CSS is scoped under `.fx`.
- *Static article* — no `.fx`: the same text and images in normal flow. Default CSS must produce a readable article.
- The inline script in each page's `<head>` adds `.fx` only if the browser supports modules (`'noModule' in HTMLScriptElement.prototype`),
  `prefers-reduced-motion` is off and `?static` is absent. Each page module sets `window.__scene = true`; if it never runs
  (`file://`, blocked script, network error), the `DOMContentLoaded` fallback removes `.fx`. Keep this contract on every page.

**Scroll → frame** (home pattern; use it for new scenes). Read progress every frame from the ScrollTrigger instance (`st.progress`),
lerp it (`cur += (target - cur) * 0.12`) in `gsap.ticker`, then render from `cur`. Do not rely only on `onUpdate` — reloads mid-page
and programmatic jumps must land on the right frame. The story drives its sections with scrubbed GSAP timelines instead.

**Home hero (`src/home.js`).**
- All hero art shares one canvas space, **1930 × 815**. Layer rects come from `src/hero-layers.json`; depth/parallax per layer is `DEPTH`.
- `frame(w, h, p)` = camera (scale, aim, shear). `PH` = scene phases (approach, aperture, corridor push, darkening, announcement).
  Scroll progress maps to scene phase through `flow()` (speeds through the first metres of the corridor); if you change `FLOW_SKIP`,
  change `.fx .gate` height in `home.css` to match (`100svh + 280svh × FLOW_C`). `?p=` takes scroll progress, not phase.
- Gate constants `T`, `GLOW`, `VP`, `LANTERN`, `APERTURE` are measured on the current art. If the gate or corridor art changes, re-measure them.
- The canvas pauses painting off-screen (IntersectionObserver) and caps pixel count (`D`); keep both.
- Camera bounds and corridor zoom use smooth min/max (`smin`, `smax`, `pmax`) — hard `Math.min/max/clamp` there caused visible jerks.
  Scroll smoothing is time-based (`1 - exp(-dt/τ)`), not per-frame.
- Wheel/trackpad scrolling is free (no scroll-jacking), with soft detents (Lenis `virtualScroll` → `wheelGuide`) stopping a single gesture
  at the announcement, «Наступна легенда» and `#all`. Inside `.gate`, an idle-settle timer (`trySettle`, both desktop and touch) completes
  mid-corridor rests smoothly to `0` or `st.end` so readers are never stranded in the empty tunnel; any user input cancels it immediately.
  `g-corridor`/`g-corridor-m` preload in parallel with the exterior layers, `.feature__img` reveals via GPU `clip-path`, and `.beyond`/`#all`
  have a light scrubbed zoom (transform only, content never hidden).

**Phone hero (portrait, width/height ≤ 0.75 = `PORTRAIT`).** A separate vertical composition (`g-exterior-m`, planes `gm-plane-0N`,
tunnel `g-corridor-m`) drawn by `paintM()`/`frameM()` in `home.js`: full-screen cover → zoom into the door (planes separate a little)
→ the tunnel shows inside `DOOR.path` → push towards `M_VP` with the lantern glow at `M_LANTERN`. Same `PH` phases and announcement.
Only the set for the current orientation is loaded. The CSS still (`.gate__still`, `<x-img m=…>`) must match `frameM(…, 0)`;
the media query `(max-aspect-ratio: 3/4)` in `home.css` must match `PORTRAIT`. Bounds use `softLim` (smooth, exact at start).

**Phone versions of full-screen images.** `<x-img … m="name-m" mw mh [mmedia]>` renders a `<picture>` with a vertical source
(default media `(max-aspect-ratio: 3/4)`). Used for the gate still, the «Наступна легенда» teaser, the story title and the 404 background.

**Story (`src/main.js`).** One block per section (`S0 … S9`), each a GSAP timeline on a `.pin` section with `--len` (scroll length in svh).
Background colour and depth gauge are driven by `data-bg` / `data-depth` / `data-tone` attributes on sections.

**Navigation transitions.** Between pages: cross-document View Transitions (`@view-transition` in `src/transitions.css`, imported by
`base.css` and `style.css` — every page must include it). Inside a page (`#all`, «На початок» = `href="#"`): `softAnchors()` from
`src/anchors.js` fades through a dark `.veil` instead of jumping; pages with Lenis pass their own instant `jump`. Do not replace it with
smooth scrolling (it would fast-forward the gate scene). Cards and the read button keep their «paper circle» (`data-dive`).

**Brand.** The mark is the monogram «Д» (arch cut-out = the gate) acting as the first letter, followed by «ивопис» — never put a plain
«Д» after the monogram. In headers it is an inline SVG with `fill="currentColor"` (the bar switches ink/ivory); in the footer it is
`public/brand/header-ivory.svg`. Two monogram finishes: **engraved** (hairline cuts, from `brand/social-lockup-*.svg`) only where the
monogram is large (≳ 80–100 px tall: social previews, covers, print); **plain** everywhere small (header, footer, favicon, icons) —
sub-pixel hairlines turn to grey mush there. Ornaments are bronze: `--bronze` on dark, `--bronze-ink` on paper; the lamp colour stays for light and
actions. Action plates (`.plate`) use the brand read-frame. Icons and social previews come from `npm run meta` (brand set + art). Social networks cache previews by URL: after regenerating an `og/*.jpg`, bump its `?v=N` in that page's `og:image`.

**Images.** Write `<x-img n="name" w h class alt sizes [eager] [alpha]>` in HTML; the Vite plugin expands it to `<img srcset>` pointing at
`public/art/<name>-900|1800.webp`. `alpha` selects the `-a` variant (see `ISOLATED` in `scripts/images.mjs`).

## 6. Conventions

- **Language.** All user-facing text (UI, titles, captions, alt, `README.md`, docs for the client) is **Ukrainian**. Talk to the user in Ukrainian.
  Code comments are in Ukrainian (existing convention); this file is English for tool compatibility.
- **JS:** ES modules, 2-space indent, single quotes, semicolons, `const` by default, small pure helpers (`clamp`, `lerp`, `smooth`, `posMod`).
  No `Math.random()` in render loops — use the seeded `rng` (mulberry32). Time-based motion uses periodic functions (`sin`), not accumulation.
- **CSS:** design tokens in `:root` (`--paper`, `--soot`, `--lamp`, `--abyss`, `--parch`, `--base` …); BEM-like names (`block__el--mod`);
  `svh` for viewport heights; text sizes scale with `--base` (use `em`, not fixed `rem`, for small labels).
- **Assets:** never hand-edit `public/art/` or `src/hero-layers.json`; change the source and regenerate. Paths stay relative (`./`, `art/`).
- **Placeholders** («≈ 7 хв», upcoming-legend hooks) must stay visibly honest and marked in comments until the client provides content.
- **Every page `<head>`:** title «… · Дивопис», description, `canonical` (`https://dyvopys.com/…`), `robots`, `tdm-reservation`, icons, manifest, Open Graph + Twitter card (copy from an existing page).

## 7. Content and art rules

- **Do not invent** legend texts, the site name, sources, or dates — the client provides them (spec). Use honest placeholders meanwhile.
- **Legend label = place + century**, never an exact year: «Київ · XVII ст.» in the catalog, titles, `<title>`/OG and `llms.txt`.
  The year may stay inside the legend text and in the source citation. Unknown century → ask, do not guess.
- **Legends are fiction.** Never "fact-check" or "correct" invented historical details inside a legend.
- **Do not name places in art you were not told about.** E.g. the hero's right-hand monastery is not confirmed to be the Lavra.
- **Hero layers must be clean, whole cutouts** (`art/Hero/*.png`). Automatically split layers (seams, smeared fills, halos) break under parallax.
  Far layers are mirror-padded beyond the canvas edges in `hero-compose.py` (`PAD`) so camera shifts never reveal a hard edge.
- `art/Hero/registration.json`: `mountains` is placed by hand (`s=1, x=0, y=0`); automatic search fails on it because it is occluded.
- **Rights** (`LICENSE.md`): legends themselves are public heritage — never claim them; the literary adaptation, illustrations, staging and design are authorial.
  Footers carry the © line. Do not paste third-party texts or images without the user's confirmation of rights.
- **Robots and agents:** search engines, AI search and user-triggered agents are allowed; AI-training crawlers are disallowed in `public/robots.txt`.
  Keep `robots.txt`, `llms.txt`, `tdmrep.json` and the `tdm-reservation` meta consistent when changing the policy (ask the user first).
- New generated art goes through `codex` (`scripts/gen-*.sh`) with the existing style prompts; process cutouts with `scripts/cutout.py`.

## 8. Verification (definition of done for any visual change)

1. `npm run build` passes.
2. Check every touched page in a real browser at **1440×900** and **375×812**, in scene mode and with `?static`: zero console errors, nothing overlapping.
3. Scene debugging:
   - Home: `?p=0.4` opens the gate scene at a progress; `?p=0.4&shot` freezes it (then `__p(0.6)` in the console); `?holes` paints gaps between hero layers magenta; `?fps` shows the live FPS + quality tier HUD.
   - Story: `?p=0.5`, `?sec=sea&p=0.5`, `?shot` (freezes time & exposes `__p(v, secId)`), `?fps` (shows live FPS + quality tier HUD). `?static` works on every page.
4. For hero/art changes, also scrub the whole scroll and move the mouse to the screen edges (parallax extremes).
5. Spec quality bar: 60 FPS on a mid-range phone, fast first frame (LCP image `eager` + `fetchpriority`), full story text in HTML,
   keyboard-reachable links, readable contrast. Verified so far: Chromium/Edge only; Safari and Firefox are untested.

Report honestly what was and was not verified.

## 9. Boundaries

**Always:** keep both page modes working; update this file and `README.md` when commands, paths or conventions change; regenerate derived files instead of editing them.

**Ask first:** adding or upgrading dependencies; changing page slugs/URLs, the site name or the robots/AI policy; switching the renderer (e.g. to WebGL); deleting or moving files in `art/`, `art/sources/`, `art/Hero/`; adding large binaries; anything that publishes (deploy, creating a remote repo, posting).

**Never:** commit or push unless the user asks; commit `node_modules/`, `dist/`, `logs/` or secrets; load runtime assets from external hosts (fonts and libraries are bundled); invent content (see §7).

## 10. Git

- **Branches.** `dev` = exactly what is deployed on https://dyvopys.com (`npm run deploy` is run only from `dev`). All work happens
  in feature branches cut from `dev` (`feat/…`, `fix/…`, agent worktrees `claude/…`); never commit directly to `dev`. To ship:
  rebase/merge the feature branch onto the current `dev`, `npm run build`, verify (§8), fast-forward `dev` to it, then deploy from `dev`.
  Before starting a feature, branch from the latest `dev`, not from an old feature branch. There is no `main`. Unshipped work-in-progress lives in `feat/…` branches
  (e.g. `feat/na-plechakh`, `feat/home-atlas` — old bases, rebase onto `dev` before continuing). Remove a feature branch and its worktree once it is in `dev`.
- `art/` (PNG masters, ~110 MB) is deliberately **not** in git — it lives only on the author's machine with a separate
  backup. Everything the site needs is committed: `public/art/` WebP and generated `src/hero-layers.json`. Never delete `art/` files:
  they cannot be restored from the repository.
- Small focused commits with an imperative summary line; build output and generated WebP follow the source change in the same commit. All git commit subjects and bodies are written in English.

## 11. Known gotchas

- Opening `dist/*.html` via `file://` runs no modules → the static article is shown (by design). Use `npm run preview` to see scenes.
- Vite adds `crossorigin` to stylesheet links; the `noCrossoriginCss` plugin strips it so the static fallback stays styled under `file://`.
- Windows: `sharp` can hold file handles — `scripts/images.mjs` disables its cache and unlinks targets before writing. Renaming/moving the
  project folder fails while an agent session's working directory is inside it.
- `vite preview` serves `dist/` — rebuild before checking it.

## 12. Workflows (skills)

Step-by-step workflows live in `.claude/skills/` (Claude Code loads them as skills; other agents should read the `SKILL.md` directly):

- `.claude/skills/create-legend-story/` — a new legend from questions and script to page, home integration and verification
  (+ `story-template.html`). **Starts with blocking questions to the user — ask them before any work.**
- `.claude/skills/legend-art/` — generating and processing images: prompt anatomy, image types, parallax-layer rules, QA
  (+ `prompts.md`). **Also starts with blocking questions.**

Short version of adding a legend (details in the skill):


1. Create `<slug>.html` (copy the `<head>` mode bootstrap verbatim), add it to `build.rollupOptions.input` in `vite.config.js`.
2. Add art to `art/`, run `npm run images`; reference it with `<x-img>`.
3. Story script/styles: reuse `src/main.js|style.css` patterns (sections, `data-bg`, `.fx`-scoped motion, static fallback rules).
4. Site navigation: top bar (`.topbar`), the colophon (source line, «← Усі легенди» to `./#all`, next legend) and the shared site
   footer `.foot` (brand, links, © line; styles in `src/foot.css`). The © line lives only in the footer.
5. SEO/social: full `<head>` meta set, an `og` image (`scripts/meta-assets.mjs`), new `<url>` in `public/sitemap.xml`, entry in `public/llms.txt`.
6. Home: add the catalog card (`#all`; states: `card--live` link · `card--soon` «Готується» = the announced next legend only · `card--planned` «Планується»); if it becomes the newest legend, update the gate `.feature`, the first-screen read button
   (`.intro__read` text and `href`) and move the previous one to «Наступна легенда»/catalog.
7. Verify per §8.

## 13. Public deploy and analytics (Cloudflare Workers)

- Production is the Worker `dyvopys` (`wrangler.public.jsonc`): static `dist/` on custom domains `dyvopys.com` + `www.dyvopys.com`. Domain in meta/sitemap/llms is `dyvopys.com`.
  Default `html_handling` 307-redirects `/x.html` → `/x`; canonical stays `…/x.html` (works, but keep in mind).
- Analytics is first-party and anonymous: `src/analytics.js` (imported by every page entry) → `POST /api/e` → `worker/public.js` → Analytics Engine dataset `dyvopys_events`.
  No cookies, no IDs, no IP/UA stored; off outside `dyvopys.com`, with DNT/GPC and with `?p=`/`?shot`. Events: view, depth (25/50/75/100), sec (story section id), end (`#last` reached = finished),
  click, leave (engaged seconds). New story: give its sections `id`s and a final `#last` so the funnel and «дочитали» work. Do not add third-party analytics scripts.
- Only `/api/*` runs the Worker (`run_worker_first`); everything else is served straight from assets.
- Private preview (before-launch invite-only copy): Worker `dyvopys-preview` (`wrangler.jsonc`, `worker/preview-gate.js`, `npm run deploy:private`); `ACCESS_KEY` is a Worker secret, never in git. Keep its `robots.txt: Disallow /` policy separate from the public one.
- Caching and fonts: Workers serve assets with `max-age=0, must-revalidate` by default, so `public/_headers` sets `immutable` for hashed `/assets/*` and 1 day + SWR for `/art|brand|og/*` (art names are not hashed — a changed image can lag up to a day). `preloadFonts()` in `vite.config.js` injects `<link rel=preload>` for the Cormorant 500 woff2 files (normal + italic, latin + cyrillic) into every page to avoid the font swap jump between pages; do not rely on `font-display: swap` alone.
- Cloudflare's zone-level Web Analytics auto-injection (`static.cloudflareinsights.com/beacon.min.js`) is a dashboard setting, not our code; it contradicts the no-external-hosts rule — keep it off.
