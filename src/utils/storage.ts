import { DEFAULT_MUSEUM, DEFAULT_MUSEUM_ID, SEED_ENTRIES } from '../data/seedData';
import type { MuseumConfig, MuseumExportPayload, OstEntry, SpotifyAuthConfig } from '../types/ost';

const ENTRIES_STORAGE_KEY = 'museum_of_ost_entries_v1';
const MUSEUMS_STORAGE_KEY = 'museum_of_ost_museums_v1';
const ACTIVE_MUSEUM_ID_KEY = 'museum_of_ost_active_museum_v1';
const SPOTIFY_AUTH_KEY = 'museum_of_ost_spotify_auth_v1';
const SPOTLIGHT_ID_KEY = 'museum_of_ost_spotlight_id_v1';
const SPOTLIGHTS_MAP_KEY = 'museum_of_ost_spotlights_v1';
const PKCE_VERIFIER_KEY = 'museum_of_ost_pkce_verifier';
const PKCE_STATE_KEY = 'museum_of_ost_pkce_state';

export function getEntryMuseumId(entry: { museumId?: string }): string {
  const id = entry.museumId?.trim();
  return id || DEFAULT_MUSEUM_ID;
}

export function ensureDefaultMuseum(museums: MuseumConfig[]): MuseumConfig[] {
  if (museums.length === 0) return [DEFAULT_MUSEUM];
  const valid = museums.filter((m) => m && m.id && m.name);
  if (valid.length === 0) return [DEFAULT_MUSEUM];
  return valid;
}

export function loadMuseums(): MuseumConfig[] {
  try {
    const raw = localStorage.getItem(MUSEUMS_STORAGE_KEY);
    if (!raw) return [DEFAULT_MUSEUM];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [DEFAULT_MUSEUM];
    return ensureDefaultMuseum(parsed as MuseumConfig[]);
  } catch {
    return [DEFAULT_MUSEUM];
  }
}

export function saveMuseums(museums: MuseumConfig[]): void {
  try {
    localStorage.setItem(MUSEUMS_STORAGE_KEY, JSON.stringify(museums));
  } catch (err) {
    console.error('Failed to persist museums:', err);
  }
}

export function loadActiveMuseumId(): string {
  try {
    return localStorage.getItem(ACTIVE_MUSEUM_ID_KEY) || DEFAULT_MUSEUM_ID;
  } catch {
    return DEFAULT_MUSEUM_ID;
  }
}

export function saveActiveMuseumId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_MUSEUM_ID_KEY, id || DEFAULT_MUSEUM_ID);
  } catch (err) {
    console.error('Failed to persist active museum ID:', err);
  }
}

export function createMuseumId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `museum-${crypto.randomUUID()}`;
  }
  return `museum-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function suggestCatalogPrefix(name: string): string {
  const stripped = name
    .replace(/^\s*museum\s+of\s+/i, '')
    .replace(/^\s*the\s+/i, '')
    .replace(/[^A-Za-z0-9\s]+/g, ' ')
    .trim();
  const words = stripped.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'MUS';
  if (words.length >= 2 && words.join('').length > 4) {
    const initials = words.map((w) => w[0]).join('').toUpperCase();
    if (initials.length >= 2) return initials.slice(0, 5);
  }
  return words[0].slice(0, 4).toUpperCase();
}

export function getMuseumMonogram(museum: Pick<MuseumConfig, 'id' | 'name'>): string {
  if (museum.id === DEFAULT_MUSEUM_ID) return 'M';
  const stripped = museum.name.replace(/^\s*museum\s+of\s+/i, '').trim();
  const ch = (stripped || museum.name).trim()[0];
  return ch ? ch.toUpperCase() : 'M';
}

export function loadEntries(): OstEntry[] {
  try {
    const raw = localStorage.getItem(ENTRIES_STORAGE_KEY);
    if (!raw) return SEED_ENTRIES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return SEED_ENTRIES;
    return parsed as OstEntry[];
  } catch {
    return SEED_ENTRIES;
  }
}

export function saveEntries(entries: OstEntry[]): void {
  try {
    localStorage.setItem(ENTRIES_STORAGE_KEY, JSON.stringify(entries));
  } catch (err) {
    console.error('Failed to persist OST entries:', err);
  }
}

export function loadSpotifyAuth(): SpotifyAuthConfig | null {
  try {
    const raw = localStorage.getItem(SPOTIFY_AUTH_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SpotifyAuthConfig;
  } catch {
    return null;
  }
}

export function saveSpotifyAuth(auth: SpotifyAuthConfig | null): void {
  try {
    if (!auth) {
      localStorage.removeItem(SPOTIFY_AUTH_KEY);
    } else {
      localStorage.setItem(SPOTIFY_AUTH_KEY, JSON.stringify(auth));
    }
  } catch (err) {
    console.error('Failed to persist Spotify auth:', err);
  }
}

export function loadSpotlights(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SPOTLIGHTS_MAP_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed as Record<string, string>;
      }
    }
    const legacy = localStorage.getItem(SPOTLIGHT_ID_KEY) ?? '';
    return legacy ? { [DEFAULT_MUSEUM_ID]: legacy } : {};
  } catch {
    return {};
  }
}

export function saveSpotlights(spotlights: Record<string, string>): void {
  try {
    localStorage.setItem(SPOTLIGHTS_MAP_KEY, JSON.stringify(spotlights));
    const ostSpot = spotlights[DEFAULT_MUSEUM_ID];
    if (ostSpot) {
      localStorage.setItem(SPOTLIGHT_ID_KEY, ostSpot);
    } else {
      localStorage.removeItem(SPOTLIGHT_ID_KEY);
    }
  } catch (err) {
    console.error('Failed to persist spotlight selection:', err);
  }
}

export function savePkceSession(verifier: string, state: string): void {
  sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier);
  sessionStorage.setItem(PKCE_STATE_KEY, state);
}

export function readPkceSession(): { verifier: string | null; state: string | null } {
  return {
    verifier: sessionStorage.getItem(PKCE_VERIFIER_KEY),
    state: sessionStorage.getItem(PKCE_STATE_KEY),
  };
}

export function clearPkceSession(): void {
  sessionStorage.removeItem(PKCE_VERIFIER_KEY);
  sessionStorage.removeItem(PKCE_STATE_KEY);
}

export function generateNextCatalogNumber(entries: OstEntry[], prefix = 'OST'): string {
  const safePrefix = (prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'OST').slice(0, 6);
  const maxNum = entries.reduce((max, entry) => {
    const match = entry.catalogNumber.match(/(\d+)/);
    const num = match ? parseInt(match[1], 10) : 0;
    return Math.max(max, Number.isFinite(num) ? num : 0);
  }, 0);
  return `${safePrefix}-${String(maxNum + 1).padStart(3, '0')}`;
}

export function createEntryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `ost-${crypto.randomUUID()}`;
  }
  return `ost-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function exportEntriesToJson(entries: OstEntry[], museums?: MuseumConfig[], activeMuseumId?: string): void {
  const payload: MuseumExportPayload = {
    app: 'Museum of OST',
    version: 1,
    exportedAt: new Date().toISOString(),
    museums,
    activeMuseumId,
    entries,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, `museum-archive-${formatDateStamp()}.json`);
}

