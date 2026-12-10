const personEl = document.getElementById("person");

const longDate = (d) =>
  d ? new Date(d + "T00:00:00").toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : null;

function age(birthday, deathday) {
  if (!birthday) return null;
  const end = deathday ? new Date(deathday) : new Date();
  const b = new Date(birthday);
  let a = end.getFullYear() - b.getFullYear();
  if (end.getMonth() < b.getMonth() || (end.getMonth() === b.getMonth() && end.getDate() < b.getDate())) a--;
  return a;
}

async function load() {
  const id = new URLSearchParams(location.search).get("id");
  if (!id) {
    personEl.innerHTML = "";
    personEl.appendChild(el("p", "status pad-top", "No person selected."));
    return;
  }

  let p;
  try {
    p = await tmdb(`/person/${encodeURIComponent(id)}`, { append_to_response: "movie_credits,external_ids" });
  } catch (err) {
    console.error(err);
    personEl.innerHTML = "";
    const wrap = el("div", "pad-top");
    wrap.appendChild(errorBox(`Couldn't load this person. ${err.message || ""}`, load));
    personEl.appendChild(wrap);
    return;
  }

  document.title = `${p.name} · BKMovies`;
  personEl.innerHTML = "";

  // ---------- Header ----------
  const hero = el("section", "person-hero");
  const inner = el("div", "detail-hero-inner");
  const photo = el("img", "detail-poster");
  photo.src = imageUrl(p.profile_path, "h632");
  photo.alt = p.name;
  inner.appendChild(photo);

  const info = el("div", "detail-info");
  info.appendChild(el("p", "hero-kicker", p.known_for_department || "Person"));
  info.appendChild(el("h1", "", p.name));

  const facts = el("dl", "facts");
  const a = age(p.birthday, p.deathday);
  [
    ["Born", p.birthday ? `${longDate(p.birthday)}${!p.deathday && a !== null ? ` (age ${a})` : ""}` : null],
    ["Died", p.deathday ? `${longDate(p.deathday)} (aged ${a})` : null],
    ["Birthplace", p.place_of_birth],
    ["Movies", p.movie_credits?.cast?.length ? String(new Set(p.movie_credits.cast.map((c) => c.id)).size) : null],
  ].forEach(([label, value]) => {
    if (!value) return;
    const row = el("div", "fact");
    row.append(el("dt", "", label), el("dd", "", value));
    facts.appendChild(row);
  });

  if (p.biography) {
    const bio = el("div", "bio");
    p.biography.split(/\n+/).forEach((para) => bio.appendChild(el("p", "", para)));
    info.appendChild(bio);
    requestAnimationFrame(() => {
      if (bio.scrollHeight > bio.clientHeight + 4) {
        const more = el("button", "link-btn", "Read more");
        more.type = "button";
        more.addEventListener("click", () => {
          const open = bio.classList.toggle("open");
          more.textContent = open ? "Show less" : "Read more";
        });
        bio.after(more);
      } else bio.classList.add("open");
    });
  } else {
    info.appendChild(el("p", "detail-overview muted", "No biography available yet."));
  }

  // Links
  const ex = p.external_ids || {};
  const links = el("div", "hero-actions");
  const ext = (label, href) => {
    const l = el("a", "btn btn-ghost", label);
    l.href = href;
    l.target = "_blank";
    l.rel = "noopener";
    links.appendChild(l);
  };
  if (ex.imdb_id) ext("IMDb ↗", `https://www.imdb.com/name/${ex.imdb_id}`);
  if (ex.instagram_id) ext("Instagram ↗", `https://www.instagram.com/${ex.instagram_id}`);
  if (ex.twitter_id) ext("X ↗", `https://x.com/${ex.twitter_id}`);
  const share = el("button", "btn btn-icon", "Share");
  share.type = "button";
  share.addEventListener("click", () => shareLink(`${p.name} on BKMovies`));
  links.appendChild(share);
  info.appendChild(links);
  info.appendChild(facts);

  inner.appendChild(info);
  hero.appendChild(inner);
  personEl.appendChild(hero);

  const content = el("div", "page");

  // ---------- Known for ----------
  const cast = p.movie_credits?.cast || [];
  const crew = p.movie_credits?.crew || [];
  const pool = p.known_for_department === "Acting" || !crew.length ? cast : crew;
  const seen = new Set();
  const knownFor = [...pool]
    .filter((m) => m.poster_path && !seen.has(m.id) && seen.add(m.id))
    .sort((x, y) => (y.vote_count || 0) - (x.vote_count || 0))
    .slice(0, 12);
  if (knownFor.length) {
    const sec = el("section", "detail-section");
    const head = el("div", "section-head");
    head.appendChild(el("h2", "", "Known for"));
    sec.appendChild(head);
    const grid = el("div", "grid");
    knownFor.forEach((m) => grid.appendChild(movieCard(m)));
    sec.appendChild(grid);
    content.appendChild(sec);
  }

  // ---------- Filmography ----------
  const groups = [["Acting", cast.map((c) => ({ ...c, role: c.character }))]];
  const byDept = {};
  crew.forEach((c) => (byDept[c.department] ||= []).push({ ...c, role: c.job }));
  Object.entries(byDept).forEach(([dept, list]) => groups.push([dept, list]));

  const usable = groups.filter(([, list]) => list.length);
  if (usable.length) {
    const sec = el("section", "detail-section");
    const head = el("div", "section-head");
    head.appendChild(el("h2", "", "Filmography"));
    const tabs = el("div", "tabs small-tabs");
    head.appendChild(tabs);
    sec.appendChild(head);
    const listEl = el("ol", "filmography");
    sec.appendChild(listEl);

    const draw = (list) => {
      listEl.innerHTML = "";
      // merge duplicate entries (same movie, several roles)
      const merged = new Map();
      list.forEach((m) => {
        const cur = merged.get(m.id);
        if (cur) {
          if (m.role && !cur.roles.includes(m.role)) cur.roles.push(m.role);
        } else merged.set(m.id, { ...m, roles: m.role ? [m.role] : [] });
      });
      [...merged.values()]
        .sort((x, y) => (y.release_date || "9999").localeCompare(x.release_date || "9999"))
        .forEach((m) => {
          const li = el("li");
          li.appendChild(el("span", "film-year", m.release_date ? m.release_date.slice(0, 4) : "TBA"));
          const link = el("a", "film-title", m.title);
          link.href = `moviedetails.html?movieId=${m.id}`;
          const text = el("div");
          text.appendChild(link);
          if (m.roles.length) text.appendChild(el("span", "muted", ` as ${m.roles.join(", ")}`));
          li.appendChild(text);
          listEl.appendChild(li);
        });
    };

    usable.forEach(([name, list], i) => {
      const t = el("button", "tab" + (i === 0 ? " active" : ""), `${name} (${new Set(list.map((m) => m.id)).size})`);
      t.type = "button";
      t.addEventListener("click", () => {
        tabs.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === t));
        draw(list);
      });
      tabs.appendChild(t);
    });
    draw(usable[0][1]);
    content.appendChild(sec);
  }

  personEl.appendChild(content);
}

load();
