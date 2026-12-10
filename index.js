const main = document.getElementById("main");
const tabsEl = document.getElementById("tabs");
const chipsEl = document.getElementById("tags");
const titleEl = document.getElementById("view-title");
const countEl = document.getElementById("result-count");
const statusEl = document.getElementById("status");
const pagerEl = document.getElementById("pagination");
const sortWrap = document.getElementById("sort-wrap");
const sortEl = document.getElementById("sort");
const form = document.getElementById("form");
const searchInput = document.getElementById("search");

const LISTS = {
  trending: { label: "Trending", title: "Trending today", path: "/trending/movie/day" },
  popular: { label: "Popular", title: "Popular right now", path: "/movie/popular" },
  top_rated: { label: "Top rated", title: "Top rated of all time", path: "/movie/top_rated" },
  upcoming: { label: "Upcoming", title: "Coming soon", path: "/movie/upcoming" },
  now_playing: { label: "In cinemas", title: "Now in cinemas", path: "/movie/now_playing" },
  mylist: { label: "♥ My List", title: "My List" },
};
const PER_PAGE = 20;
let genres = [];

// ---------- URL <-> state ----------
// Everything lives in the URL, so the back button and shared links work.
function readState() {
  const p = new URLSearchParams(location.search);
  return {
    q: (p.get("q") || "").trim(),
    list: LISTS[p.get("list")] ? p.get("list") : "trending",
    genre: p.get("genre") ? Number(p.get("genre")) : null,
    sort: p.get("sort") || "popularity.desc",
    page: Math.max(1, Number(p.get("page")) || 1),
  };
}

function go(changes, { replace = false } = {}) {
  const next = { ...readState(), ...changes };
  const p = new URLSearchParams();
  if (next.q) p.set("q", next.q);
  else if (next.genre) {
    p.set("genre", next.genre);
    if (next.sort !== "popularity.desc") p.set("sort", next.sort);
  } else if (next.list !== "trending") p.set("list", next.list);
  if (next.page > 1) p.set("page", next.page);
  const url = "index.html" + (p.toString() ? "?" + p : "");
  history[replace ? "replaceState" : "pushState"](null, "", url);
  render();
}

window.addEventListener("popstate", render);

// ---------- Tabs & genre chips ----------
function buildTabs() {
  Object.entries(LISTS).forEach(([key, { label }]) => {
    const b = el("button", "tab", label);
    b.type = "button";
    b.dataset.list = key;
    b.addEventListener("click", () => go({ list: key, genre: null, q: "", page: 1 }));
    tabsEl.appendChild(b);
  });
}

async function buildChips() {
  try {
    ({ genres } = await tmdb("/genre/movie/list"));
    genres.forEach((g) => {
      const b = el("button", "chip", g.name);
      b.type = "button";
      b.dataset.genre = g.id;
      b.addEventListener("click", () => {
        const s = readState();
        go(s.genre === g.id ? { genre: null, page: 1 } : { genre: g.id, q: "", page: 1 });
      });
      chipsEl.appendChild(b);
    });
    highlightControls(readState());
    if (readState().genre) titleEl.textContent = titleFor(readState());
  } catch (err) {
    console.error(err);
  }
}

function highlightControls(s) {
  const activeList = s.q || s.genre ? null : s.list;
  tabsEl.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.list === activeList));
  chipsEl.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", Number(c.dataset.genre) === s.genre));
  sortWrap.hidden = !s.genre;
  sortEl.value = s.sort;
  document.querySelectorAll(".nav a").forEach((a) => {
    const isList = a.getAttribute("href").includes("mylist");
    a.classList.toggle("active", isList ? s.list === "mylist" && !s.q : a.getAttribute("href") === "index.html" && s.list !== "mylist");
  });
}

sortEl.addEventListener("change", () => go({ sort: sortEl.value, page: 1 }));

// ---------- Search ----------
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const q = searchInput.value.trim();
  go({ q, page: 1, genre: null, list: q ? readState().list : "trending" });
});

// ---------- Data ----------
function titleFor(s) {
  if (s.q) return `Results for “${s.q}”`;
  if (s.genre) {
    const g = genres.find((x) => x.id === s.genre);
    return g ? `${g.name} movies` : "Movies";
  }
  return LISTS[s.list].title;
}

async function fetchPage(s) {
  if (s.list === "mylist" && !s.q && !s.genre) {
    const all = Watchlist.all();
    return {
      results: all.slice((s.page - 1) * PER_PAGE, s.page * PER_PAGE),
      total_pages: Math.max(1, Math.ceil(all.length / PER_PAGE)),
      total_results: all.length,
    };
  }
  if (s.q) return tmdb("/search/movie", { query: s.q, page: s.page, include_adult: false });
  if (s.genre) {
    const params = { with_genres: s.genre, sort_by: s.sort, page: s.page, include_adult: false };
    if (s.sort === "vote_average.desc") params["vote_count.gte"] = 300;
    if (s.sort === "primary_release_date.desc") {
      params["primary_release_date.lte"] = new Date().toISOString().slice(0, 10);
      params["vote_count.gte"] = 10;
    }
    return tmdb("/discover/movie", params);
  }
  return tmdb(LISTS[s.list].path, { page: s.page });
}