function slugifyFilename(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'museum-archive'
  );
}

export function exportEntriesToCsv(entries: OstEntry[], museum?: MuseumConfig): void {
  const kind = museum?.kind ?? 'ost';
  const headers =
    kind === 'classical'
      ? [
          'Catalog #',
          'Piece / Title',
          'Major Work',
          'Era',
          'Year',
          'Composer',
          'Key Signature',
          'Moods',
          'Genres',
          'Instruments',
          'Duration (ms)',
          'Making Of Context',
          'What It Sounds Like',
          'Sheet Music URL',
          'Sheet Music Note',
          'Spotify URL',
          'Playlist Source',
        ]
      : kind === 'song'
        ? [
            'Catalog #',
            'Title',
            'Artist',
            'Album',
            'Year',
            'Moods',
            'Genres',
            'Instruments',
            'Key',
            'Duration (ms)',
            'Song Meaning',
            'Lyrics',
            'Making Of Context',
            'What It Sounds Like',
            'Sheet Music URL',
            'Sheet Music Note',
            'Spotify URL',
            'Playlist Source',
          ]
        : [
            'Catalog #',
            'Title',
            'Film / Source',
            'Year',
            'Composer',
            'Album',
            'Media Type',
            'Moods',
            'Genres',
            'Instruments',
            'Key',
            'Duration (ms)',
            'Scene Timestamp',
            'Scene Context',
            'Making Of Context',
            'What It Sounds Like',
            'Sheet Music URL',
            'Sheet Music Note',
            'Spotify URL',
            'Playlist Source',
          ];

  const escape = (val: string | number | boolean | null | undefined) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = entries.map((e) =>
    (kind === 'classical'
      ? [
          e.catalogNumber,
          e.title,
          e.majorWork ?? '',
          e.era ?? '',
          e.year ?? '',
          e.composer,
          e.keySignature,
          e.moods.join('; '),
          e.genres.join('; '),
          e.instruments.join('; '),
          e.durationMs ?? '',
          e.makingOfContext,
          e.soundDescription ?? '',
          e.sheetMusicUrl ?? '',
          e.sheetMusicNote ?? '',
          e.spotifyUrl,
          e.playlistSource,
        ]
      : kind === 'song'
        ? [
            e.catalogNumber,
            e.title,
            e.composer,
            e.album,
            e.year ?? '',
            e.moods.join('; '),
            e.genres.join('; '),
            e.instruments.join('; '),
            e.keySignature,
            e.durationMs ?? '',
            e.songMeaning ?? '',
            e.lyrics ?? '',
            e.makingOfContext,
            e.soundDescription ?? '',
            e.sheetMusicUrl ?? '',
            e.sheetMusicNote ?? '',
            e.spotifyUrl,
            e.playlistSource,
          ]
        : [
            e.catalogNumber,
            e.title,
            e.sourceTitle,
            e.year ?? '',
            e.composer,
            e.album,
            e.mediaType,
            e.moods.join('; '),
            e.genres.join('; '),
            e.instruments.join('; '),
            e.keySignature,
            e.durationMs ?? '',
            e.sceneTimestamp,
            e.sceneContext,
            e.makingOfContext,
            e.soundDescription ?? '',
            e.sheetMusicUrl ?? '',
            e.sheetMusicNote ?? '',
            e.spotifyUrl,
            e.playlistSource,
          ]
    )
      .map(escape)
      .join(','),
  );

  const csv = [headers.join(','), ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const slug = museum ? slugifyFilename(museum.name) : 'museum-of-ost';
  triggerDownload(blob, `${slug}-${formatDateStamp()}.csv`);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function formatDateStamp(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}
