import { SEED_ENTRIES } from '../data/seedData';
import type { MuseumExportPayload, OstEntry, SpotifyAuthConfig } from '../types/ost';

const ENTRIES_STORAGE_KEY = 'museum_of_ost_entries_v1';
const SPOTIFY_AUTH_KEY = 'museum_of_ost_spotify_auth_v1';
const SPOTLIGHT_ID_KEY = 'museum_of_ost_spotlight_id_v1';
const PKCE_VERIFIER_KEY = 'museum_of_ost_pkce_verifier';
const PKCE_STATE_KEY = 'museum_of_ost_pkce_state';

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

export function loadSpotlightId(): string {
  try {
    return localStorage.getItem(SPOTLIGHT_ID_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveSpotlightId(id: string): void {
  try {
    if (!id) {
      localStorage.removeItem(SPOTLIGHT_ID_KEY);
    } else {
      localStorage.setItem(SPOTLIGHT_ID_KEY, id);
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

export function generateNextCatalogNumber(entries: OstEntry[]): string {
  const maxNum = entries.reduce((max, entry) => {
    const match = entry.catalogNumber.match(/(\d+)/);
    const num = match ? parseInt(match[1], 10) : 0;
    return Math.max(max, Number.isFinite(num) ? num : 0);
  }, 0);
  return `OST-${String(maxNum + 1).padStart(3, '0')}`;
}

export function createEntryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `ost-${crypto.randomUUID()}`;
  }
  return `ost-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function exportEntriesToJson(entries: OstEntry[]): void {
  const payload: MuseumExportPayload = {
    app: 'Museum of OST',
    version: 1,
    exportedAt: new Date().toISOString(),
    entries,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, `museum-of-ost-${formatDateStamp()}.json`);
}

export function exportEntriesToCsv(entries: OstEntry[]): void {
  const headers = [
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
    [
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
      .map(escape)
      .join(','),
  );

  const csv = [headers.join(','), ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  triggerDownload(blob, `museum-of-ost-${formatDateStamp()}.csv`);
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