let renderId = 0;
async function render() {
  const s = readState();
  const id = ++renderId;
  searchInput.value = s.q;
  titleEl.textContent = titleFor(s);
  document.title = (s.q || s.genre || s.list !== "trending" ? titleFor(s) + " · " : "") + "BKMovies";
  highlightControls(s);
  showHero(!s.q && s.list !== "mylist" && !s.genre && s.page === 1);

  main.innerHTML = "";
  pagerEl.innerHTML = "";
  countEl.textContent = "";
  statusEl.textContent = "";
  skeletonCards(main);

  try {
    const data = await fetchPage(s);
    if (id !== renderId) return; // a newer request started; ignore this one
    main.innerHTML = "";
    const results = data.results || [];
    const totalPages = Math.min(data.total_pages || 1, 500); // TMDB never serves past page 500
    results.forEach((m) => main.appendChild(movieCard(m)));

    if (data.total_results) countEl.textContent = `${data.total_results.toLocaleString()} movies`;
    if (!results.length) {
      statusEl.textContent =
        s.list === "mylist" && !s.q && !s.genre
          ? "Your list is empty. Tap ♡ on any movie to save it here."
          : s.q
          ? `No movies match “${s.q}”. Check the spelling or try another title.`
          : "No movies found.";
    }
    renderPagination(s.page, totalPages);
  } catch (err) {
    console.error(err);
    if (id !== renderId) return;
    main.innerHTML = "";
    statusEl.textContent = "";
    statusEl.appendChild(errorBox(`Couldn't load movies. ${err.message || ""}`, render));
  }
}

// Keep My List view in sync when a movie is removed from it.
document.addEventListener("watchlist-change", () => {
  if (readState().list === "mylist" && !readState().q && !readState().genre) render();
});

// ---------- Pagination ----------
function pageNumbers(current, total) {
  const pages = new Set([1, total, current, current - 1, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((p) => pages.add(p));
  if (current >= total - 2) [total - 1, total - 2, total - 3].forEach((p) => pages.add(p));
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out = [];
  sorted.forEach((p, i) => {
    if (i && p - sorted[i - 1] > 1) out.push("…");
    out.push(p);
  });
  return out;
}

function renderPagination(current, total) {
  pagerEl.innerHTML = "";
  if (total <= 1) return;
  const button = (label, page, { disabled = false, active = false, aria } = {}) => {
    const b = el("button", "page-btn" + (active ? " active" : ""), label);
    b.type = "button";
    b.disabled = disabled;
    if (aria) b.setAttribute("aria-label", aria);
    if (active) b.setAttribute("aria-current", "page");
    b.addEventListener("click", () => {
      go({ page });
      document.querySelector(".toolbar").scrollIntoView({ behavior: "smooth" });
    });
    return b;
  };
  pagerEl.appendChild(button("‹ Prev", current - 1, { disabled: current === 1, aria: "Previous page" }));
  pageNumbers(current, total).forEach((p) =>
    pagerEl.appendChild(p === "…" ? el("span", "page-gap", "…") : button(String(p), p, { active: p === current }))
  );
  pagerEl.appendChild(button("Next ›", current + 1, { disabled: current === total, aria: "Next page" }));
}

// ---------- Hero carousel ----------
const hero = {
  el: document.getElementById("hero"),
  bg: document.getElementById("hero-bg"),
  movies: [],
  index: 0,
  timer: null,
  loaded: false,
};

function showHero(visible) {
  hero.el.hidden = !visible || !hero.movies.length;
  if (visible && !hero.loaded) loadHero();
}

async function loadHero() {
  hero.loaded = true;
  try {
    const { results } = await tmdb("/trending/movie/week");
    hero.movies = results.filter((m) => m.backdrop_path).slice(0, 5);
    const dots = document.getElementById("hero-dots");
    hero.movies.forEach((m, i) => {
      const d = el("button", "dot");
      d.type = "button";
      d.setAttribute("aria-label", `Show ${m.title}`);
      d.addEventListener("click", () => setHero(i, true));
      dots.appendChild(d);
      new Image().src = imageUrl(m.backdrop_path, "w1280"); // preload
    });
    const s = readState();
    hero.el.hidden = !(!s.q && s.list !== "mylist" && !s.genre && s.page === 1) || !hero.movies.length;
    setHero(0);
  } catch (err) {
    console.error(err);
  }
}

function setHero(i, userClicked = false) {
  hero.index = i;
  const m = hero.movies[i];
  if (!m) return;
  hero.bg.style.backgroundImage = `url(${imageUrl(m.backdrop_path, "w1280")})`;
  document.getElementById("hero-title").textContent = m.title;
  document.getElementById("hero-overview").textContent = m.overview;
  document.getElementById("hero-more").href = `moviedetails.html?movieId=${m.id}`;

  const meta = document.getElementById("hero-meta");
  meta.innerHTML = "";
  const score = Number(m.vote_average || 0);
  if (score) meta.appendChild(el("span", `badge ${ratingColor(score)}`, `★ ${score.toFixed(1)}`));
  if (m.release_date) meta.appendChild(el("span", "", m.release_date.slice(0, 4)));
  const names = (m.genre_ids || []).map((g) => genres.find((x) => x.id === g)?.name).filter(Boolean).slice(0, 3);
  if (names.length) meta.appendChild(el("span", "", names.join(" · ")));

  const save = document.getElementById("hero-save");
  save.textContent = Watchlist.has(m.id) ? "♥ In My List" : "♡ My List";
  save.onclick = () => {
    const added = Watchlist.toggle(m);
    toast(added ? `Added “${m.title}” to My List` : `Removed “${m.title}” from My List`);
    setHero(hero.index);
    document.dispatchEvent(new CustomEvent("watchlist-change"));
  };

  document.querySelectorAll("#hero-dots .dot").forEach((d, j) => d.classList.toggle("active", j === i));
  hero.el.classList.remove("fade");
  void hero.el.offsetWidth; // restart the fade animation
  hero.el.classList.add("fade");

  clearInterval(hero.timer);
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    hero.timer = setInterval(() => setHero((hero.index + 1) % hero.movies.length), userClicked ? 12000 : 8000);
  }
}

// ---------- Start ----------
buildTabs();
buildChips();
render();
