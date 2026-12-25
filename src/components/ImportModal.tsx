import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Disc3,
  FileJson,
  FileSpreadsheet,
  Link2,
  Loader2,
  LogOut,
  Music,
  Upload,
  X,
} from 'lucide-react';
import {
  GENRE_SUGGESTIONS,
  INSTRUMENT_SUGGESTIONS,
  MOOD_SUGGESTIONS,
} from '../data/seedData';
import type {
  ImportedTrackDraft,
  MediaType,
  OstEntry,
  SpotifyAuthConfig,
  SpotifyPlaylistSummary,
} from '../types/ost';
import { draftsToEntries, parseSpotifyCsvToDrafts } from '../utils/csv';
import {
  beginSpotifyPkceLogin,
  extractSpotifyTrackId,
  fetchPlaylistTracks,
  fetchTrackOEmbed,
  fetchUserPlaylists,
  formatDuration,
  getRedirectUri,
  refreshSpotifyToken,
} from '../utils/spotify';
import { TagInput } from './TagInput';

interface ImportModalProps {
  existingEntries: OstEntry[];
  spotifyAuth: SpotifyAuthConfig | null;
  onUpdateSpotifyAuth: (auth: SpotifyAuthConfig | null) => void;
  onImportEntries: (entries: OstEntry[], sourceLabel: string) => void;
  onReplaceAllEntries: (entries: OstEntry[]) => void;
  onClose: () => void;
}

type ImportTab = 'spotify-api' | 'links' | 'csv-json';

