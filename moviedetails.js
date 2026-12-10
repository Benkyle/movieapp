const detailEl = document.getElementById("detail");

function formatMoney(n) {
  return "$" + n.toLocaleString("en-US");
}

function formatRuntime(mins) {
  if (!mins) return null;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

function fact(label, value) {
  if (!value) return null;
  const row = el("div", "fact");
  row.append(el("dt", "", label), el("dd", "", value));
  return row;
}

async function getMovieDetails() {
  const movieId = new URLSearchParams(window.location.search).get("movieId");
  if (!movieId) {
    detailEl.textContent = "No movie selected.";
    return;
  }

  try {
    const m = await tmdb(`/movie/${encodeURIComponent(movieId)}`, {
      append_to_response: "credits,videos,similar",
    });
    document.title = `${m.title} | BKMovies`;
    detailEl.innerHTML = "";

    // Backdrop
    if (m.backdrop_path) {
      document.body.style.setProperty("--backdrop", `url(${imageUrl(m.backdrop_path, "w1280")})`);
      document.body.classList.add("has-backdrop");
    }

    // Top section: poster + info
    const top = el("section", "detail-top");
    const poster = el("img", "details");
    poster.src = imageUrl(m.poster_path);
    poster.alt = m.title;
    top.appendChild(poster);

    const info = el("div", "moviedetail");
    const year = m.release_date ? ` (${m.release_date.slice(0, 4)})` : "";
    info.appendChild(el("h1", "", m.title + year));
    if (m.tagline) info.appendChild(el("p", "tagline", m.tagline));

    const score = Number(m.vote_average || 0);
    const meta = el("div", "meta");
    if (score) {
      const badge = el("span", `rating ${ratingColor(score)}`, `★ ${score.toFixed(1)}`);
      badge.title = `${m.vote_count.toLocaleString()} votes`;
      meta.appendChild(badge);
    }
    (m.genres || []).forEach((g) => meta.appendChild(el("span", "genre-chip", g.name)));
    info.appendChild(meta);

    info.appendChild(el("h2", "", "Overview"));
    info.appendChild(el("p", "overview-text", m.overview || "No overview available."));

    const director = (m.credits?.crew || []).find((c) => c.job === "Director");
    const facts = el("dl", "facts");
    [
      fact("Director", director?.name),
      fact("Release date", m.release_date),
      fact("Runtime", formatRuntime(m.runtime)),
      fact("Budget", m.budget ? formatMoney(m.budget) : null),
      fact("Revenue", m.revenue ? formatMoney(m.revenue) : null),
      fact("Language", m.spoken_languages?.map((l) => l.english_name).join(", ")),
    ].forEach((f) => f && facts.appendChild(f));
    info.appendChild(facts);
    top.appendChild(info);
    detailEl.appendChild(top);

    // Trailer
    const trailer =
      (m.videos?.results || []).find((v) => v.site === "YouTube" && v.type === "Trailer" && v.official) ||
      (m.videos?.results || []).find((v) => v.site === "YouTube" && v.type === "Trailer");
    if (trailer) {
      const sec = el("section", "detail-section");
      sec.appendChild(el("h2", "", "Trailer"));
      const frame = el("iframe", "trailer");
      frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(trailer.key)}`;
      frame.title = trailer.name;
      frame.allow = "accelerometer; encrypted-media; gyroscope; picture-in-picture";
      frame.allowFullscreen = true;
      frame.loading = "lazy";
      sec.appendChild(frame);
      detailEl.appendChild(sec);
    }

    // Cast
    const cast = (m.credits?.cast || []).slice(0, 12);
    if (cast.length) {
      const sec = el("section", "detail-section");
      sec.appendChild(el("h2", "", "Top cast"));
      const row = el("div", "scroll-row");
      cast.forEach((p) => {
        const card = el("div", "person");
        const img = el("img");
        img.src = imageUrl(p.profile_path, "w185");
        img.alt = p.name;
        img.loading = "lazy";
        card.append(img, el("strong", "", p.name), el("span", "", p.character));
        row.appendChild(card);
      });
      sec.appendChild(row);
      detailEl.appendChild(sec);
    }

    // Similar movies
    const similar = (m.similar?.results || []).slice(0, 12);
    if (similar.length) {
      const sec = el("section", "detail-section");
      sec.appendChild(el("h2", "", "You might also like"));
      const row = el("div", "scroll-row");
      similar.forEach((s) => {
        const card = el("a", "person");
        card.href = `moviedetails.html?movieId=${s.id}`;
        const img = el("img");
        img.src = imageUrl(s.poster_path, "w185");
        img.alt = s.title;
        img.loading = "lazy";
        card.append(img, el("strong", "", s.title));
        row.appendChild(card);
      });
      sec.appendChild(row);
      detailEl.appendChild(sec);
    }
  } catch (err) {
    console.error(err);
    detailEl.textContent = "Couldn't load this movie. It may not exist, or the connection failed.";
  }
}

getMovieDetails();
