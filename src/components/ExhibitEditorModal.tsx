import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Disc3,
  ExternalLink,
  Loader2,
  Music,
  Pause,
  Play,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  CLASSICAL_ERAS,
  CLASSICAL_GENRE_SUGGESTIONS,
  GENRE_SUGGESTIONS,
  INSTRUMENT_SUGGESTIONS,
  MOOD_SUGGESTIONS,
  SONG_GENRE_SUGGESTIONS,
} from '../data/seedData';
import type {
  MediaType,
  MuseumConfig,
  OstEntry,
  SpotifyAuthConfig,
  SpotifyTrackSearchResult,
} from '../types/ost';
import { useTrackAudioPreview } from '../utils/audioPreview';
import { hashToWarmHue } from '../utils/csv';
import {
  buildSpotifySearchUrl,
  extractSpotifyTrackId,
  fetchTrackOEmbed,
  formatDuration,
  getValidSpotifyToken,
  guessSourceTitleFromAlbum,
  searchSpotifyTracks,
} from '../utils/spotify';
import { createEntryId, generateNextCatalogNumber } from '../utils/storage';
import { SpotifyMiniEmbed } from './SpotifyMiniEmbed';
import { TagInput } from './TagInput';

interface ExhibitEditorModalProps {
  existingEntry: OstEntry | null;
  allEntries: OstEntry[];
  museum: MuseumConfig;
  spotifyAuth?: SpotifyAuthConfig | null;
  onUpdateSpotifyAuth?: (auth: SpotifyAuthConfig | null) => void;
  onOpenSpotifyConnect?: () => void;
  onClose: () => void;
  onSave: (entry: OstEntry, isNew: boolean) => void;
  onDelete?: (id: string) => void;
}

const MEDIA_TYPES: MediaType[] = ['Film', 'Series', 'Anime', 'Game', 'Other'];

