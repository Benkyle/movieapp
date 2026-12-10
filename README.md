# BKMovies

Movies at its best. Discover trending, popular and top-rated movies, watch trailers, see the cast and find where to stream them.

**Live site:** https://bkmoviesrating.netlify.app

## Features
- Trending, Popular, Top rated, Upcoming and In cinemas lists, with numbered pagination
- Genre filters with sorting (popularity, rating, newest, box office)
- Live search suggestions for movies and people (press `/` to search)
- Movie pages: trailer, cast, age rating, budget and box office, recommendations
- **Where to watch:** streaming, rent and buy options per country (data by JustWatch)
- Download official posters and wallpapers in full resolution
- Actor and director pages with biography and full filmography
- **My List:** save movies to watch later (stored in your browser)
- Installable web app, plus an Android app (see below)
- Rich link previews when sharing movie links (Netlify Edge Function)

## Run locally
It's plain HTML, CSS and JavaScript. Serve the folder with any static server:

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Android app
The `android/` folder wraps the site in a native Android app (the pages are bundled inside the APK).

```sh
./android/build-apk.sh   # first run installs Java 17, the Android SDK and Gradle
```

The APK is written to `BKMovies.apk`. It's signed with a debug key, so it installs directly
on a phone ("Install unknown apps"). For the Play Store you'd create your own signing key.

## Credits
Movie data and images from [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB.
