# Museum of OST

A private, dark cinema-museum web app for curating your favorite original soundtracks from Spotify with:

- **Scene Context** (*In the Frame*) and optional film timestamp
- **How It Was Made** (*Behind the Score*) recording anecdotes and leitmotif notes
- **Mood, Genre & Instrumental** tagging with multi-facet filtering
- **Composer Wing** grouping works by composer with signature moods & instrumentation
- **Sorting & Views** — switch between Gallery Cards and sortable Archive Index Table (sort by Date Added, Track Title, Film, Composer, Release Year, Rating, Duration, Catalog #, or Notes Completeness)
- **Annotation Queue** for fleshing out tracks freshly imported from a Spotify playlist
- **Local-first storage** (`localStorage`) with one-click **JSON backup** and **CSV export**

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

1. **Spotify API (OAuth PKCE — no backend needed)**
   - Create a free app at the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard).
   - Add the Redirect URI displayed inside the modal (for example, `http://127.0.0.1:5173/`).
   - Paste your Client ID, connect your Spotify account, and browse your playlists or paste any playlist URL to import tracks with cover art, duration, and embedded players.
2. **Paste Track Links**
   - Paste one or multiple `https://open.spotify.com/track/...` links to pull metadata & artwork via Spotify's public oEmbed endpoint with zero API keys required.
3. **Exportify CSV / JSON Backup**
   - Export a playlist CSV with [Exportify](https://exportify.net) and drag it straight into the modal, or restore a previously exported Museum of OST JSON backup.
