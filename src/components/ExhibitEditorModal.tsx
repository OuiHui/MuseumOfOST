import React, { useMemo, useState } from 'react';
import { Loader2, Sparkles, Trash2, X } from 'lucide-react';
import {
  GENRE_SUGGESTIONS,
  INSTRUMENT_SUGGESTIONS,
  MOOD_SUGGESTIONS,
} from '../data/seedData';
import type { MediaType, OstEntry } from '../types/ost';
import { hashToWarmHue } from '../utils/csv';
import {
  buildSpotifyEmbedUrl,
  extractSpotifyTrackId,
  fetchTrackOEmbed,
} from '../utils/spotify';
import { createEntryId, generateNextCatalogNumber } from '../utils/storage';
import { TagInput } from './TagInput';

interface ExhibitEditorModalProps {
  existingEntry: OstEntry | null;
  allEntries: OstEntry[];
  onClose: () => void;
  onSave: (entry: OstEntry, isNew: boolean) => void;
  onDelete?: (id: string) => void;
}

const MEDIA_TYPES: MediaType[] = ['Film', 'Series', 'Anime', 'Game', 'Other'];

export const ExhibitEditorModal: React.FC<ExhibitEditorModalProps> = ({
  existingEntry,
  allEntries,
  onClose,
  onSave,
  onDelete,
}) => {
  const isNew = !existingEntry;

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
  const [makingOfContext, setMakingOfContext] = useState(existingEntry?.makingOfContext ?? '');
  const [moods, setMoods] = useState<string[]>(existingEntry?.moods ?? []);
  const [genres, setGenres] = useState<string[]>(existingEntry?.genres ?? []);
  const [instruments, setInstruments] = useState<string[]>(existingEntry?.instruments ?? []);
  const [favorite, setFavorite] = useState(existingEntry?.favorite ?? false);

  const [fetchingOEmbed, setFetchingOEmbed] = useState(false);
  const [lookupMessage, setLookupMessage] = useState('');
  const [formError, setFormError] = useState('');

  const parsedTrackId = extractSpotifyTrackId(spotifyInput);

  const moodPool = useMemo(
    () => Array.from(new Set([...allEntries.flatMap((e) => e.moods), ...MOOD_SUGGESTIONS])),
    [allEntries],
  );
  const genrePool = useMemo(
    () => Array.from(new Set([...allEntries.flatMap((e) => e.genres), ...GENRE_SUGGESTIONS])),
    [allEntries],
  );
  const instrumentPool = useMemo(
    () =>
      Array.from(
        new Set([...allEntries.flatMap((e) => e.instruments), ...INSTRUMENT_SUGGESTIONS]),
      ),
    [allEntries],
  );

  const handleFetchSpotifyMeta = async () => {
    setLookupMessage('');
    if (!parsedTrackId) {
      setLookupMessage('Paste a valid Spotify track URL or 22-character track ID first.');
      return;
    }
    setFetchingOEmbed(true);
    try {
      const data = await fetchTrackOEmbed(parsedTrackId);
      if (!data) {
        setLookupMessage('Could not retrieve details from Spotify for this track.');
        return;
      }
      if (!title.trim()) setTitle(data.title);
      if (!artworkUrl.trim() && data.thumbnailUrl) setArtworkUrl(data.thumbnailUrl);
      if (!composer.trim() && data.authorName) setComposer(data.authorName);
      setLookupMessage(`Pulled metadata for "${data.title}" from Spotify.`);
    } catch {
      setLookupMessage('Spotify lookup failed (network or CORS blocked). Track ID is still saved!');
    } finally {
      setFetchingOEmbed(false);
    }
  };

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
      catalogNumber: existingEntry?.catalogNumber ?? generateNextCatalogNumber(allEntries),
      title: title.trim(),
      sourceTitle: sourceTitle.trim(),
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
      makingOfContext: makingOfContext.trim(),
      moods,
      genres,
      instruments,
      keySignature: keySignature.trim(),
      mediaType,
      favorite,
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
            <h2 className="modal-title">{isNew ? 'Add New Exhibit' : `Edit ${existingEntry.catalogNumber}`}</h2>
            <div className="modal-subtitle">
              {isNew ? 'Curate an original soundtrack into the archive' : existingEntry.title}
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="form-grid">
            {/* Spotify Link Auto-fill */}
            <div className="form-field full">
              <label className="form-label" htmlFor="ost-spotify-link">
                <span>Spotify Track Link or URI</span>
                <span style={{ color: 'var(--muted)', fontSize: '0.64rem' }}>
                  {parsedTrackId ? `Detected ID: ${parsedTrackId}` : 'Optional'}
                </span>
              </label>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <input
                  id="ost-spotify-link"
                  className="form-input"
                  style={{ flex: '1 1 280px' }}
                  placeholder="https://open.spotify.com/track/..."
                  value={spotifyInput}
                  onChange={(e) => setSpotifyInput(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-spotify btn-sm"
                  onClick={handleFetchSpotifyMeta}
                  disabled={!parsedTrackId || fetchingOEmbed}
                >
                  {fetchingOEmbed ? (
                    <Loader2 size={13} className="spin" />
                  ) : (
                    <Sparkles size={13} />
                  )}
                  Fetch Metadata
                </button>
              </div>
              {lookupMessage && <span className="form-hint">{lookupMessage}</span>}
              {parsedTrackId && (
                <div style={{ marginTop: '0.5rem' }}>
                  <iframe
                    title="Spotify preview"
                    src={buildSpotifyEmbedUrl(parsedTrackId)}
                    width="100%"
                    height="80"
                    frameBorder="0"
                    allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                    loading="lazy"
                    style={{ borderRadius: 10, display: 'block', background: '#121212' }}
                  />
                </div>
              )}
            </div>

            <div className="form-section-title">Piece &amp; Motion Picture</div>

            <div className="form-field">
              <label className="form-label" htmlFor="ost-title">
                Track Title *
              </label>
              <input
                id="ost-title"
                className="form-input"
                required
                placeholder="e.g. Time"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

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

            <div className="form-field">
              <label className="form-label" htmlFor="ost-composer">
                Composer(s)
              </label>
              <input
                id="ost-composer"
                className="form-input"
                placeholder="e.g. Hans Zimmer"
                value={composer}
                onChange={(e) => setComposer(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="ost-album">
                Soundtrack Album
              </label>
              <input
                id="ost-album"
                className="form-input"
                placeholder="e.g. Inception (Original Motion Picture Soundtrack)"
                value={album}
                onChange={(e) => setAlbum(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="ost-year">
                Release Year
              </label>
              <input
                id="ost-year"
                type="number"
                className="form-input"
                placeholder="2010"
                min="1900"
                max="2100"
                value={year}
                onChange={(e) => setYear(e.target.value)}
              />
            </div>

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
                Cover Art / Film Still URL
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
                placeholder="e.g. Late Night Film Scores"
                value={playlistSource}
                onChange={(e) => setPlaylistSource(e.target.value)}
              />
            </div>

            <div className="form-field full">
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  cursor: 'pointer',
                  fontSize: '0.84rem',
                  color: 'var(--ivory)',
                  marginTop: '0.35rem',
                }}
              >
                <input
                  type="checkbox"
                  checked={favorite}
                  onChange={(e) => setFavorite(e.target.checked)}
                  style={{ accentColor: 'var(--gold)' }}
                />
                Feature in Favorites
              </label>
            </div>

            <div className="form-section-title">Curatorial Context</div>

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
                In the Frame — Scene Context
              </label>
              <textarea
                id="ost-scene"
                className="form-textarea"
                placeholder="What happens in the movie when this music plays? Why does the pairing hit so hard?"
                value={sceneContext}
                onChange={(e) => setSceneContext(e.target.value)}
              />
            </div>

            <div className="form-field full">
              <label className="form-label" htmlFor="ost-making">
                Behind the Score — How It Was Made
              </label>
              <textarea
                id="ost-making"
                className="form-textarea"
                placeholder="Composer notes, recording venue, unusual instruments, leitmotif origins, or stories from production…"
                value={makingOfContext}
                onChange={(e) => setMakingOfContext(e.target.value)}
              />
            </div>

            <div className="form-section-title">Sonic Palette</div>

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
              <label className="form-label">Genres / Style</label>
              <TagInput
                values={genres}
                onChange={setGenres}
                suggestions={genrePool}
                placeholder="Type a genre and press Enter (e.g. Orchestral, Minimalist)"
                variant="genre"
              />
            </div>

            <div className="form-field full">
              <label className="form-label">Instrumentals</label>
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
