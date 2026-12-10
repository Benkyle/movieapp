// Netlify Edge Function: gives shared movie / person links a rich preview
// (title, description, image) on WhatsApp, X, Facebook, Slack, Discord, iMessage...
// It only runs for link-preview bots, so normal visitors are not slowed down.
const TOKEN =
  Netlify.env.get("TMDB_TOKEN") ||
  "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiI3NjZmYzA2ZmRlYTg0ZjAwN2UyZTc1M2FjNGZhOGI5ZCIsInN1YiI6IjY1MDFmNjdiZTBjYTdmMDBjYmViMWMxYyIsInNjb3BlcyI6WyJhcGlfcmVhZCJdLCJ2ZXJzaW9uIjoxfQ.cJKBxFmvEY1mKqmbPh9ykKXgvWgeugb5A0R39WXWuqI";

const BOTS = /bot|crawler|spider|facebookexternalhit|whatsapp|slack|discord|telegram|linkedin|pinterest|skype|embedly|vkshare|preview/i;

const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const trim = (s = "", n = 200) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

export default async (request, context) => {
  const response = await context.next();
  try {
    if (!BOTS.test(request.headers.get("user-agent") || "")) return response;
    const url = new URL(request.url);
    const isPerson = url.pathname.includes("person");
    const id = url.searchParams.get(isPerson ? "id" : "movieId");
    if (!id || !/^\d+$/.test(id)) return response;

    const api = await fetch(`https://api.themoviedb.org/3/${isPerson ? "person" : "movie"}/${id}?language=en-US`, {
      headers: { Authorization: `Bearer ${TOKEN}`, accept: "application/json" },
    });
    if (!api.ok) return response;
    const d = await api.json();

    const title = isPerson
      ? `${d.name} · BKMovies`
      : `${d.title}${d.release_date ? ` (${d.release_date.slice(0, 4)})` : ""} · BKMovies`;
    const rating = !isPerson && d.vote_average ? `★ ${d.vote_average.toFixed(1)} · ` : "";
    const desc = trim(rating + (isPerson ? d.biography || `${d.known_for_department || "Actor"}` : d.overview || ""));
    const img = d.backdrop_path || d.profile_path || d.poster_path;
    const image = img ? `https://image.tmdb.org/t/p/w780${img}` : null;

    let html = await response.text();
    const set = (prop, value, attr = "property") => {
      const re = new RegExp(`<meta ${attr}="${prop}" content="[^"]*">`);
      const tag = `<meta ${attr}="${prop}" content="${esc(value)}">`;
      html = re.test(html) ? html.replace(re, tag) : html.replace("</head>", `    ${tag}\n  </head>`);
    };
    set("og:title", title);
    set("og:description", desc);
    set("og:url", url.toString());
    set("og:type", isPerson ? "profile" : "video.movie");
    if (image) set("og:image", image);
    set("description", desc, "name");
    html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);

    const headers = new Headers(response.headers);
    headers.delete("content-length");
    return new Response(html, { status: response.status, headers });
  } catch {
    return response; // never break the page because of previews
  }
};
