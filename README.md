# Museum of OST

A dark-themed web app for cataloging original soundtracks from Spotify with:

- **Scene Context** and optional film timestamp
- **How It Was Made** recording notes and background
- **What It Sounds Like** description of tempo, texture, and dynamics
- **Sheet Music** optional link, arrangement note, or image preview (only shown when added)
- **Mood, Genre & Instrument** tagging with multi-facet filtering
- **Composers** view grouping tracks by composer with common moods and instruments
- **Sorting & Views**: switch between gallery cards and a sortable table (Date Added, Track Title, Film, Composer, Release Year, Duration, Catalog #, or Notes Completeness)
- **Annotation Queue** for filling in notes on tracks imported from Spotify
- **Local storage** with optional **MongoDB** sync (when deployed on Vercel), plus **JSON backup** and **CSV export**

## Running Locally

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Importing from Spotify

Click **Import Spotify** in the top navigation bar to choose from three import workflows:

1. **Spotify API (OAuth PKCE, no backend needed)**
   - Create a free app at the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard).
   - Add the Redirect URI displayed inside the modal (for example, `http://127.0.0.1:5173/`).
   - Paste your Client ID, connect your Spotify account, and browse your playlists or paste any playlist URL to import tracks with cover art, duration, and embedded players.
2. **Paste Track Links**
   - Paste one or multiple `https://open.spotify.com/track/...` links to pull metadata and artwork via Spotify's public oEmbed endpoint with no API keys required.
3. **Exportify CSV / JSON Backup**
   - Export a playlist CSV with [Exportify](https://exportify.net) and drag it into the modal, or restore a previously exported Museum of OST JSON backup.
