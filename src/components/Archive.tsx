import {
  createEffect,
  createMemo,
  createSignal,
  flush,
  For,
  Match,
  onSettled,
  Switch
} from 'solid-js'
import type { Category, CategoryId, Entry } from './types'

const CATEGORIES: Category[] = [
  { id: 'books', label: 'Books', singular: 'Book' },
  { id: 'animanga', label: 'Animanga', singular: 'Animanga' },
  { id: 'movies', label: 'Movies', singular: 'Movie' },
  { id: 'shows', label: 'Shows', singular: 'Show' }
]

const CATEGORY_IDS = CATEGORIES.map((c) => c.id)
const CATEGORY_BY_ID = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<
  CategoryId,
  Category
>

const KEY = 'selectedCategory'
const EAGER_LOAD_COUNT = 4
const SKELETON_COUNT = 8
const SWITCH_MS = 160
const SWITCH_FROM = 0.4

type Status = 'loading' | 'ready' | 'error'

type Props = {
  initial: Entry[]
}

function savedCategory(): CategoryId | null {
  if (typeof window === 'undefined') return null
  try {
    const saved = localStorage.getItem(KEY)
    return saved && CATEGORY_IDS.includes(saved as CategoryId)
      ? (saved as CategoryId)
      : null
  } catch {
    return null
  }
}

function tiltFor(entry: Entry): string {
  const key = `${entry.id}|${entry.title}`
  let h = 2166136261
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (((Math.abs(h) % 51) - 25) / 10).toFixed(1)
}

