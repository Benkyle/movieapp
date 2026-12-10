// Shared TMDB settings and helpers, used by every page.
// This is a read-only TMDB token. Anything shipped to the browser is visible,
// so keep it here in one place and rotate it in your TMDB account settings if needed.
const TMDB_TOKEN =
  "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiI3NjZmYzA2ZmRlYTg0ZjAwN2UyZTc1M2FjNGZhOGI5ZCIsInN1YiI6IjY1MDFmNjdiZTBjYTdmMDBjYmViMWMxYyIsInNjb3BlcyI6WyJhcGlfcmVhZCJdLCJ2ZXJzaW9uIjoxfQ.cJKBxFmvEY1mKqmbPh9ykKXgvWgeugb5A0R39WXWuqI";

const API_BASE = "https://api.themoviedb.org/3";
const IMG_BASE = "https://image.tmdb.org/t/p/";
const NO_POSTER = "./asset/images/no-poster.svg";

async function tmdb(path, params = {}) {
  const url = new URL(API_BASE + path);
  url.searchParams.set("language", "en-US");
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, v);
  });
  const res = await fetch(url, {
    headers: { accept: "application/json", Authorization: `Bearer ${TMDB_TOKEN}` },
  });
  if (!res.ok) throw new Error(`TMDB request failed (${res.status})`);
  return res.json();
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
});
