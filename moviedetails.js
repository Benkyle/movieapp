const detailEl = document.getElementById("detail");
const modal = document.getElementById("trailer-modal");
const frame = document.getElementById("trailer-frame");

// ---------- Small helpers ----------
const money = (n) => "$" + n.toLocaleString("en-US");
const runtime = (mins) => (mins ? (Math.floor(mins / 60) ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`) : null);
const longDate = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : null);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function section(title, extra) {
  const sec = el("section", "detail-section");
  const head = el("div", "section-head");
  head.appendChild(el("h2", "", title));
  if (extra) head.appendChild(extra);
  sec.appendChild(head);
  return sec;
}

function button(label, className, onClick) {
  const b = el("button", className, label);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

// Saves an image through a blob so the browser downloads it instead of opening it.
async function downloadImage(path, filename, btn) {
  const original = btn?.textContent;
  try {
    if (btn) btn.textContent = "Downloading…";
    const res = await fetch(IMG_BASE + "original" + path);
    if (!res.ok) throw new Error(res.status);
    const url = URL.createObjectURL(await res.blob());
    const a = el("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast("Download started");
  } catch (err) {
    console.error(err);
    window.open(IMG_BASE + "original" + path, "_blank", "noopener"); // fallback: open full size
  } finally {
    if (btn) btn.textContent = original;
  }
}

function openTrailer(key) {
  frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?autoplay=1&rel=0`;
  modal.showModal();
}
function closeTrailer() {
  modal.close();
}
modal.addEventListener("close", () => (frame.src = "about:blank"));
modal.querySelector(".modal-close").addEventListener("click", closeTrailer);
modal.addEventListener("click", (e) => e.target === modal && closeTrailer());

function userRegion() {
  const saved = localStorage.getItem("bkm-region");
  if (saved) return saved;
  for (const lang of navigator.languages || [navigator.language]) {
    const region = lang.split("-")[1];
    if (region && region.length === 2) return region.toUpperCase();
  }
  return "US";
}

const regionNames = typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
const regionName = (code) => {
  try {
    return regionNames?.of(code) || code;
  } catch {
    return code;
  }
};

// ---------- Page ----------
async function load() {
  const movieId = new URLSearchParams(location.search).get("movieId");
  if (!movieId) {
    detailEl.innerHTML = "";
    detailEl.appendChild(el("p", "status pad-top", "No movie selected."));
    return;
  }

  let m;
  try {
    m = await tmdb(`/movie/${encodeURIComponent(movieId)}`, {
      append_to_response: "credits,videos,recommendations,similar,watch/providers,images,release_dates",
      include_image_language: "en,null",
    });
  } catch (err) {
    console.error(err);
    detailEl.innerHTML = "";
    detailEl.appendChild(el("p", "status pad-top", "Couldn't load this movie. It may not exist, or the connection failed."));
    return;
  }

  document.title = `${m.title} (${(m.release_date || "").slice(0, 4)}) · BKMovies`;
  detailEl.innerHTML = "";
  detailEl.append(buildHero(m));

  const content = el("div", "page");
  content.append(buildWatch(m));
  [buildCast(m), buildDownloads(m), buildMore(m)].forEach((s) => s && content.appendChild(s));
  detailEl.appendChild(content);
}

function pickTrailer(m) {
  const vids = (m.videos?.results || []).filter((v) => v.site === "YouTube");
  return (
    vids.find((v) => v.type === "Trailer" && v.official) ||
    vids.find((v) => v.type === "Trailer") ||
    vids.find((v) => v.type === "Teaser")
  );
}

function certification(m) {
  const region = userRegion();
  const pick = (code) =>
    m.release_dates?.results?.find((r) => r.iso_3166_1 === code)?.release_dates.find((d) => d.certification)?.certification;
  return pick(region) || pick("US");
}

function buildHero(m) {
  const hero = el("section", "detail-hero");
  if (m.backdrop_path) hero.style.setProperty("--backdrop", `url(${imageUrl(m.backdrop_path, "original")})`);

  const inner = el("div", "detail-hero-inner");
  const poster = el("img", "detail-poster");
  poster.src = imageUrl(m.poster_path, "w500");
  poster.alt = `${m.title} poster`;
  inner.appendChild(poster);

  const info = el("div", "detail-info");
  info.appendChild(el("h1", "", m.title));
  if (m.tagline) info.appendChild(el("p", "tagline", m.tagline));

  const meta = el("div", "hero-meta");
  const score = Number(m.vote_average || 0);
  if (score) {
    const badge = el("span", `badge ${ratingColor(score)}`, `★ ${score.toFixed(1)}`);
    badge.title = `${m.vote_count.toLocaleString()} votes on TMDB`;
    meta.appendChild(badge);
  }
  const cert = certification(m);
  if (cert) meta.appendChild(el("span", "cert", cert));
  if (m.release_date) meta.appendChild(el("span", "", m.release_date.slice(0, 4)));
  if (m.runtime) meta.appendChild(el("span", "", runtime(m.runtime)));
  info.appendChild(meta);

  const genreRow = el("div", "genre-row");
  (m.genres || []).forEach((g) => {
    const a = el("a", "chip", g.name);
    a.href = `index.html?genre=${g.id}`;
    genreRow.appendChild(a);
  });
  info.appendChild(genreRow);

  info.appendChild(el("p", "detail-overview", m.overview || "No overview available."));

  // Actions
  const actions = el("div", "hero-actions");
  const trailer = pickTrailer(m);
  if (trailer) actions.appendChild(button("▶ Play trailer", "btn btn-primary", () => openTrailer(trailer.key)));

  const save = button("", "btn btn-ghost", () => {
    const added = Watchlist.toggle(m);
    toast(added ? `Added to My List` : `Removed from My List`);
    setSave();
  });
  const setSave = () => (save.textContent = Watchlist.has(m.id) ? "♥ In My List" : "♡ My List");
  setSave();
  actions.appendChild(save);

  actions.appendChild(
    button("↗ Where to watch", "btn btn-ghost", () => document.getElementById("watch").scrollIntoView({ behavior: "smooth" }))
  );

  if (m.poster_path || m.backdrop_path) {
    actions.appendChild(
      button("⤓ Download", "btn btn-ghost", () => document.getElementById("downloads").scrollIntoView({ behavior: "smooth" }))
    );
  }

  actions.appendChild(
    button("Share", "btn btn-icon", async () => {
      const data = { title: m.title, text: `${m.title} on BKMovies`, url: location.href };
      try {
        if (navigator.share) await navigator.share(data);
        else {
          await navigator.clipboard.writeText(location.href);
          toast("Link copied to clipboard");
        }
      } catch {}
    })
  );
  info.appendChild(actions);

  // Facts
  const crew = m.credits?.crew || [];
  const director = crew.filter((c) => c.job === "Director").map((c) => c.name).join(", ");
  const writers = [...new Set(crew.filter((c) => ["Screenplay", "Writer"].includes(c.job)).map((c) => c.name))].slice(0, 3).join(", ");
  const facts = el("dl", "facts");
  [
    ["Director", director],
    ["Writers", writers],
    ["Release date", longDate(m.release_date)],
    ["Status", m.status],
    ["Budget", m.budget ? money(m.budget) : null],
    ["Box office", m.revenue ? money(m.revenue) : null],
    ["Language", m.spoken_languages?.map((l) => l.english_name).join(", ")],
  ].forEach(([label, value]) => {
    if (!value) return;
    const row = el("div", "fact");
    row.append(el("dt", "", label), el("dd", "", value));
    facts.appendChild(row);
  });
  info.appendChild(facts);

  inner.appendChild(info);
  hero.appendChild(inner);
  return hero;
}

// ---------- Where to watch ----------
function buildWatch(m) {
  const all = m["watch/providers"]?.results || {};
  const codes = Object.keys(all).sort((a, b) => regionName(a).localeCompare(regionName(b)));

  const select = el("select", "region-select");
  select.setAttribute("aria-label", "Country");
  let region = userRegion();
  if (!all[region] && all.US) region = "US";
  [...new Set([region, ...codes])].forEach((c) => {
    const o = el("option", "", regionName(c));
    o.value = c;
    select.appendChild(o);
  });
  select.value = region;

  const sec = section("Where to watch", select);
  sec.id = "watch";
  const body = el("div", "watch-body");
  sec.appendChild(body);

  const draw = () => {
    body.innerHTML = "";
    const data = all[select.value];
    const groups = [
      ["flatrate", "Stream"],
      ["free", "Free"],
      ["ads", "Free with ads"],
      ["rent", "Rent"],
      ["buy", "Buy"],
    ];
    let any = false;
    groups.forEach(([key, label]) => {
      const list = data?.[key];
      if (!list?.length) return;
      any = true;
      const group = el("div", "watch-group");
      group.appendChild(el("h3", "", label));
      const row = el("div", "provider-row");
      list
        .sort((a, b) => a.display_priority - b.display_priority)
        .forEach((p) => {
          const a = el("a", "provider");
          a.href = data.link;
          a.target = "_blank";
          a.rel = "noopener";
          a.title = `${label} on ${p.provider_name}`;
          const img = el("img");
          img.src = imageUrl(p.logo_path, "w92");
          img.alt = p.provider_name;
          img.loading = "lazy";
          a.append(img, el("span", "", p.provider_name));
          row.appendChild(a);
        });
      group.appendChild(row);
      body.appendChild(group);
    });
    if (!any) {
      body.appendChild(el("p", "muted", `Not available to stream, rent or buy in ${regionName(select.value)} right now. Try another country.`));
    } else {
      body.appendChild(el("p", "muted small", "Opens the TMDB page with links to each service. Availability by JustWatch."));
    }
  };
  select.addEventListener("change", () => {
    localStorage.setItem("bkm-region", select.value);
    draw();
  });
  draw();
  return sec;
}

// ---------- Cast ----------
function buildCast(m) {
  const cast = (m.credits?.cast || []).slice(0, 15);
  if (!cast.length) return null;
  const sec = section("Top cast");
  const row = el("div", "rail");
  cast.forEach((p) => {
    const card = el("div", "person");
    const img = el("img");
    img.src = imageUrl(p.profile_path, "w185");
    img.alt = "";
    img.loading = "lazy";
    card.append(img, el("strong", "", p.name), el("span", "", p.character));
    row.appendChild(card);
  });
  sec.appendChild(row);
  return sec;
}

// ---------- Downloads (official posters & wallpapers) ----------
function buildDownloads(m) {
  const backdrops = (m.images?.backdrops || []).slice(0, 6);
  const posters = (m.images?.posters || []).slice(0, 6);
  if (!backdrops.length && m.backdrop_path) backdrops.push({ file_path: m.backdrop_path, width: 0, height: 0 });
  if (!posters.length && m.poster_path) posters.push({ file_path: m.poster_path, width: 0, height: 0 });
  if (!backdrops.length && !posters.length) return null;

  const sec = section("Wallpapers & posters");
  sec.id = "downloads";
  sec.appendChild(el("p", "muted small", "Full-resolution official artwork from TMDB. Click to download."));

  const tile = (img, kind, i) => {
    const t = el("button", `art art-${kind}`);
    t.type = "button";
    const pic = el("img");
    pic.src = imageUrl(img.file_path, kind === "wall" ? "w780" : "w342");
    pic.alt = "";
    pic.loading = "lazy";
    const label = el("span", "art-label", img.width ? `⤓ ${img.width}×${img.height}` : "⤓ Download");
    t.append(pic, label);
    t.setAttribute("aria-label", `Download ${kind === "wall" ? "wallpaper" : "poster"} ${i + 1}`);
    t.addEventListener("click", () =>
      downloadImage(img.file_path, `${slug(m.title)}-${kind === "wall" ? "wallpaper" : "poster"}-${i + 1}.jpg`, label)
    );
    return t;
  };

  if (backdrops.length) {
    const grid = el("div", "art-grid walls");
    backdrops.forEach((b, i) => grid.appendChild(tile(b, "wall", i)));
    sec.appendChild(grid);
  }
  if (posters.length) {
    const grid = el("div", "art-grid posters");
    posters.forEach((p, i) => grid.appendChild(tile(p, "poster", i)));
    sec.appendChild(grid);
  }
  return sec;
}

// ---------- More like this ----------
function buildMore(m) {
  const recs = m.recommendations?.results?.length ? m.recommendations.results : m.similar?.results || [];
  const list = recs.filter((r) => r.poster_path).slice(0, 12);
  if (!list.length) return null;
  const sec = section("More like this");
  const grid = el("div", "grid");
  list.forEach((r) => grid.appendChild(movieCard(r)));
  sec.appendChild(grid);
  return sec;
}

load();
