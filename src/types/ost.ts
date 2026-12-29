export type MediaType = 'Film' | 'Series' | 'Anime' | 'Game' | 'Other';

export interface OstEntry {
  id: string;
  catalogNumber: string;
  title: string;
  sourceTitle: string;
  year: number | null;
  composer: string;
  album: string;
  durationMs: number | null;
  artworkUrl: string;
  /** Subtle warm cinema-palette gradient fallback when no cover art URL is set */
  accentHue: number;
  spotifyTrackId: string;
  spotifyUrl: string;
  sceneContext: string;
  sceneTimestamp: string;
  makingOfContext: string;
  soundDescription: string;
  sheetMusicUrl?: string;
  sheetMusicNote?: string;
  moods: string[];
  genres: string[];
  instruments: string[];
  keySignature: string;
  mediaType: MediaType;
  playlistSource: string;
  createdAt: string;
  updatedAt: string;
}

export type SortField =
  | 'createdAt'
  | 'title'
  | 'sourceTitle'
  | 'composer'
  | 'year'
  | 'durationMs'
  | 'catalogNumber'
  | 'completeness';

export type SortDirection = 'asc' | 'desc';

export type ActiveTab = 'exhibition' | 'composers' | 'unannotated';
export type ViewMode = 'gallery' | 'index';

export interface FilterState {
  search: string;
  moods: string[];
  genres: string[];
  instruments: string[];
  composer: string;
  mediaType: MediaType | '';
  needsContextOnly: boolean;
  sortBy: SortField;
  sortDir: SortDirection;
}

export interface SpotifyAuthConfig {
  clientId: string;
  accessToken: string;
  expiresAt: number;
  refreshToken?: string;
  userDisplayName?: string;
  userImage?: string;
}

export interface SpotifyPlaylistSummary {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  ownerName: string;
  totalTracks: number;
}

export interface ImportedTrackDraft {
  tempId: string;
  title: string;
  composer: string;
  album: string;
  sourceTitle: string;
  year: number | null;
  durationMs: number | null;
  artworkUrl: string;
  spotifyTrackId: string;
  spotifyUrl: string;
  playlistSource: string;
  isDuplicate: boolean;
  selected: boolean;
}

export interface MuseumExportPayload {
  app: 'Museum of OST';
  version: 1;
  exportedAt: string;
  entries: OstEntry[];
}
