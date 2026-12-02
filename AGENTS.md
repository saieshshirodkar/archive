# Archive — saiesh-archive

Personal media catalog for books, animanga, movies, and TV shows. Astro 7 static site with a SolidJS 2 island, deployed on Vercel.

**This file is mostly about the data workflow.** Most requests are "add this" or "rate this". Read Workflow before touching `src/data/`.

## Stack

- Astro 7 + `@astrojs/solid-js` 8, SolidJS 2 (`@solidjs/web`, strict TS via `astro/tsconfigs/strict`)
- One hydrated island: `src/components/Archive.tsx`, `client:load`; everything else renders static
- Google Fonts: Geist + Geist Mono
- Python dev via `uv` (`pyproject.toml`, dev dep `ruff`), venv at `.venv/`
- Bun is the JS runtime and package manager (`bun.lock`); use `bun run <script>`, never npm
- Deployed on Vercel via `vercel --prod`

## Layout

```
/
├── AGENTS.md               # This file
├── astro.config.ts         # site URL + Solid integration
├── package.json            # dev/build/preview/check/test/lint scripts
├── bun.lock                # JS lockfile
├── tsconfig.json           # strict, @solidjs/web JSX
├── vercel.json             # cache headers only; Vercel detects Astro
├── .vercelignore           # keeps scripts/, tests/, config and Python files out of the upload
├── src/
│   ├── pages/index.astro              # static page, embeds books as initial payload
│   ├── pages/data/[cat].json.ts       # four static JSON endpoints at /data/*.json
│   ├── layouts/BaseLayout.astro       # head, fonts, favicon, noscript
│   ├── components/Archive.tsx         # all UI state and rendering
│   ├── components/types.ts            # Category/Entry types shared with the JSON import
│   ├── styles/app.css                 # tokens first, one file
│   └── data/                          # books.json, animanga.json, movies.json, shows.json
├── public/
│   ├── favicon.svg         # plain SVG glyph for the tab
│   └── assets/covers/      # books/, anime/, movies/, shows/ — 400px webp q80
├── scripts/                # archive.py + add/check/cover/query/rate/remove/reorder
├── tests/                  # unittest suite for scripts/ (stdlib only)
├── pyproject.toml          # uv project, dev = ruff
└── uv.lock
```

`.vercel/`, `.astro/` and `dist/` are generated state and gitignored.

## Frontend (`src/components/Archive.tsx`, `src/styles/app.css`)

Solid 2 components run once per mount. UI values live in signals/memos; effects use the two-phase `createEffect(compute, apply)` form (compute tracks, apply runs untracked and may return cleanup). Imperative work that must see fresh DOM on the next line calls `flush()`. `onSettled()` owns the window listeners and their cleanup.

Keep these behaviors:

- **Race guard:** `token` in `loadCategory()`; every `await` followed by `if (mine !== token) return`.
- **Boot:** `index.astro` imports `books.json` and passes it as `initial`, so books render without a fetch. Other categories load through `load()` with a `pending` promise map (no duplicate requests), then idle-preload. Cached tab switch must read `cache()` before touching DOM (no skeleton flash). A saved category from `localStorage` is restored in `onSettled()`.
- **Switch:** 160ms opacity ramp only (`.4→1`) via `gridEl.animate()`. No translate, stagger, or fade-out. Skipped entirely when `reduceMotion()` says so (`matchMedia`, not just CSS).
- **Render:** `<For>` over `items()`, `<Switch>` for error/loading/empty. `commit()` calls `flush()` before `scrollTo()` and indicator measurement. `scroll-behavior:smooth` (`auto` under `prefers-reduced-motion`), `overflow-anchor:none;`, `history.scrollRestoration='manual'`, scroll to top on switch.
- **Images:** first 4 eager (`decoding=sync`, `fetchpriority=high`), rest lazy/async; `markAboveFold()` promotes visible lazy covers. One delegated capture-phase `error` listener on the grid. Covers fill the grid column: `display:block; width:100%` with `aspect-ratio:2/3` + `object-fit:cover` (crop to 2:3). Every `<img>` carries `width`/`height` from its entry so layout reserves space.
- **Fetch priority:** the visible tab loads at `priority: 'high'`; idle preloads of the other three use `'low'`. Every fetch uses `cache: 'no-store'`; do not let the browser cache stale data.
- **States:** loading (skeleton + `aria-busy="true"`), empty (`No books yet.`), error (`role="alert"`, message, focused Retry button that re-fetches and clears both `cache` and `pending`). `aria-busy` must be `"false"` on the error path too, or the panel stays busy forever.
- **Tilt:** `tiltFor()` derives `--r` from a hash of id+title, so it is stable across renders. Do not go back to `Math.random()` per render, or the whole grid reshuffles its tilt on every tab switch.
- **Tabs:** ARIA tablist, roving tabindex, indicator via `getBoundingClientRect()`, first placement transition-free, re-measure on resize/orientationchange/fonts-ready/ResizeObserver. Stats come from `cache()`, hidden ≤640px. Rounded corners (`--radius-pill:9999px`), back-to-top button is circular (`9999px`).
- **CSS:** `:root` owns all responsive values; `@media (max-width:640px)` overrides tokens only (except hiding `.stats` and clipping `.logo` ≤640px). Grid breakpoints 1100px→3 cols, 820px→2 cols; tilt halves ≤540px; `--tab-px:10px` ≤360px. `.book-card, .skeleton-card` share one flex rule. New responsive value = token + override, not new selector.
- **Media query order:** descending by breakpoint (1100 → 820 → 640 → 540 → 360). With `max-width` queries the narrowest must come last or its `:root` overrides get beaten by the wider block.
- **State containers:** `.empty-state`, `.error-state`, `.loading-state` need `grid-column: 1 / -1`, or they get trapped in the first grid column.
- **Mobile:** html 112.5%→100%, tab height 44px minimum. Keep `viewport-fit=cover`, `env()` with `0px` fallback, horizontal padding in `.container` only, `overflow-wrap:break-word` + `minmax(0,1fr)`. The `<h1>` stays in the accessibility tree on mobile via clip, not `display:none`.