export const ExhibitEditorModal: React.FC<ExhibitEditorModalProps> = ({
  existingEntry,
  allEntries,
  museum,
  spotifyAuth,
  onUpdateSpotifyAuth,
  onOpenSpotifyConnect,
  onClose,
  onSave,
  onDelete,
}) => {
  const isNew = !existingEntry;
  const isSong = museum.kind === 'song';
  const isClassical = museum.kind === 'classical';

  const [title, setTitle] = useState(existingEntry?.title ?? '');
  const [sourceTitle, setSourceTitle] = useState(existingEntry?.sourceTitle ?? '');
  const [year, setYear] = useState(existingEntry?.year ? String(existingEntry.year) : '');
  const [composer, setComposer] = useState(existingEntry?.composer ?? '');
  const [album, setAlbum] = useState(existingEntry?.album ?? '');
  const [mediaType, setMediaType] = useState<MediaType>(existingEntry?.mediaType ?? 'Film');
  const [keySignature, setKeySignature] = useState(existingEntry?.keySignature ?? '');
  const [durationStr, setDurationStr] = useState(() => {
    if (!existingEntry?.durationMs) return '';
    const totalSec = Math.round(existingEntry.durationMs / 1000);
    return `${Math.floor(totalSec / 60)}:${String(totalSec % 60).padStart(2, '0')}`;
  });
  const [spotifyInput, setSpotifyInput] = useState(
    existingEntry?.spotifyUrl || existingEntry?.spotifyTrackId || '',
  );
  const [artworkUrl, setArtworkUrl] = useState(existingEntry?.artworkUrl ?? '');
  const [playlistSource, setPlaylistSource] = useState(existingEntry?.playlistSource ?? '');
  const [sceneTimestamp, setSceneTimestamp] = useState(existingEntry?.sceneTimestamp ?? '');
  const [sceneContext, setSceneContext] = useState(existingEntry?.sceneContext ?? '');
  const [songMeaning, setSongMeaning] = useState(existingEntry?.songMeaning ?? '');
  const [lyrics, setLyrics] = useState(existingEntry?.lyrics ?? '');
  const [era, setEra] = useState(existingEntry?.era ?? '');
  const [majorWork, setMajorWork] = useState(existingEntry?.majorWork ?? '');
  const [makingOfContext, setMakingOfContext] = useState(existingEntry?.makingOfContext ?? '');
  const [soundDescription, setSoundDescription] = useState(existingEntry?.soundDescription ?? '');
  const [sheetMusicUrl, setSheetMusicUrl] = useState(existingEntry?.sheetMusicUrl ?? '');
  const [sheetMusicNote, setSheetMusicNote] = useState(existingEntry?.sheetMusicNote ?? '');
  const [moods, setMoods] = useState<string[]>(existingEntry?.moods ?? []);
  const [genres, setGenres] = useState<string[]>(
    existingEntry?.genres ?? (museum.defaultGenres ? [...museum.defaultGenres] : []),
  );
  const [instruments, setInstruments] = useState<string[]>(existingEntry?.instruments ?? []);

  const [fetchingOEmbed, setFetchingOEmbed] = useState(false);
  const [searchingSpotify, setSearchingSpotify] = useState(false);
  const [searchResults, setSearchResults] = useState<SpotifyTrackSearchResult[]>([]);
  const [searchError, setSearchError] = useState('');
  const audioPreview = useTrackAudioPreview(searchResults);
  const [lookupMessage, setLookupMessage] = useState('');
  const [formError, setFormError] = useState('');

  const parsedTrackId = extractSpotifyTrackId(spotifyInput);
  const isSpotifyConnected = Boolean(spotifyAuth?.accessToken);
  const lastAutoFetchedIdRef = useRef<string>(
    extractSpotifyTrackId(existingEntry?.spotifyUrl || existingEntry?.spotifyTrackId || ''),
  );
  const searchAbortRef = useRef<AbortController | null>(null);
  const skipNextSearchRef = useRef(false);

  const existingTrackIds = useMemo(
    () =>
      new Set(
        allEntries
          .filter((e) => e.id !== existingEntry?.id)
          .map((e) => e.spotifyTrackId)
          .filter(Boolean),
      ),
    [allEntries, existingEntry?.id],
  );

  const moodPool = useMemo(
    () => Array.from(new Set([...allEntries.flatMap((e) => e.moods), ...MOOD_SUGGESTIONS])),
    [allEntries],
  );
  const genrePool = useMemo(() => {
    const primary = isClassical
      ? CLASSICAL_GENRE_SUGGESTIONS
      : isSong
        ? SONG_GENRE_SUGGESTIONS
        : GENRE_SUGGESTIONS;
    return Array.from(
      new Set([
        ...allEntries.flatMap((e) => e.genres),
        ...(museum.defaultGenres ?? []),
        ...primary,
        ...GENRE_SUGGESTIONS,
        ...(isSong ? CLASSICAL_GENRE_SUGGESTIONS : SONG_GENRE_SUGGESTIONS),
      ]),
    );
  }, [allEntries, isClassical, isSong, museum.defaultGenres]);
  const instrumentPool = useMemo(
    () =>
      Array.from(
        new Set([...allEntries.flatMap((e) => e.instruments), ...INSTRUMENT_SUGGESTIONS]),
      ),
    [allEntries],
  );

  const handleFetchSpotifyMeta = async (trackIdOverride?: string, forceOverwrite = false) => {
    const targetId = trackIdOverride ?? parsedTrackId;
    setLookupMessage('');
    setSearchError('');
    if (!targetId) {
      setLookupMessage('Paste a valid Spotify track URL or 22-character track ID first.');
      return;
    }
    setFetchingOEmbed(true);
    try {
      const data = await fetchTrackOEmbed(targetId);
      if (!data) {
        setLookupMessage('Could not retrieve details from Spotify for this track.');
        return;
      }
      if (forceOverwrite || !title.trim()) setTitle(data.title);
      if ((forceOverwrite || !artworkUrl.trim()) && data.thumbnailUrl) {
        setArtworkUrl(data.thumbnailUrl);
      }
      if ((forceOverwrite || !composer.trim()) && data.authorName) {
        setComposer(data.authorName);
      }
      lastAutoFetchedIdRef.current = targetId;
      setLookupMessage(`Pulled metadata for "${data.title}" from Spotify.`);
    } catch {
      setLookupMessage('Spotify lookup failed (network or CORS blocked). Track ID is still saved.');
    } finally {
      setFetchingOEmbed(false);
    }
  };

  const runSpotifySearch = async (rawQuery?: string) => {
    const q = (rawQuery ?? spotifyInput).trim();
    if (!q || extractSpotifyTrackId(q)) {
      setSearchResults([]);
      return;
    }
    if (!isSpotifyConnected) return;

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setSearchingSpotify(true);
    setSearchError('');
    audioPreview.stop();
    try {
      const token = await getValidSpotifyToken(spotifyAuth, onUpdateSpotifyAuth);
      const results = await searchSpotifyTracks(token, q, {
        limit: 8,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setSearchResults(results);
        if (results.length === 0) {
          setSearchError(`No Spotify tracks found for "${q}".`);
        }
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      setSearchResults([]);
      setSearchError(err instanceof Error ? err.message : 'Spotify search failed.');
    } finally {
      if (!controller.signal.aborted) {
        setSearchingSpotify(false);
      }
    }
  };

  // Auto-fetch oEmbed when a new Spotify track link/URI/ID is pasted
  useEffect(() => {
    if (!parsedTrackId) return;
    setSearchResults([]);
    setSearchError('');
    if (lastAutoFetchedIdRef.current === parsedTrackId) return;
    lastAutoFetchedIdRef.current = parsedTrackId;
    void handleFetchSpotifyMeta(parsedTrackId, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsedTrackId]);

  // Debounced live Spotify search when connected and typing a non-URL query
  useEffect(() => {
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }
    const q = spotifyInput.trim();
    if (!isSpotifyConnected || !q || q.length < 2 || parsedTrackId) {
      if (!q || parsedTrackId) {
        searchAbortRef.current?.abort();
        setSearchResults([]);
        setSearchError('');
        setSearchingSpotify(false);
      }
      return;
    }

    const timer = window.setTimeout(() => {
      void runSpotifySearch(q);
    }, 320);

    return () => {
      window.clearTimeout(timer);
      searchAbortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotifyInput, isSpotifyConnected, parsedTrackId]);

  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
    };
  }, []);

  const handleSelectSearchResult = (track: SpotifyTrackSearchResult) => {
    skipNextSearchRef.current = true;
    lastAutoFetchedIdRef.current = track.id;
    setSpotifyInput(track.spotifyUrl);
    setTitle(track.title);
    setComposer(track.composer);
    if (!isClassical) {
      setAlbum(track.album);
    }
    if (!isSong && !isClassical && (!sourceTitle.trim() || isNew)) {
      setSourceTitle(guessSourceTitleFromAlbum(track.album));
    }
    if (track.year) {
      setYear(String(track.year));
    }
    if (track.durationMs) {
      const totalSec = Math.round(track.durationMs / 1000);
      setDurationStr(`${Math.floor(totalSec / 60)}:${String(totalSec % 60).padStart(2, '0')}`);
    }
    if (track.artworkUrl) {
      setArtworkUrl(track.artworkUrl);
    }
    audioPreview.stop();
    setSearchResults([]);
    setSearchError('');
    setLookupMessage(
      `Filled "${track.title}"${track.composer ? ` by ${track.composer}` : ''} from Spotify.`,
    );
  };

  const externalSpotifySearchUrl = useMemo(() => {
    const trimmed = spotifyInput.trim();
    if (trimmed && !parsedTrackId) {
      return buildSpotifySearchUrl(trimmed, '');
    }
    return buildSpotifySearchUrl(title.trim(), composer.trim());
  }, [spotifyInput, parsedTrackId, title, composer]);

  const parseDurationMs = (raw: string): number | null => {
    const clean = raw.trim();
    if (!clean) return null;
    if (clean.includes(':')) {
      const [m, s] = clean.split(':').map((n) => parseInt(n, 10));
      if (Number.isFinite(m) && Number.isFinite(s)) {
        return (m * 60 + s) * 1000;
      }
    }
    const sec = parseInt(clean, 10);
    return Number.isFinite(sec) && sec > 0 ? sec * 1000 : null;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Please enter a track title.');
      return;
    }
    setFormError('');

    const now = new Date().toISOString();
    const parsedYear = year.trim() ? parseInt(year.trim(), 10) : null;

    const entry: OstEntry = {
      id: existingEntry?.id ?? createEntryId(),
      museumId: existingEntry?.museumId ?? museum.id,
      catalogNumber:
        existingEntry?.catalogNumber ??
        generateNextCatalogNumber(allEntries, museum.catalogPrefix),
      title: title.trim(),
      sourceTitle: isClassical
        ? majorWork.trim() || album.trim()
        : isSong
          ? sourceTitle.trim() || album.trim()
          : sourceTitle.trim(),
      year: parsedYear && Number.isFinite(parsedYear) ? parsedYear : null,
      composer: composer.trim(),
      album: album.trim(),
      durationMs: parseDurationMs(durationStr),
      artworkUrl: artworkUrl.trim(),
      accentHue: existingEntry?.accentHue ?? hashToWarmHue(`${title}-${composer}`),
      spotifyTrackId: parsedTrackId,
      spotifyUrl: parsedTrackId
        ? `https://open.spotify.com/track/${parsedTrackId}`
        : spotifyInput.trim(),
      sceneContext: sceneContext.trim(),
      sceneTimestamp: sceneTimestamp.trim(),
      songMeaning: songMeaning.trim(),
      lyrics: lyrics.trim(),
      era: era.trim(),
      majorWork: majorWork.trim(),
      makingOfContext: makingOfContext.trim(),
      soundDescription: soundDescription.trim(),
      sheetMusicUrl: sheetMusicUrl.trim(),
      sheetMusicNote: sheetMusicNote.trim(),
      moods,
      genres,
      instruments,
      keySignature: keySignature.trim(),
      mediaType: isSong || isClassical ? existingEntry?.mediaType ?? 'Other' : mediaType,
      playlistSource: playlistSource.trim(),
      createdAt: existingEntry?.createdAt ?? now,
      updatedAt: now,
    };

    onSave(entry, isNew);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <form
        className="modal-surface"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              {isNew
                ? isClassical
                  ? 'Add Classical Work'
                  : isSong
                    ? 'Add New Song'
                    : 'Add New Track'
                : `Edit ${existingEntry.catalogNumber}`}
            </h2>
            <div className="modal-subtitle">
              {isNew ? `Add to ${museum.name}` : existingEntry.title}
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="form-grid">
            {/* Spotify Search & Link Auto-fill */}
            <div className="form-field full">
              <label className="form-label" htmlFor="ost-spotify-link">
                <span>
                  {isSpotifyConnected
                    ? 'Search Spotify or Paste Track Link'
                    : 'Spotify Track Link or Search'}
                </span>
                <span style={{ color: 'var(--muted)', fontSize: '0.64rem' }}>
                  {parsedTrackId
                    ? `Detected ID: ${parsedTrackId}`
                    : isSpotifyConnected
                      ? 'Live Spotify search active'
                      : 'Auto-fills on paste'}
                </span>
              </label>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <div className="spotify-input-wrap" style={{ flex: '1 1 280px' }}>
                  {isSpotifyConnected && !parsedTrackId ? (
                    <Search size={14} className="spotify-input-icon" />
                  ) : (
                    <Disc3 size={14} className="spotify-input-icon spotify" />
                  )}
                  <input
                    id="ost-spotify-link"
                    className="form-input spotify-search-input"
                    placeholder={
                      isSpotifyConnected
                        ? 'Search a song, artist, or film — or paste a Spotify link...'
                        : 'Paste a Spotify track link, or type a song name to search...'
                    }
                    value={spotifyInput}
                    onChange={(e) => setSpotifyInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !parsedTrackId) {
                        e.preventDefault();
                        if (isSpotifyConnected) {
                          void runSpotifySearch();
                        } else if (spotifyInput.trim()) {
                          window.open(externalSpotifySearchUrl, '_blank', 'noopener,noreferrer');
                        }
                      }
                    }}
                  />
                  {spotifyInput && (
                    <button
                      type="button"
                      className="search-clear"
                      aria-label="Clear Spotify field"
                      onClick={() => {
                        setSpotifyInput('');
                        audioPreview.stop();
                        setSearchResults([]);
                        setSearchError('');
                        setLookupMessage('');
                        lastAutoFetchedIdRef.current = '';
                      }}
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                {parsedTrackId ? (
                  <button
                    type="button"
                    className="btn btn-spotify btn-sm"
                    onClick={() => void handleFetchSpotifyMeta(parsedTrackId, false)}
                    disabled={fetchingOEmbed}
                  >
                    {fetchingOEmbed ? (
                      <Loader2 size={13} className="spin" />
                    ) : (
                      <RefreshCw size={13} />
                    )}
                    Fetch Metadata
                  </button>
                ) : isSpotifyConnected ? (
                  <button
                    type="button"
                    className="btn btn-spotify btn-sm"
                    onClick={() => void runSpotifySearch()}
                    disabled={searchingSpotify || !spotifyInput.trim()}
                  >
                    {searchingSpotify ? (
                      <Loader2 size={13} className="spin" />
                    ) : (
                      <Search size={13} />
                    )}
                    Search
                  </button>
                ) : (
                  <a
                    href={externalSpotifySearchUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-spotify btn-sm"
                    style={{ textDecoration: 'none' }}
                  >
                    <ExternalLink size={13} />
                    Search on Spotify
                  </a>
                )}
              </div>

              {!isSpotifyConnected && !parsedTrackId && (
                <div className="spotify-connect-hint">
                  <span>
                    Paste a copied Spotify track link above to auto-fill title, artist, and cover art
                    instantly.
                  </span>
                  {onOpenSpotifyConnect && (
                    <button
                      type="button"
                      className="spotify-inline-link"
                      onClick={onOpenSpotifyConnect}
                    >
                      Connect Spotify for in-app search
                    </button>
                  )}
                </div>
              )}

              {searchingSpotify && (
                <div className="spotify-search-status">
                  <Loader2 size={13} className="spin" /> Searching Spotify...
                </div>
              )}

              {searchError && !searchingSpotify && (
                <span className="form-hint" style={{ color: '#f3a197' }}>
                  {searchError}
                </span>
              )}

              {searchResults.length > 0 && (
                <div className="spotify-search-results" role="list" aria-label="Spotify search results">
                  {searchResults.map((track) => {
                    const alreadyInMuseum = existingTrackIds.has(track.id);
                    const isPlaying = audioPreview.playingTrackId === track.id;
                    const isLoadingPreview = audioPreview.loadingTrackId === track.id;
                    const isFallbackEmbed = audioPreview.fallbackEmbedId === track.id;
                    const isActive = isPlaying || isLoadingPreview || isFallbackEmbed;
                    return (
                      <div
                        key={track.id}
                        role="listitem"
                        className={`spotify-result-item ${isActive ? 'previewing' : ''}`}
                      >
                        <div
                          className={`spotify-result-row static ${alreadyInMuseum ? 'duplicate' : ''}`}
                        >
                          <button
                            type="button"
                            className={`spotify-result-thumb spotify-thumb-btn ${isActive ? 'active' : ''}`}
                            onClick={() => void audioPreview.toggleTrack(track)}
                            title={
                              isPlaying
                                ? `Pause "${track.title}"`
                                : isLoadingPreview
                                  ? `Loading preview of "${track.title}"...`
                                  : `Click cover to preview "${track.title}"`
                            }
                            aria-label={
                              isPlaying
                                ? `Pause ${track.title}`
                                : `Play preview of ${track.title}`
                            }
                          >
                            {track.artworkUrl ? (
                              <img src={track.artworkUrl} alt="" />
                            ) : (
                              <Music size={16} />
                            )}
                            <span
                              className={`spotify-thumb-overlay ${isActive ? 'visible' : ''}`}
                              aria-hidden="true"
                            >
                              {isLoadingPreview ? (
                                <Loader2 size={15} className="spin" />
                              ) : isPlaying ? (
                                <Pause size={15} fill="currentColor" />
                              ) : isFallbackEmbed ? (
                                <X size={15} />
                              ) : (
                                <Play size={15} fill="currentColor" />
                              )}
                            </span>
                          </button>
                          <div
                            className="spotify-result-meta clickable"
                            onClick={() => handleSelectSearchResult(track)}
                            title={`Use "${track.title}"`}
                          >
                            <div className="spotify-result-title">
                              <span>{track.title}</span>
                              {alreadyInMuseum && (
                                <span className="spotify-dup-pill">IN MUSEUM</span>
                              )}
                            </div>
                            <div className="spotify-result-sub">
                              {track.composer || 'Unknown artist'}
                              {track.album ? ` · ${track.album}` : ''}
                              {track.year ? ` (${track.year})` : ''}
                            </div>
                          </div>
                          <div className="spotify-result-right">
                            <span className="spotify-result-dur">
                              {formatDuration(track.durationMs)}
                            </span>
                            <button
                              type="button"
                              className="btn btn-spotify btn-sm"
                              onClick={() => handleSelectSearchResult(track)}
                            >
                              Use
                            </button>
                          </div>
                        </div>
                        {isPlaying && (
                          <div className="spotify-preview-progress" aria-hidden="true">
                            <div
                              className="spotify-preview-progress-bar"
                              style={{ width: `${Math.max(2, audioPreview.progress * 100)}%` }}
                            />
                          </div>
                        )}
                        {isFallbackEmbed && (
                          <div className="spotify-result-player">
                            <div className="spotify-no-preview-hint">
                              Direct audio preview unavailable — use the Spotify player below:
                            </div>
                            <SpotifyMiniEmbed
                              trackId={track.id}
                              title={`Preview ${track.title}`}
                              autoPlay
                              height={80}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {lookupMessage && <span className="form-hint">{lookupMessage}</span>}
              {parsedTrackId && (
                <div style={{ marginTop: '0.5rem' }}>
                  <SpotifyMiniEmbed
                    trackId={parsedTrackId}
                    title="Spotify preview"
                    height={80}
                  />
                </div>
              )}
            </div>

            <div className="form-section-title">
              {isClassical ? 'Work & Composer' : isSong ? 'Track & Album' : 'Track & Film'}
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="ost-title">
                {isClassical ? 'Piece / Movement Title *' : 'Track Title *'}
              </label>
              <input
                id="ost-title"
                className="form-input"
                required
                placeholder={
                  isClassical
                    ? 'e.g. Nocturne in E-flat major, Op. 9 No. 2'
                    : isSong
                      ? 'e.g. Weird Fishes / Arpeggi'
                      : 'e.g. Time'
                }
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            {isClassical && (
              <div className="form-field">
                <label className="form-label" htmlFor="ost-major-work">
                  <span>Major Work</span>
                  <span style={{ color: 'var(--muted)', fontSize: '0.64rem' }}>Optional</span>
                </label>
                <input
                  id="ost-major-work"
                  className="form-input"
                  placeholder="e.g. Symphony No. 9, Op. 125 or The Four Seasons"
                  value={majorWork}
                  onChange={(e) => setMajorWork(e.target.value)}
                />
              </div>
            )}

            {!isSong && !isClassical && (
              <div className="form-field">
                <label className="form-label" htmlFor="ost-source">
                  Movie / Series / Game
                </label>
                <input
                  id="ost-source"
                  className="form-input"
                  placeholder="e.g. Inception"
                  value={sourceTitle}
                  onChange={(e) => setSourceTitle(e.target.value)}
                />
              </div>
            )}

            <div className="form-field">
              <label className="form-label" htmlFor="ost-composer">
                {isSong ? 'Artist(s)' : 'Composer(s)'}
              </label>
              <input
                id="ost-composer"
                className="form-input"
                placeholder={
                  isClassical
                    ? 'e.g. Frédéric Chopin'
                    : isSong
                      ? 'e.g. Radiohead'
                      : 'e.g. Hans Zimmer'
                }
                value={composer}
                onChange={(e) => setComposer(e.target.value)}
              />
            </div>

            {isClassical ? (
              <div className="form-field">
                <label className="form-label" htmlFor="ost-era">
                  Era of Classical Music
                </label>
                <select
                  id="ost-era"
                  className="form-select"
                  value={era}
                  onChange={(e) => setEra(e.target.value)}
                >
                  <option value="">Select era...</option>
                  {CLASSICAL_ERAS.map((eName) => (
                    <option key={eName} value={eName}>
                      {eName}
                    </option>
                  ))}
                  {era && !(CLASSICAL_ERAS as readonly string[]).includes(era) && (
                    <option value={era}>{era}</option>
                  )}
                </select>
              </div>
            ) : (
              <div className="form-field">
                <label className="form-label" htmlFor="ost-album">
                  {isSong ? 'Album / EP / Single' : 'Soundtrack Album'}
                </label>
                <input
                  id="ost-album"
                  className="form-input"
                  placeholder={
                    isSong
                      ? 'e.g. In Rainbows'
                      : 'e.g. Inception (Original Motion Picture Soundtrack)'
                  }
                  value={album}
                  onChange={(e) => setAlbum(e.target.value)}
                />
              </div>
            )}

            <div className="form-field">
              <label className="form-label" htmlFor="ost-year">
                {isClassical ? 'Year Composed' : 'Release Year'}
              </label>
              <input
                id="ost-year"
                type="number"
                className="form-input"
                placeholder={isClassical ? '1831' : isSong ? '2007' : '2010'}
                min={isClassical ? '500' : '1900'}
                max="2100"
                value={year}
                onChange={(e) => setYear(e.target.value)}
              />
            </div>

            {!isSong && !isClassical && (
              <div className="form-field">
                <label className="form-label" htmlFor="ost-media">
                  Media Type
                </label>
                <select
                  id="ost-media"
                  className="form-select"
                  value={mediaType}
                  onChange={(e) => setMediaType(e.target.value as MediaType)}
                >
                  {MEDIA_TYPES.map((mt) => (
                    <option key={mt} value={mt}>
                      {mt}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="form-field">
              <label className="form-label" htmlFor="ost-duration">
                Duration (mm:ss)
              </label>
              <input
                id="ost-duration"
                className="form-input"
                placeholder="4:35"
                value={durationStr}
                onChange={(e) => setDurationStr(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="ost-key">
                Key Signature
              </label>
              <input
                id="ost-key"
                className="form-input"
                placeholder="e.g. A minor"
                value={keySignature}
                onChange={(e) => setKeySignature(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="ost-artwork">
                {isSong ? 'Album Art / Photo URL' : 'Cover Art / Film Still URL'}
              </label>
              <input
                id="ost-artwork"
                className="form-input"
                placeholder="https://..."
                value={artworkUrl}
                onChange={(e) => setArtworkUrl(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="ost-playlist">
                Playlist Source
              </label>
              <input
                id="ost-playlist"
                className="form-input"
                placeholder={isSong ? 'e.g. Late Night Favorites' : 'e.g. Late Night Film Scores'}
                value={playlistSource}
                onChange={(e) => setPlaylistSource(e.target.value)}
              />
            </div>

            <div className="form-section-title">
              {isClassical
                ? 'Notes & History'
                : isSong
                  ? 'Meaning, Lyrics & Notes'
                  : 'Context & Notes'}
            </div>

            {isSong ? (
              <>
                <div className="form-field full">
                  <label className="form-label" htmlFor="ost-meaning">
                    Meaning of the Song
                  </label>
                  <textarea
                    id="ost-meaning"
                    className="form-textarea"
                    placeholder="What is the song about? Themes, story, or personal meaning."
                    value={songMeaning}
                    onChange={(e) => setSongMeaning(e.target.value)}
                  />
                </div>

                <div className="form-field full">
                  <label className="form-label" htmlFor="ost-lyrics">
                    Lyrics (optional)
                  </label>
                  <textarea
                    id="ost-lyrics"
                    className="form-textarea lyrics-textarea"
                    placeholder="Paste full lyrics or favorite verses..."
                    value={lyrics}
                    onChange={(e) => setLyrics(e.target.value)}
                  />
                </div>
              </>
            ) : !isClassical ? (
              <>
                <div className="form-field">
                  <label className="form-label" htmlFor="ost-timestamp">
                    Scene Timestamp / Act
                  </label>
                  <input
                    id="ost-timestamp"
                    className="form-input"
                    placeholder="e.g. 02:21:00 or Final Act"
                    value={sceneTimestamp}
                    onChange={(e) => setSceneTimestamp(e.target.value)}
                  />
                </div>

                <div className="form-field full">
                  <label className="form-label" htmlFor="ost-scene">
                    Scene Context
                  </label>
                  <textarea
                    id="ost-scene"
                    className="form-textarea"
                    placeholder="What happens in the scene when this track plays?"
                    value={sceneContext}
                    onChange={(e) => setSceneContext(e.target.value)}
                  />
                </div>
              </>
            ) : null}

            <div className="form-field full">
              <label className="form-label" htmlFor="ost-making">
                How It Was Made
              </label>
              <textarea
                id="ost-making"
                className="form-textarea"
                placeholder="Recording notes, instrumentation choices, or production background."
                value={makingOfContext}
                onChange={(e) => setMakingOfContext(e.target.value)}
              />
            </div>

            <div className="form-field full">
              <label className="form-label" htmlFor="ost-sound">
                What It Sounds Like
              </label>
              <textarea
                id="ost-sound"
                className="form-textarea"
                placeholder="Tempo, dynamics, lead instruments, or how the track builds."
                value={soundDescription}
                onChange={(e) => setSoundDescription(e.target.value)}
              />
            </div>

            <div className="form-section-title">Sheet Music (Optional)</div>

            <div className="form-field">
              <label className="form-label" htmlFor="ost-sheet-url">
                Sheet Music URL
              </label>
              <input
                id="ost-sheet-url"
                type="url"
                className="form-input"
                placeholder="https://musescore.com/... or PDF / image link"
                value={sheetMusicUrl}
                onChange={(e) => setSheetMusicUrl(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="ost-sheet-note">
                Arrangement Note
              </label>
              <input
                id="ost-sheet-note"
                className="form-input"
                placeholder="e.g. Solo piano, full score, cello & piano"
                value={sheetMusicNote}
                onChange={(e) => setSheetMusicNote(e.target.value)}
              />
            </div>

            <div className="form-section-title">Tags</div>

            <div className="form-field full">
              <label className="form-label">Moods</label>
              <TagInput
                values={moods}
                onChange={setMoods}
                suggestions={moodPool}
                placeholder="Type a mood and press Enter (e.g. Melancholic, Triumphant)"
                variant="mood"
              />
            </div>

            <div className="form-field full">
              <label className="form-label">Genres</label>
              <TagInput
                values={genres}
                onChange={setGenres}
                suggestions={genrePool}
                placeholder="Type a genre and press Enter (e.g. Orchestral, Minimalist)"
                variant="genre"
              />
            </div>

            <div className="form-field full">
              <label className="form-label">Instruments</label>
              <TagInput
                values={instruments}
                onChange={setInstruments}
                suggestions={instrumentPool}
                placeholder="Type an instrument and press Enter (e.g. Pipe Organ, Cello)"
                variant="instrument"
              />
            </div>
          </div>

          {formError && <div className="alert alert-error">{formError}</div>}
        </div>

        <div className="modal-footer">
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            {!isNew && onDelete && existingEntry && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => {
                  onDelete(existingEntry.id);
                  onClose();
                }}
              >
                <Trash2 size={13} /> Remove from Museum
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
          </div>
          <button type="submit" className="btn btn-primary">
            {isNew ? 'Add to Museum' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
};
