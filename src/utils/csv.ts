import type { ImportedTrackDraft, MediaType, OstEntry } from '../types/ost';
import { createEntryId, generateNextCatalogNumber } from './storage';
import { extractSpotifyTrackId, guessSourceTitleFromAlbum } from './spotify';

/**
 * RFC 4180-compliant CSV parser supporting quoted commas, escaped quotes, and multiline cells.
 */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const normalized = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell);
        cell = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  const lowered = headers.map((h) => h.trim().toLowerCase());
  for (const candidate of candidates) {
    const idx = lowered.findIndex((h) => h === candidate || h.includes(candidate));
    if (idx >= 0) return idx;
  }
  return -1;
}

/**
 * Parses Exportify CSV exports (or Museum of OST CSV exports) into track drafts.
 */
export function parseSpotifyCsvToDrafts(
  csvText: string,
  playlistSource: string,
  existingTrackIds: Set<string>,
  existingKeys: Set<string>,
): ImportedTrackDraft[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error('CSV must include a header row and at least one track row.');
  }

  const headers = rows[0];
  const titleIdx = findColumnIndex(headers, ['track name', 'title', 'song']);
  const artistIdx = findColumnIndex(headers, ['artist name(s)', 'artist name', 'composer', 'artist']);
  const albumIdx = findColumnIndex(headers, ['album name', 'album']);
  const sourceIdx = findColumnIndex(headers, ['film / source', 'source', 'movie']);
  const uriIdx = findColumnIndex(headers, ['track uri', 'spotify url', 'track id', 'spotify']);
  const durationIdx = findColumnIndex(headers, ['duration (ms)', 'duration_ms', 'duration']);
  const releaseIdx = findColumnIndex(headers, ['album release date', 'release date', 'year']);

  if (titleIdx === -1) {
    throw new Error('Could not find a "Track Name" or "Title" column in this CSV.');
  }

  const drafts: ImportedTrackDraft[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const title = (r[titleIdx] ?? '').trim();
    if (!title) continue;

    const composer = artistIdx >= 0 ? (r[artistIdx] ?? '').replace(/;/g, ', ').trim() : '';
    const album = albumIdx >= 0 ? (r[albumIdx] ?? '').trim() : '';
    const rawSource = sourceIdx >= 0 ? (r[sourceIdx] ?? '').trim() : '';
    const rawUri = uriIdx >= 0 ? (r[uriIdx] ?? '').trim() : '';
    const spotifyTrackId = extractSpotifyTrackId(rawUri);
    const spotifyUrl = spotifyTrackId ? `https://open.spotify.com/track/${spotifyTrackId}` : '';

    const rawDuration = durationIdx >= 0 ? parseInt(r[durationIdx] ?? '', 10) : NaN;
    const durationMs = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : null;

    const rawDate = releaseIdx >= 0 ? (r[releaseIdx] ?? '').trim() : '';
    const yearMatch = rawDate.match(/(\d{4})/);
    const year = yearMatch ? parseInt(yearMatch[1], 10) : null;

    const key = `${title.toLowerCase()}::${composer.toLowerCase()}`;
    const isDuplicate =
      (spotifyTrackId !== '' && existingTrackIds.has(spotifyTrackId)) || existingKeys.has(key);

    drafts.push({
      tempId: `csv-${i}-${spotifyTrackId || title}`,
      title,
      composer,
      album,
      sourceTitle: rawSource || guessSourceTitleFromAlbum(album),
      year,
      durationMs,
      artworkUrl: '',
      spotifyTrackId,
      spotifyUrl,
      playlistSource: playlistSource || 'CSV Playlist Import',
      isDuplicate,
      selected: !isDuplicate,
    });
  }

  return drafts;
}

export function draftsToEntries(
  drafts: ImportedTrackDraft[],
  existingEntries: OstEntry[],
  options: {
    museumId?: string;
    catalogPrefix?: string;
    defaultMediaType: MediaType;
    defaultMoods: string[];
    defaultGenres: string[];
    defaultInstruments: string[];
  },
): OstEntry[] {
  const now = new Date().toISOString();
  const working = [...existingEntries];
  const created: OstEntry[] = [];
  const museumId = options.museumId || 'ost';
  const catalogPrefix = options.catalogPrefix || 'OST';

  for (const d of drafts) {
    if (!d.selected) continue;
    const catalogNumber = generateNextCatalogNumber(working, catalogPrefix);
    const entry: OstEntry = {
      id: createEntryId(),
      museumId,
      catalogNumber,
      title: d.title.trim(),
      sourceTitle: d.sourceTitle.trim() || guessSourceTitleFromAlbum(d.album),
      year: d.year,
      composer: d.composer.trim(),
      album: d.album.trim(),
      durationMs: d.durationMs,
      artworkUrl: d.artworkUrl.trim(),
      accentHue: hashToWarmHue(`${d.title}-${d.composer}`),
      spotifyTrackId: d.spotifyTrackId.trim(),
      spotifyUrl: d.spotifyUrl.trim(),
      sceneContext: '',
      sceneTimestamp: '',
      songMeaning: '',
      lyrics: '',
      era: '',
      majorWork: '',
      makingOfContext: '',
      soundDescription: '',
      sheetMusicUrl: '',
      sheetMusicNote: '',
      moods: [...options.defaultMoods],
      genres: [...options.defaultGenres],
      instruments: [...options.defaultInstruments],
      keySignature: '',
      mediaType: options.defaultMediaType,
      playlistSource: d.playlistSource.trim(),
      createdAt: now,
      updatedAt: now,
    };
    working.push(entry);
    created.push(entry);
  }

  return created;
}

export function hashToWarmHue(seed: string): number {
  const palette = [22, 32, 38, 44, 198, 212, 16, 145, 260, 8];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 10000;
  }
  return palette[Math.abs(hash) % palette.length];
}