export const ImportModal: React.FC<ImportModalProps> = ({
  existingEntries,
  spotifyAuth,
  onUpdateSpotifyAuth,
  onImportEntries,
  onReplaceAllEntries,
  onClose,
}) => {
  const [tab, setTab] = useState<ImportTab>('spotify-api');
  const [clientId, setClientId] = useState(spotifyAuth?.clientId ?? '');
  const [playlistUrl, setPlaylistUrl] = useState('');
  const [playlists, setPlaylists] = useState<SpotifyPlaylistSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [copiedUri, setCopiedUri] = useState(false);

  const [linksText, setLinksText] = useState('');
  const [linksPlaylistLabel, setLinksPlaylistLabel] = useState('Spotify Link Import');

  const [csvText, setCsvText] = useState('');
  const [csvPlaylistLabel, setCsvPlaylistLabel] = useState('Exportify CSV Import');
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [drafts, setDrafts] = useState<ImportedTrackDraft[]>([]);
  const [activePlaylistName, setActivePlaylistName] = useState('');

  // Optional batch curation defaults applied to imported tracks
  const [defaultMediaType, setDefaultMediaType] = useState<MediaType>('Film');
  const [defaultMoods, setDefaultMoods] = useState<string[]>([]);
  const [defaultGenres, setDefaultGenres] = useState<string[]>([]);
  const [defaultInstruments, setDefaultInstruments] = useState<string[]>([]);

  const redirectUri = getRedirectUri();

  const existingTrackIds = useMemo(
    () => new Set(existingEntries.map((e) => e.spotifyTrackId).filter(Boolean)),
    [existingEntries],
  );
  const existingKeys = useMemo(
    () =>
      new Set(
        existingEntries.map(
          (e) => `${e.title.toLowerCase()}::${e.composer.toLowerCase()}`,
        ),
      ),
    [existingEntries],
  );

  const ensureValidToken = async (): Promise<string> => {
    if (!spotifyAuth?.accessToken) {
      throw new Error('Please connect your Spotify account first.');
    }
    if (Date.now() < spotifyAuth.expiresAt - 60_000) {
      return spotifyAuth.accessToken;
    }
    const refreshed = await refreshSpotifyToken(spotifyAuth);
    onUpdateSpotifyAuth(refreshed);
    return refreshed.accessToken;
  };

  const handleConnectSpotify = async () => {
    setError('');
    setInfo('');
    const trimmed = clientId.trim();
    if (!trimmed) {
      setError('Enter your Spotify Developer Client ID to connect via OAuth PKCE.');
      return;
    }
    // Save clientId ahead of redirect so callback knows it
    onUpdateSpotifyAuth({
      clientId: trimmed,
      accessToken: '',
      expiresAt: 0,
    });
    try {
      await beginSpotifyPkceLogin(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to launch Spotify login.');
    }
  };

  const handleDisconnectSpotify = () => {
    onUpdateSpotifyAuth(null);
    setPlaylists([]);
    setDrafts([]);
    setInfo('Disconnected Spotify session.');
  };

  const handleLoadMyPlaylists = async () => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const token = await ensureValidToken();
      const list = await fetchUserPlaylists(token);
      setPlaylists(list);
      setInfo(`Loaded ${list.length} playlist${list.length === 1 ? '' : 's'} from your Spotify library.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Spotify playlists.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadPlaylistTracks = async (target: string) => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const token = await ensureValidToken();
      const { playlistName, tracks } = await fetchPlaylistTracks(
        token,
        target,
        existingTrackIds,
        existingKeys,
      );
      setActivePlaylistName(playlistName);
      setDrafts(tracks);
      const dupCount = tracks.filter((t) => t.isDuplicate).length;
      setInfo(
        `Found ${tracks.length} tracks in "${playlistName}"${
          dupCount ? ` (${dupCount} already in your museum)` : ''
        }.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch tracks from playlist.');
    } finally {
      setLoading(false);
    }
  };

  const handleResolveLinks = async () => {
    setError('');
    setInfo('');
    const tokens = linksText
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const ids = Array.from(new Set(tokens.map(extractSpotifyTrackId).filter(Boolean)));
    if (ids.length === 0) {
      setError('No valid Spotify track links or IDs found. Paste links like https://open.spotify.com/track/...');
      return;
    }

    setLoading(true);
    const resolved: ImportedTrackDraft[] = [];
    let oEmbedMisses = 0;

    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      let title = `Spotify Track ${i + 1}`;
      let composer = '';
      let artworkUrl = '';
      try {
        const meta = await fetchTrackOEmbed(id);
        if (meta) {
          title = meta.title;
          composer = meta.authorName;
          artworkUrl = meta.thumbnailUrl;
        } else {
          oEmbedMisses++;
        }
      } catch {
        oEmbedMisses++;
      }

      const isDuplicate = existingTrackIds.has(id);
      resolved.push({
        tempId: `link-${id}-${i}`,
        title,
        composer,
        album: '',
        sourceTitle: '',
        year: null,
        durationMs: null,
        artworkUrl,
        spotifyTrackId: id,
        spotifyUrl: `https://open.spotify.com/track/${id}`,
        playlistSource: linksPlaylistLabel.trim() || 'Spotify Link Import',
        isDuplicate,
        selected: !isDuplicate,
      });
    }

    setActivePlaylistName(linksPlaylistLabel.trim() || 'Spotify Link Import');
    setDrafts(resolved);
    setInfo(
      oEmbedMisses > 0
        ? `Prepared ${resolved.length} tracks (${oEmbedMisses} could not fetch metadata automatically — you can edit titles after importing).`
        : `Resolved ${resolved.length} tracks from Spotify with embedded players & artwork!`,
    );
    setLoading(false);
  };

  const handleParseCsv = (raw: string, label?: string) => {
    setError('');
    setInfo('');
    try {
      const sourceLabel = label || csvPlaylistLabel.trim() || 'CSV Import';
      const parsed = parseSpotifyCsvToDrafts(raw, sourceLabel, existingTrackIds, existingKeys);
      setActivePlaylistName(sourceLabel);
      setDrafts(parsed);
      const dupCount = parsed.filter((t) => t.isDuplicate).length;
      setInfo(
        `Parsed ${parsed.length} tracks from CSV${
          dupCount ? ` (${dupCount} already archived)` : ''
        }.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse CSV.');
    }
  };

  const handleFileSelected = async (file: File) => {
    setError('');
    setInfo('');
    const text = await file.text();
    const baseName = file.name.replace(/\.(csv|json)$/i, '').replace(/[_-]+/g, ' ');

    if (file.name.toLowerCase().endsWith('.json')) {
      try {
        const parsed = JSON.parse(text);
        const list = Array.isArray(parsed) ? parsed : parsed?.entries;
        if (!Array.isArray(list) || list.length === 0) {
          throw new Error('JSON file does not contain any OST entries.');
        }
        if (
          window.confirm(
            `Found ${list.length} entries in "${file.name}". Replace your current collection? Click Cancel to merge/abort.`,
          )
        ) {
          onReplaceAllEntries(list as OstEntry[]);
          onClose();
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Invalid Museum of OST JSON file.');
      }
      return;
    }

    setCsvPlaylistLabel(baseName);
    setCsvText(text);
    handleParseCsv(text, baseName);
  };

  const toggleDraft = (tempId: string) => {
    setDrafts((prev) =>
      prev.map((d) => (d.tempId === tempId ? { ...d, selected: !d.selected } : d)),
    );
  };

  const selectAllDrafts = (selected: boolean) => {
    setDrafts((prev) => prev.map((d) => ({ ...d, selected })));
  };

  const selectNonDuplicates = () => {
    setDrafts((prev) => prev.map((d) => ({ ...d, selected: !d.isDuplicate })));
  };

  const selectedCount = drafts.filter((d) => d.selected).length;

  const handleConfirmImport = () => {
    if (selectedCount === 0) return;
    const created = draftsToEntries(drafts, existingEntries, {
      defaultMediaType,
      defaultMoods,
      defaultGenres,
      defaultInstruments,
    });
    onImportEntries(created, activePlaylistName || 'Spotify Import');
    onClose();
  };

  const copyRedirectUri = () => {
    navigator.clipboard.writeText(redirectUri).catch(() => undefined);
    setCopiedUri(true);
    setTimeout(() => setCopiedUri(false), 1800);
  };

  const isConnected = Boolean(spotifyAuth?.accessToken);

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-surface wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Import from Spotify &amp; Backups</h2>
            <div className="modal-subtitle">
              Bring playlists into the museum, then annotate scenes &amp; instrumentation
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="import-tabs" role="tablist">
            <button
              type="button"
              className={`import-tab ${tab === 'spotify-api' ? 'active' : ''}`}
              onClick={() => {
                setTab('spotify-api');
                setError('');
                setInfo('');
              }}
            >
              <Disc3 size={15} /> Spotify API (PKCE)
            </button>
            <button
              type="button"
              className={`import-tab ${tab === 'links' ? 'active' : ''}`}
              onClick={() => {
                setTab('links');
                setError('');
                setInfo('');
              }}
            >
              <Link2 size={15} /> Paste Track Links
            </button>
            <button
              type="button"
              className={`import-tab ${tab === 'csv-json' ? 'active' : ''}`}
              onClick={() => {
                setTab('csv-json');
                setError('');
                setInfo('');
              }}
            >
              <FileSpreadsheet size={15} /> Exportify CSV / JSON
            </button>
          </div>

          {/* TAB 1: SPOTIFY OAUTH PKCE */}
          {tab === 'spotify-api' && (
            <div>
              {!isConnected ? (
                <div className="setup-box">
                  <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--ivory)' }}>
                    Connect your Spotify account directly in the browser (no backend needed)
                  </div>
                  <ol className="setup-steps">
                    <li>
                      Open the{' '}
                      <a
                        href="https://developer.spotify.com/dashboard"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Spotify Developer Dashboard
                      </a>{' '}
                      and create a free app.
                    </li>
                    <li>
                      Add this exact Redirect URI:{' '}
                      <button
                        type="button"
                        className="code-chip"
                        onClick={copyRedirectUri}
                        title="Click to copy Redirect URI"
                        style={{ cursor: 'pointer' }}
                      >
                        {redirectUri}
                        {copiedUri ? <Check size={12} /> : <Copy size={12} />}
                      </button>
                    </li>
                    <li>Paste your app&apos;s Client ID below and authorize read-only playlist access.</li>
                  </ol>

                  <div style={{ display: 'flex', gap: '0.6rem', marginTop: '0.95rem', flexWrap: 'wrap' }}>
                    <input
                      className="form-input"
                      style={{ flex: '1 1 280px' }}
                      placeholder="Spotify Developer Client ID (32-char hex)"
                      value={clientId}
                      onChange={(e) => setClientId(e.target.value)}
                    />
                    <button type="button" className="btn btn-spotify" onClick={handleConnectSpotify}>
                      <Disc3 size={15} /> Connect Spotify
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div
                    className="setup-box"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '1rem',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <div className="playlist-thumb">
                        {spotifyAuth?.userImage ? (
                          <img
                            src={spotifyAuth.userImage}
                            alt=""
                            style={{ width: '100%', height: '100%', borderRadius: 4, objectFit: 'cover' }}
                          />
                        ) : (
                          <Music size={18} />
                        )}
                      </div>
                      <div>
                        <div style={{ fontSize: '0.88rem', color: 'var(--ivory)', fontWeight: 600 }}>
                          Connected{spotifyAuth?.userDisplayName ? ` as ${spotifyAuth.userDisplayName}` : ' to Spotify'}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#88f3ad' }}>
                          OAuth PKCE session active · stored locally
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={handleLoadMyPlaylists}
                        disabled={loading}
                      >
                        {loading ? <Loader2 size={13} className="spin" /> : null}
                        Browse My Playlists
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={handleDisconnectSpotify}
                      >
                        <LogOut size={13} /> Disconnect
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                    <input
                      className="form-input"
                      style={{ flex: '1 1 300px' }}
                      placeholder="Paste any Spotify playlist URL or ID (e.g. https://open.spotify.com/playlist/...)"
                      value={playlistUrl}
                      onChange={(e) => setPlaylistUrl(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleLoadPlaylistTracks(playlistUrl)}
                      disabled={loading || !playlistUrl.trim()}
                    >
                      {loading ? <Loader2 size={13} className="spin" /> : null}
                      Fetch Tracks
                    </button>
                  </div>

                  {playlists.length > 0 && (
                    <div className="playlist-grid">
                      {playlists.map((pl) => (
                        <button
                          key={pl.id}
                          type="button"
                          className="playlist-item"
                          onClick={() => handleLoadPlaylistTracks(pl.id)}
                        >
                          <div className="playlist-thumb">
                            {pl.imageUrl ? (
                              <img
                                src={pl.imageUrl}
                                alt={pl.name}
                                style={{ width: '100%', height: '100%', borderRadius: 4, objectFit: 'cover' }}
                              />
                            ) : (
                              <Music size={18} />
                            )}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: '0.82rem',
                                fontWeight: 500,
                                color: 'var(--ivory)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {pl.name}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
                              {pl.totalTracks} tracks
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: PASTE TRACK LINKS */}
          {tab === 'links' && (
            <div>
              <p style={{ margin: '0 0 0.8rem', fontSize: '0.84rem', color: 'var(--stone)' }}>
                No Spotify Developer key needed! Select tracks in any Spotify playlist, copy links
                (one per line or separated by spaces/commas), and paste them below to import with
                live embedded players &amp; cover artwork via Spotify oEmbed.
              </p>
              <div className="form-field" style={{ marginBottom: '0.75rem' }}>
                <label className="form-label" htmlFor="links-label">
                  Source Playlist Name
                </label>
                <input
                  id="links-label"
                  className="form-input"
                  value={linksPlaylistLabel}
                  onChange={(e) => setLinksPlaylistLabel(e.target.value)}
                  placeholder="e.g. Comfort Scores"
                />
              </div>
              <textarea
                className="form-textarea"
                style={{ minHeight: 130, fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}
                placeholder={`https://open.spotify.com/track/6ZFbXIJkuI1dVNWvzJzown\nhttps://open.spotify.com/track/6pWgRkpqVfxnj3WuIcJ7WP`}
                value={linksText}
                onChange={(e) => setLinksText(e.target.value)}
              />
              <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-spotify"
                  onClick={handleResolveLinks}
                  disabled={loading || !linksText.trim()}
                >
                  {loading ? <Loader2 size={14} className="spin" /> : <Link2 size={14} />}
                  Resolve Track Links
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: EXPORTIFY CSV / JSON */}
          {tab === 'csv-json' && (
            <div>
              <p style={{ margin: '0 0 0.8rem', fontSize: '0.84rem', color: 'var(--stone)' }}>
                Export any Spotify playlist in one click using{' '}
                <a href="https://exportify.net" target="_blank" rel="noreferrer">
                  Exportify
                </a>
                , then drop the CSV here — or restore a previously exported{' '}
                <span style={{ color: 'var(--gold-bright)' }}>Museum of OST JSON backup</span>.
              </p>

              <div
                className={`dropzone ${dragging ? 'dragging' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleFileSelected(file);
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFileSelected(file);
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'center', gap: '0.85rem', color: 'var(--gold)' }}>
                  <Upload size={22} />
                  <FileSpreadsheet size={22} />
                  <FileJson size={22} />
                </div>
                <div style={{ marginTop: '0.6rem', color: 'var(--ivory)', fontSize: '0.9rem', fontWeight: 500 }}>
                  Drop an Exportify CSV or Museum JSON file here
                </div>
                <div style={{ marginTop: '0.2rem', color: 'var(--muted)', fontSize: '0.78rem' }}>
                  or click to browse from your computer
                </div>
              </div>

              <div style={{ marginTop: '1rem' }}>
                <label className="form-label" htmlFor="csv-paste" style={{ marginBottom: '0.35rem' }}>
                  Or paste CSV rows directly
                </label>
                <textarea
                  id="csv-paste"
                  className="form-textarea"
                  style={{ minHeight: 90, fontFamily: 'var(--font-mono)', fontSize: '0.75rem' }}
                  placeholder="Track URI,Track Name,Album Name,Artist Name(s),Release Date,Duration (ms)"
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.55rem' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={!csvText.trim()}
                    onClick={() => handleParseCsv(csvText)}
                  >
                    Parse CSV
                  </button>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="alert alert-error">
              <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error}</span>
            </div>
          )}
          {info && !error && (
            <div className="alert alert-success">
              <Check size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{info}</span>
            </div>
          )}

          {/* PREVIEW DRAFTS */}
          {drafts.length > 0 && (
            <div style={{ marginTop: '1.35rem' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.6rem',
                }}
              >
                <div>
                  <div
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: '1.28rem',
                      color: 'var(--ivory)',
                    }}
                  >
                    Preview Tracks — {activePlaylistName}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                    {selectedCount} of {drafts.length} selected for import
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <button type="button" className="btn btn-sm" onClick={selectNonDuplicates}>
                    New Only
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => selectAllDrafts(true)}>
                    Select All
                  </button>
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => selectAllDrafts(false)}>
                    Clear
                  </button>
                </div>
              </div>

              <div className="draft-list">
                {drafts.map((d) => (
                  <label
                    key={d.tempId}
                    className={`draft-row ${d.isDuplicate ? 'duplicate' : ''}`}
                    style={{ cursor: 'pointer' }}
                  >
                    <input
                      type="checkbox"
                      checked={d.selected}
                      onChange={() => toggleDraft(d.tempId)}
                      style={{ accentColor: 'var(--gold)' }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ color: 'var(--ivory)', fontWeight: 500 }}>
                        {d.title}{' '}
                        {d.isDuplicate && (
                          <span
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: '0.64rem',
                              color: 'var(--gold)',
                              marginLeft: 6,
                            }}
                          >
                            ALREADY ARCHIVED
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                        {d.composer || 'Unknown artist'}
                        {d.sourceTitle ? ` · ${d.sourceTitle}` : d.album ? ` · ${d.album}` : ''}
                        {d.year ? ` (${d.year})` : ''}
                      </div>
                    </div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--muted)' }}>
                      {formatDuration(d.durationMs)}
                    </div>
                  </label>
                ))}
              </div>

              {/* Optional batch defaults */}
              <div
                style={{
                  marginTop: '1.1rem',
                  padding: '1rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--gold-border)',
                  background: 'rgba(255,255,255,0.02)',
                }}
              >
                <div className="form-label" style={{ marginBottom: '0.65rem' }}>
                  Optional Batch Tags Applied to Imported Tracks
                </div>
                <div className="form-grid">
                  <div className="form-field">
                    <label className="form-label">Default Media Type</label>
                    <select
                      className="form-select"
                      value={defaultMediaType}
                      onChange={(e) => setDefaultMediaType(e.target.value as MediaType)}
                    >
                      <option value="Film">Film</option>
                      <option value="Series">Series</option>
                      <option value="Anime">Anime</option>
                      <option value="Game">Game</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">Moods</label>
                    <TagInput
                      values={defaultMoods}
                      onChange={setDefaultMoods}
                      suggestions={MOOD_SUGGESTIONS.slice(0, 6)}
                      placeholder="Add shared mood..."
                      variant="mood"
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Genres</label>
                    <TagInput
                      values={defaultGenres}
                      onChange={setDefaultGenres}
                      suggestions={GENRE_SUGGESTIONS.slice(0, 6)}
                      placeholder="Add shared genre..."
                      variant="genre"
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Instrumentals</label>
                    <TagInput
                      values={defaultInstruments}
                      onChange={setDefaultInstruments}
                      suggestions={INSTRUMENT_SUGGESTIONS.slice(0, 6)}
                      placeholder="Add shared instrument..."
                      variant="instrument"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={selectedCount === 0}
            onClick={handleConfirmImport}
          >
            Import {selectedCount} {selectedCount === 1 ? 'Track' : 'Tracks'} to Museum
          </button>
        </div>
      </div>
    </div>
  );
};
