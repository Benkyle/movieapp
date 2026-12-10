const main = document.getElementById("main");
const tagsEl = document.getElementById("tags");
const dropdownEl = document.querySelector(".dropdown-content");
const headingEl = document.getElementById("view-title");
const loadMoreBtn = document.getElementById("load-more");
const statusEl = document.getElementById("status");
const form = document.getElementById("form");
const searchInput = document.getElementById("search");

// What the grid is currently showing.
const state = { mode: "trending", genreId: null, genreName: "", query: "", page: 1, totalPages: 1 };

// ---------- Genres ----------
async function setGenres() {
  try {
    const { genres } = await tmdb("/genre/movie/list");
    const all = { id: null, name: "Trending" };
    [all, ...genres].forEach((genre) => {
      const tag = el("button", "tags", genre.name);
      tag.type = "button";
      tag.dataset.genre = genre.id ?? "";
      tag.addEventListener("click", () => selectGenre(genre));
      tagsEl.appendChild(tag);

      const link = el("a", "", genre.name);
      link.href = "#";
      link.addEventListener("click", (e) => {
        e.preventDefault();
        selectGenre(genre);
      });
      dropdownEl.appendChild(link);
    });
    highlightTag();
  } catch (err) {
    console.error(err);
  }
}

function selectGenre(genre) {
  searchInput.value = "";
  Object.assign(state, {
    mode: genre.id ? "genre" : "trending",
    genreId: genre.id,
    genreName: genre.name,
    query: "",
    page: 1,
  });
  loadMovies();
}

function highlightTag() {
  const active = state.mode === "genre" ? String(state.genreId) : state.mode === "trending" ? "" : null;
  tagsEl.querySelectorAll(".tags").forEach((t) => {
    t.classList.toggle("active", t.dataset.genre === active);
  });
}

// ---------- Search ----------
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const query = searchInput.value.trim();
  if (!query) return selectGenre({ id: null, name: "Trending" });
  Object.assign(state, { mode: "search", query, genreId: null, page: 1 });
  loadMovies();
});

// ---------- Loading movies ----------
function requestForState() {
  if (state.mode === "search") return tmdb("/search/movie", { query: state.query, page: state.page });
  if (state.mode === "genre")
    return tmdb("/discover/movie", { with_genres: state.genreId, sort_by: "popularity.desc", page: state.page });
  return tmdb("/trending/movie/day", { page: state.page });
}

function titleForState() {
  if (state.mode === "search") return `Results for “${state.query}”`;
  if (state.mode === "genre") return `${state.genreName} movies`;
  return "Trending today";
}

async function loadMovies(append = false) {
  headingEl.textContent = titleForState();
  highlightTag();
  if (!append) main.innerHTML = "";
  statusEl.textContent = "Loading…";
  loadMoreBtn.hidden = true;

  try {
    const data = await requestForState();
    state.totalPages = Math.min(data.total_pages || 1, 500); // TMDB caps at 500 pages
    showMovies(data.results || []);
    if (!append && !data.results?.length) statusEl.textContent = "No movies found. Try another search.";
    else statusEl.textContent = "";
    loadMoreBtn.hidden = state.page >= state.totalPages;
  } catch (err) {
    console.error(err);
    statusEl.textContent = "Couldn't load movies. Check your connection and try again.";
  }
}

loadMoreBtn.addEventListener("click", () => {
  state.page += 1;
  loadMovies(true);
});

function showMovies(movies) {
  movies.forEach(({ title, poster_path, overview, vote_average, id, release_date }) => {
    const card = el("a", "movie");
    card.href = `moviedetails.html?movieId=${id}`;

    const img = el("img");
    img.src = imageUrl(poster_path);
    img.alt = title;
    img.loading = "lazy";
    card.appendChild(img);

    const info = el("div", "movie-info");
    const score = Number(vote_average || 0);
    const rating = el("span", ratingColor(score), score ? score.toFixed(1) : "–");
    const year = release_date ? ` (${release_date.slice(0, 4)})` : "";
    info.append(rating, el("h3", "", title + year));
    card.appendChild(info);

    const ov = el("div", "overview");
    ov.append(el("h3", "", "Overview"), el("p", "", overview || "No overview available."));
    card.appendChild(ov);

    main.appendChild(card);
  });
}

// Searches submitted from other pages arrive as index.html?q=...
const initialQuery = new URLSearchParams(window.location.search).get("q")?.trim();
if (initialQuery) {
  searchInput.value = initialQuery;
  Object.assign(state, { mode: "search", query: initialQuery });
}

setGenres();
loadMovies();
