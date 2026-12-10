// Shared TMDB settings and helpers, used by every page.
// This is a read-only TMDB token. Anything shipped to the browser is visible,
// so keep it here in one place and rotate it in your TMDB account settings if needed.
const TMDB_TOKEN =
  "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiI3NjZmYzA2ZmRlYTg0ZjAwN2UyZTc1M2FjNGZhOGI5ZCIsInN1YiI6IjY1MDFmNjdiZTBjYTdmMDBjYmViMWMxYyIsInNjb3BlcyI6WyJhcGlfcmVhZCJdLCJ2ZXJzaW9uIjoxfQ.cJKBxFmvEY1mKqmbPh9ykKXgvWgeugb5A0R39WXWuqI";

const API_BASE = "https://api.themoviedb.org/3";
const IMG_BASE = "https://image.tmdb.org/t/p/";
const NO_POSTER = "./asset/images/no-poster.svg";
// Public address of the website. Used for share links (also from the Android app).
const PUBLIC_URL = "https://bkmoviesrating.netlify.app/";
// The Android app injects window.BKMApp (see android/ project).
const IN_APP = typeof window.BKMApp !== "undefined";

const REQUEST_TIMEOUT = 12000;
const cache = new Map(); // in-memory cache so going Back is instant

async function tmdb(path, params = {}, { signal } = {}) {
  const url = new URL(API_BASE + path);
  url.searchParams.set("language", "en-US");
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, v);
  });
  const key = url.toString();
  if (cache.has(key)) return cache.get(key);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort("timeout"), REQUEST_TIMEOUT);
  signal?.addEventListener("abort", () => controller.abort("cancelled"));
  try {
    const res = await fetch(url, {
      headers: { accept: "application/json", Authorization: `Bearer ${TMDB_TOKEN}` },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`TMDB request failed (${res.status})`);
    const data = await res.json();
    cache.set(key, data);
    if (cache.size > 200) cache.delete(cache.keys().next().value);
    return data;
  } catch (err) {
    if (controller.signal.aborted && controller.signal.reason === "timeout") {
      throw new Error("The movie database took too long to answer.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// Friendly error box with a Retry button.
function errorBox(message, onRetry) {
  const box = el("div", "error-box");
  box.append(el("p", "", message || "Something went wrong."));
  if (!navigator.onLine) box.append(el("p", "muted small", "You seem to be offline. Check your connection."));
  if (onRetry) {
    const b = el("button", "btn btn-ghost", "↻ Try again");
    b.type = "button";
    b.addEventListener("click", onRetry);
    box.append(b);
  }
  return box;
}

// Public link for the current page (so shares from the app point to the website).
function publicLink() {
  const page = location.pathname.split("/").pop() || "index.html";
  return PUBLIC_URL + page + location.search;
}

async function shareLink(title) {
  const url = publicLink();
  try {
    if (IN_APP) return window.BKMApp.share(title, url);
    if (navigator.share) return await navigator.share({ title, url });
    await navigator.clipboard.writeText(url);
    toast("Link copied to clipboard");
  } catch {}
}

function imageUrl(path, size = "w500") {
  return path ? IMG_BASE + size + path : NO_POSTER;
}

function ratingColor(score) {
  if (score >= 7) return "good";
  if (score >= 5) return "ok";
  return "bad";
}

// Small helper for building elements without innerHTML.
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

// ---------- Watchlist (saved in this browser) ----------
const Watchlist = {
  key: "bkm-watchlist",
  all() {
    try {
      return JSON.parse(localStorage.getItem(this.key)) || [];
    } catch {
      return [];
    }
  },
  has(id) {
    return this.all().some((m) => m.id === id);
  },
  toggle(movie) {
    const list = this.all();
    const i = list.findIndex((m) => m.id === movie.id);
    if (i >= 0) list.splice(i, 1);
    else {
      const { id, title, poster_path, vote_average, release_date, overview } = movie;
      list.unshift({ id, title, poster_path, vote_average, release_date, overview });
    }
    localStorage.setItem(this.key, JSON.stringify(list));
    updateWatchlistCount();
    return i < 0; // true = added
  },
};

function updateWatchlistCount() {
  const n = Watchlist.all().length;
  document.querySelectorAll(".watchlist-count").forEach((b) => {
    b.textContent = n;
    b.hidden = n === 0;
  });
}

// ---------- Toast ----------
function toast(message) {
  let t = document.querySelector(".toast");
  if (!t) {
    t = el("div", "toast");
    t.setAttribute("role", "status");
    document.body.appendChild(t);
  }
  t.textContent = message;
  t.classList.add("show");
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove("show"), 2200);
}

// ---------- Shared movie card ----------
function movieCard(movie) {
  const { id, title, poster_path, vote_average, release_date } = movie;
  const card = el("article", "card");

  const link = el("a", "card-link");
  link.href = `moviedetails.html?movieId=${id}`;
  link.setAttribute("aria-label", title);

  const poster = el("div", "card-poster");
  const img = el("img");
  img.src = imageUrl(poster_path, "w342");
  img.alt = "";
  img.loading = "lazy";
  img.addEventListener("load", () => poster.classList.add("loaded"));
  poster.appendChild(img);

  const score = Number(vote_average || 0);
  if (score) poster.appendChild(el("span", `badge ${ratingColor(score)}`, `★ ${score.toFixed(1)}`));
  link.appendChild(poster);

  const body = el("div", "card-body");
  body.append(el("h3", "card-title", title), el("span", "card-year", release_date ? release_date.slice(0, 4) : "—"));
  link.appendChild(body);
  card.appendChild(link);

  const save = el("button", "save-btn");
  save.type = "button";
  const setState = () => {
    const saved = Watchlist.has(id);
    save.classList.toggle("saved", saved);
    save.textContent = saved ? "♥" : "♡";
    save.setAttribute("aria-label", saved ? `Remove ${title} from My List` : `Add ${title} to My List`);
  };
  setState();
  save.addEventListener("click", () => {
    const added = Watchlist.toggle(movie);
    setState();
    toast(added ? `Added “${title}” to My List` : `Removed “${title}” from My List`);
    document.dispatchEvent(new CustomEvent("watchlist-change"));
  });
  card.appendChild(save);
  return card;
}

function skeletonCards(container, n = 12) {
  for (let i = 0; i < n; i++) {
    const s = el("div", "card skeleton");
    s.append(el("div", "card-poster"), el("div", "sk-line"), el("div", "sk-line short"));
    container.appendChild(s);
  }
}

// ---------- Header behaviour (all pages) ----------
document.addEventListener("DOMContentLoaded", () => {
  const header = document.querySelector(".site-header");
  const toggle = document.querySelector(".nav-toggle");
  const nav = document.querySelector(".nav");
  if (toggle && nav) {
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open);
    });
  }
  const onScroll = () => header?.classList.toggle("scrolled", window.scrollY > 10);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // "/" focuses search, like many modern sites.
  document.addEventListener("keydown", (e) => {
    const input = document.querySelector(".search input");
    if (e.key === "/" && input && document.activeElement !== input && !/input|textarea/i.test(document.activeElement.tagName)) {
      e.preventDefault();
      input.focus();
    }
  });
  updateWatchlistCount();
  document.querySelectorAll("form.search").forEach(setupSuggestions);

  // Installable web app (not needed inside the Android app, which has its own shell).
  if ("serviceWorker" in navigator && !IN_APP && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
});

// ---------- Live search suggestions ----------
function setupSuggestions(form) {
  const input = form.querySelector("input");
  const box = el("div", "suggest");
  box.setAttribute("role", "listbox");
  box.id = "suggest-" + Math.random().toString(36).slice(2, 8);
  box.hidden = true;
  form.appendChild(box);
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-controls", box.id);
  input.setAttribute("aria-expanded", "false");

  let timer;
  let controller;
  let active = -1;
  let items = [];

  const close = () => {
    box.hidden = true;
    input.setAttribute("aria-expanded", "false");
    active = -1;
  };
  const highlight = (i) => {
    active = i;
    items.forEach((it, j) => it.classList.toggle("active", j === i));
    if (items[i]) items[i].scrollIntoView({ block: "nearest" });
  };

  const show = (results, query) => {
    box.innerHTML = "";
    items = [];
    active = -1;
    if (!results.length) {
      box.appendChild(el("p", "suggest-empty", `No matches for “${query}”`));
    }
    results.forEach((m) => {
      const a = el("a", "suggest-item");
      a.href = m.media_type === "person" ? `person.html?id=${m.id}` : `moviedetails.html?movieId=${m.id}`;
      a.setAttribute("role", "option");
      const img = el("img");
      img.src = imageUrl(m.poster_path || m.profile_path, "w92");
      img.alt = "";
      img.loading = "lazy";
      const text = el("div", "suggest-text");
      text.appendChild(el("strong", "", m.title || m.name));
      const sub =
        m.media_type === "person"
          ? `Person · ${m.known_for_department || "Actor"}`
          : [m.release_date?.slice(0, 4), m.vote_average ? `★ ${m.vote_average.toFixed(1)}` : null].filter(Boolean).join(" · ") || "Movie";
      text.appendChild(el("span", "", sub));
      a.append(img, text);
      box.appendChild(a);
      items.push(a);
    });
    const all = el("button", "suggest-all", `See all results for “${query}” →`);
    all.type = "submit";
    box.appendChild(all);
    box.hidden = false;
    input.setAttribute("aria-expanded", "true");
  };

  input.addEventListener("input", () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 2) return close();
    timer = setTimeout(async () => {
      controller?.abort();
      controller = new AbortController();
      try {
        const data = await tmdb("/search/multi", { query: q, include_adult: false }, { signal: controller.signal });
        if (input.value.trim() !== q) return;
        const results = (data.results || [])
          .filter((r) => r.media_type === "movie" || (r.media_type === "person" && r.profile_path))
          .slice(0, 7);
        show(results, q);
      } catch {}
    }, 250);
  });

  input.addEventListener("keydown", (e) => {
    if (box.hidden) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      highlight(Math.min(active + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      highlight(Math.max(active - 1, -1));
    } else if (e.key === "Enter" && items[active]) {
      e.preventDefault();
      location.href = items[active].href;
    } else if (e.key === "Escape") {
      close();
    }
  });
  input.addEventListener("focus", () => box.childElementCount && input.value.trim().length >= 2 && (box.hidden = false));
  document.addEventListener("click", (e) => !form.contains(e.target) && close());
  form.addEventListener("submit", close);
}
