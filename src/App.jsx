import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import animanga from "./data/animanga.json";
import books from "./data/books.json";
import movies from "./data/movies.json";
import shows from "./data/shows.json";

const CATEGORIES = [
  { id: "books", label: "Books", singular: "Book" },
  { id: "animanga", label: "Animanga", singular: "Animanga" },
  { id: "movies", label: "Movies", singular: "Movie" },
  { id: "shows", label: "Shows", singular: "Show" },
];

const DATA = { books, animanga, movies, shows };
const KEY = "selectedCategory";
const EAGER_COUNT = 4;
const PILL_EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
const PILL_TRANSITION = `transform 0.3s ${PILL_EASE}, width 0.3s ${PILL_EASE}`;

function savedCategory() {
  try {
    const value = localStorage.getItem(KEY);
    return CATEGORIES.some((c) => c.id === value) ? value : "books";
  } catch {
    return "books";
  }
}

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function tiltFor(entry) {
  const key = `${entry.id}|${entry.title}`;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (((Math.abs(h) % 51) - 25) / 10).toFixed(1);
}

function Tabs({ category, stats, onSelect, onKeyDown, tabsRef, indicatorRef, tabRefs }) {
  return (
    <header className="header">
      <div className="container">
        <nav className="nav">
          <h1 className="logo">Archive</h1>
          <div
            className="tabs"
            role="tablist"
            aria-label="Category"
            ref={tabsRef}
            onKeyDown={onKeyDown}
          >
            <span className="tab-indicator" aria-hidden="true" ref={indicatorRef} />
            {CATEGORIES.map((c, i) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                id={`tab-${c.id}`}
                aria-controls="panel"
                aria-selected={c.id === category}
                tabIndex={c.id === category ? 0 : -1}
                className={c.id === category ? "tab-btn active" : "tab-btn"}
                data-cat={c.id}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                onClick={() => onSelect(c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>
          <span className="stats" aria-live="polite">
            {stats}
          </span>
        </nav>
      </div>
    </header>
  );
}

function Card({ entry, index }) {
  const eager = index < EAGER_COUNT;
  return (
    <article
      className={entry.rating_text === "10/10" ? "book-card is-legendary" : "book-card"}
      style={{ "--r": `${tiltFor(entry)}deg` }}
    >
      <div className="entry-bar">
        <span className="serial">
          <b>{String(index + 1).padStart(2, "0")}</b>
        </span>
        {entry.rating_text ? <span className="rating-text">{entry.rating_text}</span> : null}
      </div>
      <div className="book-cover-container">
        <img
          className="book-cover"
          src={entry.cover_url}
          alt=""
          width={entry.width}
          height={entry.height}
          loading={eager ? "eager" : "lazy"}
          decoding={eager ? "sync" : "async"}
          fetchPriority={eager ? "high" : "auto"}
        />
      </div>
      <div className="book-content">
        <h2 className="book-title">{entry.title}</h2>
        <div className="book-author-line">
          <span className="book-author">{entry.date_watched ?? entry.author ?? ""}</span>
          {entry.year != null ? <span className="movie-year">{entry.year}</span> : null}
        </div>
      </div>
    </article>
  );
}

function BackToTop({ visible, onClick }) {
  return (
    <button
      type="button"
      className={visible ? "to-top is-visible" : "to-top"}
      aria-label="Back to top"
      aria-hidden={visible ? "false" : "true"}
      tabIndex={visible ? 0 : -1}
      onClick={onClick}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="m18 15-6-6-6 6" />
      </svg>
    </button>
  );
}

export default function App() {
  const [category, setCategory] = useState(savedCategory);
  const [showTop, setShowTop] = useState(false);
  const tabsRef = useRef(null);
  const indicatorRef = useRef(null);
  const tabRefs = useRef([]);
  const placed = useRef(false);
  const ticking = useRef(false);
  const scrollFrame = useRef(0);

  const entries = DATA[category];
  const meta = CATEGORIES.find((c) => c.id === category);
  const stats = `${entries.length} ${entries.length === 1 ? meta.singular : meta.label}`;

  const placeIndicator = useCallback(
    (instant = false) => {
      const tabs = tabsRef.current;
      const indicator = indicatorRef.current;
      const button = tabRefs.current[CATEGORIES.findIndex((c) => c.id === category)];
      if (!tabs || !indicator || !button) return;
      const track = tabs.getBoundingClientRect();
      const box = button.getBoundingClientRect();
      const transition = reducedMotion() ? "none" : PILL_TRANSITION;
      if (instant || !placed.current) {
        placed.current = true;
        indicator.style.transition = "none";
        indicator.style.width = `${box.width}px`;
        indicator.style.transform = `translateX(${box.left - track.left}px)`;
        void indicator.offsetWidth;
        indicator.style.transition = transition;
        return;
      }
      indicator.style.transition = transition;
      indicator.style.width = `${box.width}px`;
      indicator.style.transform = `translateX(${box.left - track.left}px)`;
    },
    [category],
  );

  useLayoutEffect(() => {
    placeIndicator();
  }, [placeIndicator]);

  useEffect(() => {
    const onResize = () => placeIndicator(true);
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("orientationchange", onResize, { passive: true });
    document.fonts?.ready.then(() => placeIndicator(true));
    const host = tabsRef.current;
    const ro =
      host && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => placeIndicator(true))
        : null;
    if (host && ro) ro.observe(host);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      ro?.disconnect();
    };
  }, [placeIndicator]);

  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    const onScroll = () => {
      if (ticking.current) return;
      ticking.current = true;
      requestAnimationFrame(() => {
        setShowTop(window.scrollY > 300);
        ticking.current = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const smoothTop = useCallback(() => {
    cancelAnimationFrame(scrollFrame.current);
    const start = window.scrollY;
    if (reducedMotion() || start === 0) {
      window.scrollTo(0, 0);
      return;
    }
    const duration = 420;
    const begun = performance.now();
    const step = (now) => {
      const p = Math.min((now - begun) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      window.scrollTo(0, Math.round(start * (1 - eased)));
      if (p < 1) scrollFrame.current = requestAnimationFrame(step);
    };
    scrollFrame.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    const stop = () => cancelAnimationFrame(scrollFrame.current);
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchstart", stop, { passive: true });
    return () => {
      stop();
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
    };
  }, []);

  const select = useCallback(
    (id) => {
      if (id === category) return;
      setCategory(id);
      try {
        localStorage.setItem(KEY, id);
      } catch {}
      smoothTop();
    },
    [category, smoothTop],
  );

  const onKeyDown = useCallback(
    (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 };
      const end = { Home: 0, End: CATEGORIES.length - 1 };
      if (step[event.key] === undefined && end[event.key] === undefined) return;
      event.preventDefault();
      const from = CATEGORIES.findIndex((c) => c.id === category);
      const next =
        end[event.key] !== undefined
          ? end[event.key]
          : (from + step[event.key] + CATEGORIES.length) % CATEGORIES.length;
      select(CATEGORIES[next].id);
      tabRefs.current[next]?.focus();
    },
    [category, select],
  );

  const toTop = () => {
    smoothTop();
    tabsRef.current?.querySelector(".tab-btn.active")?.focus({ preventScroll: true });
  };

  return (
    <>
      <Tabs
        category={category}
        stats={stats}
        onSelect={select}
        onKeyDown={onKeyDown}
        tabsRef={tabsRef}
        indicatorRef={indicatorRef}
        tabRefs={tabRefs}
      />
      <main className="container">
        <section
          key={category}
          className="book-grid"
          id="panel"
          role="tabpanel"
          aria-labelledby={`tab-${category}`}
          aria-busy="false"
        >
          {entries.length === 0 ? (
            <div className="empty-state">No {meta.label.toLowerCase()} yet</div>
          ) : (
            entries.map((entry, index) => <Card key={entry.id} entry={entry} index={index} />)
          )}
        </section>
      </main>
      <BackToTop visible={showTop} onClick={toTop} />
    </>
  );
}
