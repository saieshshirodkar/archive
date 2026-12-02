# Archive — saiesh-archive

Personal media catalog for books, animanga, movies, and TV shows. React 19 + Vite 8 managed by Vite+ (`vp`), deployed on Vercel.

**This file is mostly about the data workflow.** Most requests are "add this" or "rate this". Read Workflow before touching `src/data/`.

## Stack

- Vite+ 1.8 (`vp`) manages Vite 8 core (`@voidzero-dev/vite-plus-core`), Node, and the package manager; React 19, plain JSX, no TypeScript
- `@vitejs/plugin-react` wrapped in `lazyPlugins` in `vite.config.js`; Vite+ core recommends it over the SWC plugin here
- One client-rendered app in `src/App.jsx`; no SSR, no routing, no data fetching
- Google Fonts: Geist + Geist Mono
- Python dev via `uv` (`pyproject.toml`, dev dep `ruff`), venv at `.venv/`
- Bun remains the package manager (`bun.lock`); use `vp install`, `vp add`, `vp check`, `vp build`. Never npm directly
- `vp` runs built-in tools (format, lint, test, build); `vpr` runs a package.json script. The Python tests are a script, so use `vpr test`, not `vp test`
- Deployed on Vercel via `vercel --prod`

## Layout

```
/
├── AGENTS.md               # This file
├── index.html              # Vite entry: fonts, favicon, #root, noscript
├── vite.config.js          # vite-plus defineConfig: staged/fmt/lint + lazy React plugin
├── package.json            # scripts delegate dev/build/preview to vp
├── bun.lock                # JS lockfile
├── .vite-hooks/            # Vite+ Git hook dispatcher (pre-commit runs vp staged)
├── vercel.json             # cache headers only; Vercel detects Vite
├── .vercelignore           # keeps scripts/, tests/, config and Python files out of the upload
├── src/
│   ├── main.jsx            # ReactDOM.createRoot + global CSS import
│   ├── App.jsx             # all UI, tabs, cards, back-to-top
│   ├── styles/app.css      # tokens first, one file
│   └── data/               # books.json, animanga.json, movies.json, shows.json
├── public/
│   ├── favicon.svg         # plain SVG glyph for the tab
│   └── assets/covers/      # books/, anime/, movies/, shows/ — 400px webp q80
├── scripts/                # archive.py + add/check/cover/query/rate/remove/reorder
├── tests/                  # unittest suite for scripts/ (stdlib only)
├── pyproject.toml          # uv project, dev = ruff
└── uv.lock
```

`.vercel/` and `dist/` are generated state and gitignored.

## Frontend (`src/App.jsx`, `src/styles/app.css`)

React 19 with hooks. All four JSON files are imported at build time, so there is no fetch, cache, loading, or error state. Derived values (`entries`, `stats`) are computed during render, never stored in state. Window listeners live in effects with cleanup; DOM measurement lives in `useLayoutEffect`. Module-scope subcomponents (`Tabs`, `Card`, `BackToTop`) avoid remounts.

Keep these behaviors:

- **Boot:** `useState(savedCategory)` reads `localStorage` before first render, so the pill, grid, and ARIA state agree on load and refresh. No post-mount category change on boot.
- **Switch:** 160ms opacity ramp only (`.4→1`) from the `switch-in` keyframes on `.book-grid`. No translate, stagger, or fade-out. The reduced-motion media query collapses it.
- **Render:** `entries.map()` over the selected array; `<section key={category}>` remounts the grid for the fade. `smoothTop()` animates scrolling with `requestAnimationFrame` easing (420ms, cancelable by wheel/touch), instant under reduced motion. No CSS `scroll-behavior:smooth`; `overflow-anchor:none;`, `history.scrollRestoration='manual'`, scroll to top on switch.
- **Scroll performance:** `content-visibility:auto` on cards needs `--card-intrinsic` close to real card height or the scrollbar jitters; the 540px breakpoint uses 360px for the two-column phone layout. Don't add CSS smooth scroll back — it doesn't affect wheel input and fights the rAF easing.
- **Images:** first 4 eager (`decoding=sync`, `fetchPriority=high`), rest lazy/async. Covers fill the grid column: `display:block; width:100%` with `aspect-ratio:2/3` + `object-fit:cover`. Every `<img>` carries `width`/`height` from its entry.
- **States:** only empty (`No books yet`) and success. Data is local, so loading/error states are dead code; don't reintroduce them.
- **Tilt:** `tiltFor()` derives `--r` from a hash of id+title, stable across renders. Never `Math.random()`.
- **Tabs:** ARIA tablist, roving tabindex, indicator via `getBoundingClientRect()`, first placement transition-free, re-measure on resize/orientationchange/fonts-ready/ResizeObserver, pill-to-pill slide uses the inline cubic transition. Stats come from the selected array, hidden ≤640px. The tablist keeps `--radius-pill:9999px` and back-to-top stays circular; stats and retry use an 8px radius. Not everything is a pill.
- **CSS:** `:root` owns all responsive values; `@media (max-width:640px)` overrides tokens only (except hiding `.stats` and clipping `.logo` ≤640px). Grid breakpoints 1100px→3 cols, 820px→2 cols; tilt halves ≤540px; `--tab-px:10px` ≤360px. New responsive value = token + override, not new selector. Spacing on the 4px grid; one easing curve, `--ease-pill: cubic-bezier(0.16,1,0.3,1)` (the pill's original springy curve); mono metadata uses `font-variant-numeric: tabular-nums`. No colored glows, colored shadows or drop shadows on covers.
- **Media query order:** descending by breakpoint (1100 → 820 → 640 → 540 → 360). With `max-width` queries the narrowest must come last or its `:root` overrides get beaten by the wider block.
- **State container:** `.empty-state` needs `grid-column: 1 / -1`, or it gets trapped in the first grid column.
- **Mobile:** html 112.5%→100%, tab height 44px minimum. Keep `viewport-fit=cover`, `env()` with `0px` fallback, horizontal padding in `.container` only, `overflow-wrap:break-word` + `minmax(0,1fr)`. The `<h1>` stays in the accessibility tree on mobile via clip, not `display:none`.

Adding a category means updating `CATEGORIES`, the `DATA` map in `App.jsx`, and the Python `CATEGORIES` dict.

### Design reasons

Dials: `ENERGY 2 / RHYTHM 2 / MOTION 1` (lavender cover grid, per-card tilt, hover + fade only).

- Lavender + Geist = Catppuccin-style minimal, lets covers carry the color.
- Geist Mono for index/rating/dates = metadata reads as data, not decoration.
- Gold only on 10/10 = one accent for the one thing worth flagging. No glow, colored shadow or aura; gold text and a hairline only.
- Pill tabs = simple chrome, circular back-to-top only.
- Hairline separators stay quiet behind covers; text contrast is AA.
- Lucide chevron-up = single 18px icon at 1.5 stroke, relevance is "scroll to top".
- Per-card tilt = calm random rotate with no drift, halved on small screens.

## Data rules

- `id` = 1-indexed array position. Every write renumbers via `normalise()`. Never trust old ids.
- Key order fixed per category:
  - books/animanga: `id, title, author, rating_text, cover_url, year, width, height`
  - movies: `id, title, year, date_watched, rating_text, cover_url, width, height`
  - shows: `id, title, rating_text, cover_url, width, height` (never `author`, `date_watched` or `year`)
- `rating_text` always `X/10` or `X.Y/10`. **No TBR.** Empty rating is invalid now.
- `date_watched` movies only, `DD-MM-YYYY`; the renderer shows it in the author line when present. Written through `format_watched()`, so `1-2-2020` lands as `01-02-2020`.
- Titles are unique per category. `add.py` refuses a duplicate and `reorder.py --rename` refuses a target that already exists.
- `cover_url` relative path. Animanga lives in `public/assets/covers/anime/`, not `animanga/`. Always `400px` wide webp q80, `cover.py` verifies width.
- Ordering: movies sorted by `date_watched` oldest first; books/animanga/shows append in insertion order. Shows order is user-placed, don't sort.

## Workflow

```bash
websearch "<title> release year author"   # never guess title/author/year

uv run python scripts/add.py --cat <cat> --title "<title>" --rating <8|8.5> \
    [--year <year>] [--author "<author>"] [--cover-url "<url>"]
uv run python scripts/check.py
# deploy only when asked: vercel --prod
```

`--rating` is required. `--year` required for books/animanga/movies, ignored for shows. `--author` required for books/animanga. `--date` movies only, defaults to today IST. `--slug` for disambiguation. Covers always user-supplied URL, never hunt yourself.

- Movies year = theatrical. Animanga = anime first broadcast if aired else serialization. Books = publication. Shows carry no year, no author.
- Rating an entry: `uv run python scripts/rate.py --cat <cat> --title "<title>" --rating <n> [--exact] [--position <id>]`. In place by default; `--position` moves. Find is case-insensitive substring; add `--exact` for short titles (`Baki`, `Bastard`).
- Movies are ordered by `date_watched`, so they take no positional moves. `rate.py --cat movies --date DD-MM-YYYY` sets the watch date and re-sorts. `reorder.py --position/--before/--after` refuses movies for the same reason.
- Read-only: `uv run python scripts/query.py find|top|latest|show`. Always search all four categories before saying missing. `latest` = highest ids, not array tail (same thing now, but keep meaning).
- IST today: `uv run python scripts/query.py date`. Never use UTC/system date. Explicit user date always wins.
- MangaDex UUID URLs: `api.mangadex.org/manga/<uuid>?includes[]=author&includes[]=artist` for canonical title/year when web search fails.
- Validate: `uv run python scripts/check.py` runs same checks as `save()` (ids sequential, key order, cover set equality both ways, dup `cover_url`, rating parse, movies sorted).

## Scripts

Run from repo root with `uv run`. `archive.py` is shared lib (not executed directly).

| script       | use                                              |
| ------------ | ------------------------------------------------ |
| `archive.py` | paths, load/save, lookup, move, validate         |
| `add.py`     | add one entry + cover                            |
| `check.py`   | validate all four                                |
| `cover.py`   | install cover / `--audit`                        |
| `query.py`   | `date/find/top/latest/show`                      |
| `rate.py`    | rate in place / `--position` / `--date` (movies) |
| `reorder.py` | move / rename / `--sort` (not movies)            |
| `remove.py`  | delete entry + cover                             |

`save()` validates **before** writing, then writes through a temp file and `os.replace()`. A failed validation never reaches disk, so a bad command can't leave the repo broken.

Format and lint JS with `vp check --fix` / `vp check` (Vite+ oxlint + oxfmt). Python still uses Ruff: line length 88, rules E4/E7/E9/F/UP/EXE.

## Tests

`tests/test_archive.py`, stdlib `unittest`, no network. Run it after touching anything in `scripts/`:

```bash
uv run python -m unittest discover -s tests
```

Covers `move()` in both directions, the `--before`/`--after` anchor math, `normalise()`, rating/date/slug parsing, every `validate_entries()` rule, `save()` atomicity, and the CLI behaviour of `add`/`rate`/`reorder` (including the refusals). The CLI tests redirect `archive.ROOT`/`DATA_DIR`/`COVERS_DIR` at a temp dir, so they never touch the real `src/data/`.

## Gotchas

- Covers: always browser UA `-A "Mozilla/5.0"` (gstatic, amazon, penguin, district, storyblok, redd.it reject otherwise). Extension lies sometimes, `file` tells truth. Amazon `_V1_FMjpg_UX1000_` and `_V1_` both work. gstatic thumbnails ~452x678, Wikipedia ~238x370 still upscale to 400. Strip `?utm_source=...` on wikimedia. Read the cover when user title is a guess, then search to confirm author/year. Poster brand can mislead platform (`Sapne vs Everyone` mX = Prime), disambiguate same-title by year/network.
- Slugs kebab-cased, `'`/`!`/`:` dropped, spaces→`-`. Variants get suffix only when needed (`baki-2018`, `tokyo-ghoul-re`).
- Titles: user spellings often wrong, web search wins, fix silently + one line note. Collisions: `Bastard`/`Bastard!!`, `Baki` variants, `Tokyo Ghoul` vs `Tokyo Ghoul:re`, `Dragon Ball` variants. Some titles are films not manga, check category first. Adaptations separate entries (`Verity` book + film).
- Rating `7/5` is rejected; ratings are out of 10 only. `normalise_rating()` takes bare numbers (`8`, `8.5`) and stores `X/10`.
- Deploy = Vercel only (`vercel --prod`). Confirm the production URL in CLI output before stopping. Push/commit need own words ("push", "commit"), never implied by deploy. Data edits never auto-deploy.
- Project is linked through `.vercel/project.json` (gitignored). `vercel whoami` checks auth; if the link is missing, `vercel link --yes --project saiesh-archive` restores it. Project name owns `saiesh-archive.vercel.app`.
- `vercel.json` carries the cache policy: `/assets/(.*)` is `max-age=300, must-revalidate` so a `cover.py --force` replacement lands within five minutes. Never add `immutable` or long `stale-while-revalidate` to covers — that is what forced hard refreshes. Data is bundled into the JS at build time, so there is no `/data/` endpoint and no `no-store` rule.
- `.vercelignore` is a deny-list, not a replacement for Vercel's defaults. Keep `index.html`, `vite.config.js`, `src/` and `public/` uploadable (Vite needs the source at build time); keep `scripts/`, `tests/`, `AGENTS.md`, Python and project config out. Without it, `.env.local` and the whole repo would ship.
- User checks UI in browser. `vp check`, `vp build` and `check.py` are enough for a quick pass; `vpr doctor` gives React feedback. A headless browser run is a useful supplement, but it is not a substitute for the user's own look at the page.
- Never `pkill -f` a pattern in your own command. Capture `$!`, `kill $PID`.
- No comments in JS/CSS code. Scripts: minimal comments only when needed, code should read clearly.
- `.env.local` holds a legacy Vercel token, gitignored, never commit/share. `.vercelignore` excludes it from uploads. Live Vercel auth lives in `~/.local/share/com.vercel.cli/`, outside the repo.
- Brand is plain `Archive` (`favicon.svg` glyph only, no service worker, no grain).
- Covers are stored 400px wide webp q80, rendered at grid-column width (cropped to 2:3 via object-fit). User declined 240px resize (12-10-2026). Don't shrink again.
- `user-select:none` is global (`*`), intentional.

## Commands

```bash
vp install                                                                 # install deps (bun under the hood)
vp dev                                                                     # dev server
vp build                                                                   # production build
vp preview                                                                 # preview dist/
vp check                                                                   # format + lint + type errors
vpr doctor                                                                 # React Doctor feedback
vpr test                                                                   # Python tests + data validation
vercel --prod                                                              # deploy
vercel whoami                                                              # auth check
uv run python scripts/check.py                                             # validate data
uv run python scripts/query.py date                                        # IST today
uv run python -m unittest discover -s tests                                # test scripts/
uv run ruff check scripts/ tests/ && uv run ruff format --check scripts/ tests/   # lint
```

Prod: https://saiesh-archive.vercel.app