Adding a category means updating `CATEGORIES`, `types.ts`, the Python `CATEGORIES` dict, the `[cat].json.ts` data map, and the `noscript` copy in `BaseLayout.astro`.

### Design reasons

Dials: `ENERGY 2 / RHYTHM 2 / MOTION 1` (lavender cover grid, per-card tilt, hover + fade only).

- Lavender + Geist = Catppuccin-style minimal, lets covers carry the color.
- Geist Mono for index/rating/dates = metadata reads as data, not decoration.
- Gold only on 10/10 = one accent for the one thing worth flagging.
- Pill tabs = simple chrome, circular back-to-top only.
- Hairline separators stay quiet behind covers; text contrast is AA.
- Lucide chevron-up = single 20px stroke icon, relevance is "scroll to top".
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

| script | use |
|---|---|
| `archive.py` | paths, load/save, lookup, move, validate |
| `add.py` | add one entry + cover |
| `check.py` | validate all four |
| `cover.py` | install cover / `--audit` |
| `query.py` | `date/find/top/latest/show` |
| `rate.py` | rate in place / `--position` / `--date` (movies) |
| `reorder.py` | move / rename / `--sort` (not movies) |
| `remove.py` | delete entry + cover |

`save()` validates **before** writing, then writes through a temp file and `os.replace()`. A failed validation never reaches disk, so a bad command can't leave the repo broken.

Lint: `bun run lint` runs oxlint on `src/` (JS/TS) plus Ruff check and format on `scripts/` and `tests/` (line length 88, rules E4/E7/E9/F/UP/EXE).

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
- `vercel.json` carries the cache policy: `/data/(.*)` is `no-store` so edits show up on the next load, `/assets/(.*)` is `max-age=300, must-revalidate` so a `cover.py --force` replacement lands within five minutes. Never add `immutable` or long `stale-while-revalidate` to either — that is what forced hard refreshes. `load()` also fetches with `cache: 'no-store'` as a second line of defense. Astro's hashed `/_astro/` files keep their default long cache.
- `.vercelignore` is a deny-list, not a replacement for Vercel's defaults. Keep `src/` and `public/` uploadable (Astro needs the source at build time); keep `scripts/`, `tests/`, `AGENTS.md`, Python and project config out. Without it, `.env.local` and the whole repo would ship.
- User checks UI in browser. `bun run check`, `bun run build` and `check.py` are enough for a quick pass. A headless browser run is a useful supplement for the states that are awkward to reach by hand (failed fetch, empty category, arrow-key traversal), but it is not a substitute for the user's own look at the page.
- Never `pkill -f` a pattern in your own command. Capture `$!`, `kill $PID`.
- No comments in JS/CSS code. Scripts: minimal comments only when needed, code should read clearly.
- `.env.local` holds a legacy Vercel token, gitignored, never commit/share. `.vercelignore` excludes it from uploads. Live Vercel auth lives in `~/.local/share/com.vercel.cli/`, outside the repo.
- Brand is plain `Archive` (`favicon.svg` glyph only, no service worker, no grain).
- Covers are stored 400px wide webp q80, rendered at grid-column width (cropped to 2:3 via object-fit). User declined 240px resize (12-10-2026). Don't shrink again.
- `user-select:none` is global (`*`), intentional.

## Commands

```bash
bun run dev                                                                # dev server
bun run build                                                              # production build
bun run check                                                              # astro check + tsc
bun run test                                                               # tests + data validation
bun run lint                                                               # ruff check + format
vercel --prod                                                              # deploy
vercel whoami                                                              # auth check
uv run python scripts/check.py                                             # validate data
uv run python scripts/query.py date                                        # IST today
uv run python -m unittest discover -s tests                                # test scripts/
uv run ruff check scripts/ tests/ && uv run ruff format --check scripts/ tests/   # lint
```

Prod: https://saiesh-archive.vercel.app