export default function Archive(props: Props) {
  const first = CATEGORY_IDS[0]
  const [category, setCategory] = createSignal<CategoryId>(savedCategory() ?? first)
  const [items, setItems] = createSignal<Entry[] | null>(props.initial)
  const [status, setStatus] = createSignal<Status>('ready')
  const [cache, setCache] = createSignal<Partial<Record<CategoryId, Entry[]>>>({
    [first]: props.initial
  })
  const [showTop, setShowTop] = createSignal(false)

  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const statsText = createMemo(() => {
    const id = category()
    const cat = CATEGORY_BY_ID[id]
    const data = cache()[id]
    if (!data) {
      const s = status()
      return s === 'error' ? '—' : s === 'ready' ? `0 ${cat.label}` : '…'
    }
    return `${data.length} ${data.length === 1 ? cat.singular : cat.label}`
  })

  let tabsEl: HTMLDivElement | undefined
  let indicatorEl: HTMLSpanElement | undefined
  let gridEl: HTMLElement | undefined
  let panelEl: HTMLElement | undefined
  let retryBtn: HTMLButtonElement | undefined
  const tabButtons: HTMLButtonElement[] = []
  let placed = false
  let painted = false
  let restoring = false
  let token = 0
  let ticking = false
  let switchAnim: Animation | undefined
  const pending = new Map<CategoryId, Promise<Entry[]>>()

  function updateIndicator(id: CategoryId, instant = false) {
    if (!tabsEl || !indicatorEl) return
    const active = tabButtons.find((b) => b.dataset.cat === id)
    if (!active) return
    const track = tabsEl.getBoundingClientRect()
    const box = active.getBoundingClientRect()
    if (!placed || instant || restoring) {
      placed = true
      indicatorEl.style.transition = 'none'
      indicatorEl.style.width = `${box.width}px`
      indicatorEl.style.transform = `translateX(${box.left - track.left}px)`
      void indicatorEl.offsetWidth
      indicatorEl.style.transition = ''
      return
    }
    indicatorEl.style.width = `${box.width}px`
    indicatorEl.style.transform = `translateX(${box.left - track.left}px)`
  }

  function markAboveFold() {
    const covers = gridEl?.querySelectorAll<HTMLImageElement>('img.book-cover')
    if (!covers) return
    const fold = window.innerHeight
    for (const img of covers) {
      if (img.getBoundingClientRect().top < fold && img.loading === 'lazy') {
        img.loading = 'eager'
        img.decoding = 'sync'
        img.removeAttribute('fetchpriority')
      }
    }
  }

  function load(id: CategoryId, priority = 'high'): Promise<Entry[]> {
    const ready = cache()[id]
    if (ready) return Promise.resolve(ready)
    let p = pending.get(id)
    if (!p) {
      p = fetch(`data/${id}.json`, { priority, cache: 'no-store' } as RequestInit)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          return res.json() as Promise<Entry[]>
        })
        .then((data) => {
          setCache((prev) => ({ ...prev, [id]: data }))
          pending.delete(id)
          return data
        })
        .catch((err) => {
          pending.delete(id)
          throw err
        })
      pending.set(id, p)
    }
    return p
  }

  function commit(next: Status) {
    setStatus(next)
    flush()
    window.scrollTo(0, 0)
    updateIndicator(category())
  }

  async function loadCategory() {
    const mine = ++token
    const ready = cache()[category()]
    if (ready) {
      setItems(ready)
      commit('ready')
      return
    }
    setItems(null)
    setStatus('loading')
    updateIndicator(category())
    try {
      const data = await load(category())
      if (mine !== token) return
      setItems(data)
      commit('ready')
    } catch {
      if (mine !== token) return
      commit('error')
    }
  }

  function select(id: CategoryId) {
    if (id === category()) return
    setCategory(id)
    flush()
    try {
      localStorage.setItem(KEY, id)
    } catch {}
    void loadCategory()
  }

  function retry() {
    const id = category()
    setCache((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
    flush()
    pending.delete(id)
    void loadCategory()
  }

  function onKeydown(e: KeyboardEvent) {
    const step: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 }
    const atEnd: Record<string, number> = { Home: 0, End: CATEGORIES.length - 1 }
    if (step[e.key] === undefined && atEnd[e.key] === undefined) return
    e.preventDefault()
    const from = CATEGORIES.findIndex((c) => c.id === category())
    const next =
      atEnd[e.key] !== undefined
        ? atEnd[e.key]
        : (from + step[e.key] + CATEGORIES.length) % CATEGORIES.length
    select(CATEGORIES[next].id)
    tabButtons[next]?.focus()
  }

  createEffect(
    () => category(),
    (id) => updateIndicator(id)
  )

  createEffect(
    () => category(),
    (id) => {
      for (const btn of tabButtons) {
        const on = btn.dataset.cat === id
        btn.setAttribute('aria-selected', on ? 'true' : 'false')
        btn.tabIndex = on ? 0 : -1
      }
      panelEl?.setAttribute('aria-labelledby', `tab-${id}`)
    }
  )

  createEffect(
    () => ({ items: items(), status: status() }),
    (value) => {
      if (!painted) {
        painted = true
        return
      }
      if (!value.items || value.status !== 'ready' || reduceMotion()) return
      switchAnim?.cancel()
      switchAnim = gridEl?.animate(
        [{ opacity: SWITCH_FROM }, { opacity: 1 }],
        { duration: SWITCH_MS, easing: 'ease-out' }
      )
    }
  )

  createEffect(
    () => ({ items: items(), status: status(), category: category() }),
    () => markAboveFold()
  )

  createEffect(
    () => status(),
    (value) => {
      if (value === 'error') retryBtn?.focus()
    }
  )

  onSettled(() => {
    if (typeof window === 'undefined') return
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'

    const onScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        setShowTop(window.scrollY > 300)
        ticking = false
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()

    const onImageError = (e: Event) => {
      const target = e.target
      if (!(target instanceof HTMLImageElement)) return
      if (!target.classList.contains('book-cover')) return
      const host = target.parentElement
      if (host) host.innerHTML = '<div class="error-placeholder">-</div>'
    }
    gridEl?.addEventListener('error', onImageError, true)

    const onResize = () => {
      updateIndicator(category(), true)
      markAboveFold()
    }
    const onOrientation = () =>
      setTimeout(() => updateIndicator(category(), true), 100)
    window.addEventListener('resize', onResize, { passive: true })
    window.addEventListener('orientationchange', onOrientation, { passive: true })
    document.fonts?.ready.then(() => updateIndicator(category(), true))

    let ro: ResizeObserver | undefined
    if (tabsEl && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => updateIndicator(category(), true))
      ro.observe(tabsEl)
    }

    if (category() !== first) {
      restoring = true
      painted = false
      void loadCategory()
      restoring = false
    }
    updateIndicator(category(), true)

    const idle = window.requestIdleCallback
      ? (fn: () => void) => window.requestIdleCallback(fn, { timeout: 2000 })
      : (fn: () => void) => setTimeout(fn, 1500)
    idle(() => {
      for (const id of CATEGORY_IDS) {
        if (id !== category()) void load(id, 'low').catch(() => {})
      }
    })

    return () => {
      window.removeEventListener('scroll', onScroll)
      gridEl?.removeEventListener('error', onImageError, true)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onOrientation)
      ro?.disconnect()
    }
  })

  return (
    <>
      <header class="header">
        <div class="container">
          <nav class="nav">
            <h1 class="logo">Archive</h1>
            <div
              class="tabs"
              role="tablist"
              aria-label="Category"
              ref={(el) => {
                tabsEl = el
              }}
              onKeyDown={onKeydown}
            >
              <span
                class="tab-indicator"
                aria-hidden="true"
                ref={(el) => {
                  indicatorEl = el
                }}
              ></span>
              <For each={CATEGORIES}>
                {(c, i) => (
                  <button
                    type="button"
                    role="tab"
                    id={`tab-${c.id}`}
                    aria-controls="panel"
                    class={['tab-btn', { active: category() === c.id }]}
                    data-cat={c.id}
                    tabindex={category() === c.id ? 0 : -1}
                    aria-selected={category() === c.id ? 'true' : 'false'}
                    ref={(el) => {
                      tabButtons[i()] = el
                    }}
                    onClick={() => select(c.id)}
                  >
                    {c.label}
                  </button>
                )}
              </For>
            </div>
            <span class="stats" aria-live="polite">
              {statsText()}
            </span>
          </nav>
        </div>
      </header>

      <main class="container">
        <section
          class="book-grid"
          id="panel"
          role="tabpanel"
          aria-labelledby={`tab-${category()}`}
          aria-busy={items() === null && status() !== 'error' ? 'true' : 'false'}
          ref={(el) => {
            gridEl = el
            panelEl = el
          }}
        >
          <Switch
            fallback={
              <For each={items() ?? []}>
                {(item, i) => (
                  <article
                    class={['book-card', { 'is-legendary': item.rating_text === '10/10' }]}
                    style={`--r:${tiltFor(item)}deg`}
                  >
                    <div class="entry-bar">
                      <span class="serial">
                        <b>{String(i() + 1).padStart(2, '0')}</b>
                      </span>
                      {item.rating_text ? (
                        <span class="rating-text">{item.rating_text}</span>
                      ) : null}
                    </div>
                    <div class="book-cover-container">
                      <img
                        class="book-cover"
                        src={item.cover_url}
                        alt=""
                        width={item.width}
                        height={item.height}
                        loading={i() < EAGER_LOAD_COUNT ? 'eager' : 'lazy'}
                        decoding={i() < EAGER_LOAD_COUNT ? 'sync' : 'async'}
                        fetchpriority={i() < EAGER_LOAD_COUNT ? 'high' : 'auto'}
                      />
                    </div>
                    <div class="book-content">
                      <h2 class="book-title" aria-label={item.title}>
                        {item.title}
                      </h2>
                      <div class="book-author-line">
                        <span class="book-author">
                          {item.date_watched != null
                            ? item.date_watched
                            : (item.author ?? '')}
                        </span>
                        {item.year != null ? (
                          <span class="movie-year">{item.year}</span>
                        ) : null}
                      </div>
                    </div>
                  </article>
                )}
              </For>
            }
          >
            <Match when={status() === 'error'}>
              <div class="error-state" role="alert">
                <p class="error-text">
                  Couldn't load {CATEGORY_BY_ID[category()].label.toLowerCase()}. The data
                  file may be missing.
                </p>
                <button
                  type="button"
                  class="retry-btn"
                  ref={(el) => {
                    retryBtn = el
                  }}
                  onClick={retry}
                >
                  Retry
                </button>
              </div>
            </Match>
            <Match when={items() === null}>
              <p class="sr-only" role="status">
                Loading
              </p>
              <For each={Array.from({ length: SKELETON_COUNT })}>
                {() => (
                  <div class="skeleton-card">
                    <div class="entry-bar">
                      <div class="skeleton-text sk-index"></div>
                      <div class="skeleton-text sk-rating"></div>
                    </div>
                    <div class="skeleton-cover"></div>
                    <div class="skeleton-body">
                      <div class="skeleton-text sk-title"></div>
                      <div class="skeleton-text sk-meta"></div>
                    </div>
                  </div>
                )}
              </For>
            </Match>
            <Match when={items()?.length === 0}>
              <div class="empty-state">
                No {CATEGORY_BY_ID[category()].label.toLowerCase()} yet.
              </div>
            </Match>
          </Switch>
        </section>
      </main>

      <button
        type="button"
        class={['to-top', { 'is-visible': showTop() }]}
        aria-label="Back to top"
        aria-hidden={showTop() ? 'false' : 'true'}
        tabindex={showTop() ? 0 : -1}
        onClick={() => {
          window.scrollTo({
            top: 0,
            behavior: reduceMotion() ? 'auto' : 'smooth'
          })
          tabButtons.find((b) => b.dataset.cat === category())?.focus({
            preventScroll: true
          })
        }}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m18 15-6-6-6 6" />
        </svg>
      </button>
    </>
  )
}
