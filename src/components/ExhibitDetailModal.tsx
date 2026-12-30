import React from 'react';
import {
  AudioLines,
  ChevronLeft,
  ChevronRight,
  Clock,
  Disc3,
  Edit3,
  ExternalLink,
  FileMusic,
  Film,
  Landmark,
  Lightbulb,
  Music2,
  Pin,
  Quote,
  ScrollText,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { MuseumKind, OstEntry } from '../types/ost';
import {
  buildSpotifyEmbedUrl,
  buildSpotifySearchUrl,
  completenessScore,
  formatDuration,
} from '../utils/spotify';
import { ArtworkPoster } from './ArtworkPoster';

interface ExhibitDetailModalProps {
  entry: OstEntry;
  museumKind?: MuseumKind;
  isSpotlight: boolean;
  onSetSpotlight: (id: string) => void;
  onClose: () => void;
  onEdit: (entry: OstEntry) => void;
  onDelete: (id: string) => void;
  onFilterTag: (kind: 'mood' | 'genre' | 'instrument' | 'composer', value: string) => void;
  onNavigatePrev?: () => void;
  onNavigateNext?: () => void;
}

export const ExhibitDetailModal: React.FC<ExhibitDetailModalProps> = ({
  entry,
  museumKind = 'ost',
  isSpotlight,
  onSetSpotlight,
  onClose,
  onEdit,
  onDelete,
  onFilterTag,
  onNavigatePrev,
  onNavigateNext,
}) => {
  const isSong = museumKind === 'song';
  const isClassical = museumKind === 'classical';
  const pct = completenessScore(entry, museumKind);
  const subtitleText = isClassical
    ? (entry.majorWork ?? '').trim() || ''
    : isSong
      ? entry.album || entry.sourceTitle || ''
      : entry.sourceTitle || 'Untitled Feature';
  const spotifyOpenUrl =
    entry.spotifyUrl ||
    (entry.spotifyTrackId
      ? `https://open.spotify.com/track/${entry.spotifyTrackId}`
      : buildSpotifySearchUrl(entry.title, entry.composer));

  let sheetMusicHref = '';
  let sheetMusicHost = '';
  let sheetMusicIsImage = false;
  const rawSheetUrl = (entry.sheetMusicUrl ?? '').trim();
  if (rawSheetUrl) {
    try {
      const parsed = new URL(rawSheetUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        sheetMusicHref = parsed.toString();
        sheetMusicHost = parsed.hostname.replace(/^www\./, '');
        sheetMusicIsImage = /\.(png|jpe?g|webp|gif|svg)$/i.test(parsed.pathname);
      }
    } catch {
      // Ignore invalid URLs
    }
  }
  const sheetMusicNote = (entry.sheetMusicNote ?? '').trim();
  const hasSheetMusic = Boolean(sheetMusicHref || sheetMusicNote);

  const handleDelete = () => {
    onDelete(entry.id);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-surface wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <span className="catalog-badge">{entry.catalogNumber}</span>
            <span className="modal-subtitle" style={{ marginTop: 0 }}>
              {isClassical
                ? entry.era || 'Classical'
                : isSong
                  ? entry.genres[0] || 'Lyrical'
                  : entry.mediaType}{' '}
              · {pct}% complete
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            {onNavigatePrev && (
              <button type="button" className="btn btn-ghost btn-icon" onClick={onNavigatePrev} title="Previous exhibit">
                <ChevronLeft size={16} />
              </button>
            )}
            {onNavigateNext && (
              <button type="button" className="btn btn-ghost btn-icon" onClick={onNavigateNext} title="Next exhibit">
                <ChevronRight size={16} />
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onSetSpotlight(entry.id)}
              disabled={isSpotlight}
              style={isSpotlight ? { borderColor: 'var(--gold)', color: 'var(--gold-bright)', opacity: 1 } : undefined}
              title={isSpotlight ? 'Currently shown in Spotlight' : 'Feature this track in Spotlight'}
            >
              <Pin size={14} /> {isSpotlight ? 'In Spotlight' : 'Set Spotlight'}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => onEdit(entry)}>
              <Edit3 size={14} /> Edit Notes
            </button>
            <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} title="Close">
              <X size={18} />
            </button>
          </div>
        </div>

        <div
          className="detail-hero"
          style={{
            background: `
              radial-gradient(ellipse 75% 95% at 15% 20%, hsla(${entry.accentHue}, 52%, 34%, 0.24), transparent 60%),
              linear-gradient(180deg, #161310 0%, #0f0d0b 100%)
            `,
          }}
        >
          <div className="detail-top-grid">
            <div className="detail-art-box">
              <ArtworkPoster
                artworkUrl={entry.artworkUrl}
                sourceTitle={subtitleText}
                title={entry.title}
                accentHue={entry.accentHue}
                showCaption={!entry.artworkUrl}
              />
            </div>

            <div>
              <h2 className="detail-title">{entry.title}</h2>
              {(subtitleText || entry.year) && (
                <p className="detail-film">
                  {subtitleText}
                  {entry.year ? (subtitleText ? ` (${entry.year})` : `${entry.year}`) : ''}
                </p>
              )}

              <div className="detail-meta-strip">
                <button
                  type="button"
                  className="detail-meta-item"
                  style={{ background: 'none', border: 'none', padding: 0, color: 'var(--ivory)' }}
                  onClick={() => {
                    onFilterTag('composer', entry.composer);
                    onClose();
                  }}
                >
                  <User size={14} style={{ color: 'var(--gold)' }} />
                  <span style={{ textDecoration: 'underline', textDecorationColor: 'var(--gold-border-strong)' }}>
                    {entry.composer || (isSong ? 'Unknown Artist' : 'Unknown Composer')}
                  </span>
                </button>
                {isClassical && entry.era && (
                  <span className="detail-meta-item">
                    <Landmark size={14} style={{ color: 'var(--gold)' }} />
                    {entry.era} Era
                  </span>
                )}
                {!isSong && !isClassical && entry.album && (
                  <span className="detail-meta-item">
                    <Disc3 size={14} style={{ color: 'var(--gold)' }} />
                    {entry.album}
                  </span>
                )}
                <span className="detail-meta-item">
                  <Clock size={14} style={{ color: 'var(--gold)' }} />
                  {formatDuration(entry.durationMs)}
                </span>
                {entry.keySignature && (
                  <span className="detail-meta-item">
                    <Music2 size={14} style={{ color: 'var(--gold)' }} />
                    Key of {entry.keySignature}
                  </span>
                )}
              </div>

              {entry.playlistSource && (
                <div
                  style={{
                    marginTop: '0.8rem',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.68rem',
                    letterSpacing: '0.08em',
                    color: 'var(--muted)',
                  }}
                >
                  SOURCE PLAYLIST: <span style={{ color: 'var(--stone)' }}>{entry.playlistSource}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Spotify Playback Wing */}
        <div className="player-section">
          {entry.spotifyTrackId ? (
            <div>
              <iframe
                title={`Spotify player for ${entry.title}`}
                src={buildSpotifyEmbedUrl(entry.spotifyTrackId)}
                width="100%"
                height="152"
                frameBorder="0"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
                style={{ borderRadius: 12, display: 'block', background: '#121212' }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.55rem' }}>
                <a
                  href={spotifyOpenUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-sm btn-spotify"
                  style={{ textDecoration: 'none' }}
                >
                  <ExternalLink size={12} /> Open in Spotify
                </a>
              </div>
            </div>
          ) : (
            <div className="player-placeholder">
              <div>
                <div style={{ fontSize: '0.86rem', color: 'var(--ivory)', fontWeight: 500 }}>
                  No Spotify link attached
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                  Find this track on Spotify and paste the link in Edit Notes to embed the player.
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <a
                  href={spotifyOpenUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-sm btn-spotify"
                  style={{ textDecoration: 'none' }}
                >
                  <ExternalLink size={13} /> Find on Spotify
                </a>
                <button type="button" className="btn btn-sm" onClick={() => onEdit(entry)}>
                  Attach Link
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Curatorial Plaques */}
        <div className="modal-body">
          <div className="plaque-grid">
            {isSong ? (
              <section className="plaque">
                <div className="plaque-header">
                  <span className="plaque-label">
                    <Lightbulb size={13} /> Meaning of the Song
                  </span>
                </div>
                {entry.songMeaning?.trim() ? (
                  <p className="plaque-text">{entry.songMeaning}</p>
                ) : (
                  <p className="plaque-empty">No song meaning added yet.</p>
                )}
              </section>
            ) : !isClassical ? (
              <section className="plaque">
                <div className="plaque-header">
                  <span className="plaque-label">
                    <Film size={13} /> Scene Context
                  </span>
                  {entry.sceneTimestamp && (
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.67rem',
                        color: 'var(--gold-bright)',
                        border: '1px solid var(--gold-border)',
                        borderRadius: 4,
                        padding: '0.12rem 0.42rem',
                      }}
                    >
                      @ {entry.sceneTimestamp}
                    </span>
                  )}
                </div>
                {entry.sceneContext ? (
                  <p className="plaque-text">{entry.sceneContext}</p>
                ) : (
                  <p className="plaque-empty">No scene context added yet.</p>
                )}
              </section>
            ) : null}

            <section className={`plaque ${isClassical ? 'plaque-wide' : ''}`}>
              <div className="plaque-header">
                <span className="plaque-label">
                  <ScrollText size={13} /> How It Was Made
                </span>
              </div>
              {entry.makingOfContext ? (
                <p className="plaque-text">{entry.makingOfContext}</p>
              ) : (
                <p className="plaque-empty">No making-of notes added yet.</p>
              )}
            </section>

            {isSong && (
              <section className="plaque plaque-wide">
                <div className="plaque-header">
                  <span className="plaque-label">
                    <Quote size={13} /> Lyrics
                  </span>
                </div>
                {entry.lyrics?.trim() ? (
                  <div className="lyrics-box">{entry.lyrics}</div>
                ) : (
                  <p className="plaque-empty">No lyrics added yet.</p>
                )}
              </section>
            )}

            <section className="plaque plaque-wide">
              <div className="plaque-header">
                <span className="plaque-label">
                  <AudioLines size={13} /> What It Sounds Like
                </span>
              </div>
              {entry.soundDescription ? (
                <p className="plaque-text">{entry.soundDescription}</p>
              ) : (
                <p className="plaque-empty">No sound description added yet.</p>
              )}
            </section>

            {hasSheetMusic && (
              <section className="plaque plaque-wide">
                <div className="plaque-header">
                  <span className="plaque-label">
                    <FileMusic size={13} /> Sheet Music
                  </span>
                  {sheetMusicHref && (
                    <a
                      href={sheetMusicHref}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-sm"
                      style={{ textDecoration: 'none' }}
                    >
                      <ExternalLink size={12} /> Open{sheetMusicHost ? ` (${sheetMusicHost})` : ''}
                    </a>
                  )}
                </div>
                {sheetMusicNote && <p className="plaque-text">{sheetMusicNote}</p>}
                {sheetMusicIsImage && (
                  <img
                    src={sheetMusicHref}
                    alt={`Sheet music for ${entry.title}`}
                    className="sheet-music-preview"
                    loading="lazy"
                  />
                )}
              </section>
            )}
          </div>

          <section className="sonic-palette">
            <div>
              <div className="palette-col-label">Moods</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.36rem' }}>
                {entry.moods.length > 0 ? (
                  entry.moods.map((m) => (
                    <button
                      key={m}
                      type="button"
                      className="tag tag-mood"
                      onClick={() => {
                        onFilterTag('mood', m);
                        onClose();
                      }}
                    >
                      {m}
                    </button>
                  ))
                ) : (
                  <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>Not tagged</span>
                )}
              </div>
            </div>

            <div>
              <div className="palette-col-label">Genres</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.36rem' }}>
                {entry.genres.length > 0 ? (
                  entry.genres.map((g) => (
                    <button
                      key={g}
                      type="button"
                      className="tag tag-genre"
                      onClick={() => {
                        onFilterTag('genre', g);
                        onClose();
                      }}
                    >
                      {g}
                    </button>
                  ))
                ) : (
                  <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>Not tagged</span>
                )}
              </div>
            </div>

            <div>
              <div className="palette-col-label">Instruments</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.36rem' }}>
                {entry.instruments.length > 0 ? (
                  entry.instruments.map((inst) => (
                    <button
                      key={inst}
                      type="button"
                      className="tag tag-instrument"
                      onClick={() => {
                        onFilterTag('instrument', inst);
                        onClose();
                      }}
                    >
                      {inst}
                    </button>
                  ))
                ) : (
                  <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>Not tagged</span>
                )}
              </div>
            </div>
          </section>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-danger btn-sm" onClick={handleDelete}>
            <Trash2 size={13} /> Remove Exhibit
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onEdit(entry)}>
            <Edit3 size={13} /> Edit Notes
          </button>
        </div>
      </div>
    </div>
  );
};
