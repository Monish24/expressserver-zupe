# Zupe server

The server half of [Zupe](https://github.com/Monish24/Zupe), a music website first built in 2022 as a final-year project. It handles accounts, favourites, each person's library, the home page rows, and finding songs. Song information comes from Spotify and songs play through YouTube.

## Try it without any keys

You need [Node.js](https://nodejs.org) 22.13 or newer.

```
npm install
npm run demo
```

This serves made-up songs on http://127.0.0.1:3000. Start the website next to it and open the website's address.

## Run it with real songs

1. Copy `.env.example` to `.env`.
2. **Spotify:** in the [Spotify dashboard](https://developer.spotify.com/dashboard), open the Zupe app (its owner needs Premium) and copy the client id and secret into `.env`.
3. **YouTube:** in [Google Cloud](https://console.cloud.google.com), enable "YouTube Data API v3", create an API key and copy it into `.env`.
4. Run `npm start`.

Everything is kept in one file, `zupe.sqlite`. To use MySQL as in 2022, set `MYSQL_URL` in `.env`. The tables have new names, so tables from the 2022 version are left alone.

Sign-up only asks for an emailed code when `GMAIL_USER` and `GMAIL_APP_PASSWORD` are set.

## Limits to know about

- YouTube allows 100 new song lookups a day. The server remembers each answer for 29 days, so replaying a song doesn't count again.
- Spotify has removed related artists, artists' top songs, featured playlists and its new releases list. The server fills most of these gaps using Spotify's search. Related artists are the ones who turn up most often in playlists people made around an artist.
- Spotify's and YouTube's rules don't allow combining the two like this, so this setup is for private use. Going public needs a different song source: write another `Catalogue` (see `src/music/types.ts`) and return it from `createMusic()` in `src/music/index.ts`.

## Where things are

| Folder | What it does |
|---|---|
| `src/routes` | The addresses the website calls |
| `src/database` | Everything that is saved |
| `src/music` | Spotify, YouTube and the demo songs |

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the server and restarts it when code changes |
| `npm test` | Runs the tests (no keys or internet needed) |
| `npm run lint` | Checks the code for mistakes |
