import React from 'react';
import { Disc3, Edit3, PenLine, Play, Square, Trash2 } from 'lucide-react';
import type { MuseumKind, OstEntry } from '../types/ost';
import { completenessScore, formatDuration, isNeedsContext } from '../utils/spotify';
import { ArtworkPoster } from './ArtworkPoster';

interface ExhibitCardProps {
  entry: OstEntry;
  museumKind?: MuseumKind;
  isPreviewing?: boolean;
  onPreview?: (entry: OstEntry) => void;
  onOpen: (entry: OstEntry) => void;
  onEdit: (entry: OstEntry) => void;
  onDelete: (id: string) => void;
  onFilterTag: (kind: 'mood' | 'genre' | 'instrument', value: string) => void;
}

export const ExhibitCard: React.FC<ExhibitCardProps> = ({
  entry,
  museumKind = 'ost',
  isPreviewing = false,
  onPreview,
  onOpen,
  onEdit,
  onDelete,
  onFilterTag,
}) => {
  const canPreview = Boolean(entry.spotifyTrackId && onPreview);
  const isSong = museumKind === 'song';
  const isClassical = museumKind === 'classical';
  const needsNotes = isNeedsContext(entry, museumKind);
  const pct = completenessScore(entry, museumKind);
  const subtitleText = isClassical
    ? (entry.majorWork ?? '').trim()
    : isSong
      ? entry.album || entry.sourceTitle || ''
      : entry.sourceTitle || 'Untitled Feature';
  const snippetText = isClassical
    ? entry.soundDescription.trim() || entry.makingOfContext.trim()
    : isSong
      ? (entry.songMeaning ?? '').trim() || (entry.lyrics ?? '').trim()
      : entry.sceneContext;

  return (
    <article
      className="exhibit-card"
      onClick={() => onOpen(entry)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(entry);
        }
      }}
    >
      <div
        className={`exhibit-plate ${canPreview ? 'previewable' : ''} ${isPreviewing ? 'previewing' : ''}`}
        onClick={
          canPreview
            ? (e) => {
                e.stopPropagation();
                onPreview?.(entry);
              }
            : undefined
        }
        title={
          canPreview
            ? isPreviewing
              ? `Close preview of "${entry.title}"`
              : `Preview "${entry.title}"`
            : undefined
        }
      >
        <ArtworkPoster
          artworkUrl={entry.artworkUrl}
          sourceTitle={subtitleText}
          title={entry.title}
          accentHue={entry.accentHue}
        />

        {canPreview && (
          <button
            type="button"
            className="plate-play-overlay"
            aria-label={isPreviewing ? `Stop preview of ${entry.title}` : `Preview ${entry.title}`}
            onClick={(e) => {
              e.stopPropagation();
              onPreview?.(entry);
            }}
          >
            <span className="plate-play-circle">
              {isPreviewing ? <Square size={18} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
            </span>
          </button>
        )}

        <div className="plate-overlay-top">
          <span className="catalog-badge">{entry.catalogNumber}</span>
          <div className="plate-actions">
            <button
              type="button"
              className="plate-icon-btn"
              title="Edit notes"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(entry);
              }}
            >
              <Edit3 size={13} />
            </button>
            <button
              type="button"
              className="plate-icon-btn danger"
              title="Remove from museum"
              aria-label={`Remove ${entry.title} from museum`}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(entry.id);
              }}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        <div className="plate-status-strip">
          {entry.spotifyTrackId && (
            <span className="badge-mini spotify" title="Spotify player embedded">
              <Disc3 size={10} /> Spotify
            </span>
          )}
          {needsNotes && (
            <span
              className="badge-mini draft"
              title={
                isClassical
                  ? 'Missing era, notes, moods, or instruments'
                  : isSong
                    ? 'Missing song meaning, making-of notes, moods, or genres'
                    : 'Missing scene context, notes, moods, or instruments'
              }
            >
              <PenLine size={10} /> {isSong || isClassical ? 'Needs Notes' : 'Needs Context'}
            </span>
          )}
        </div>
      </div>

      <div className="exhibit-body">
        <div className="exhibit-header">
          <div>
            <h3 className="exhibit-title">{entry.title}</h3>
            {(subtitleText || entry.year) && (
              <p className="exhibit-source">
                {subtitleText}
                {subtitleText && entry.year ? ` · ${entry.year}` : entry.year || ''}
              </p>
            )}
          </div>
        </div>

        <div className="exhibit-composer">
          <span>{entry.composer || (isSong ? 'Unknown Artist' : 'Unknown Composer')}</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: isClassical && entry.era ? 'var(--gold-bright)' : 'var(--muted)' }}>
            {isClassical ? entry.era || '' : isSong ? entry.genres[0] || '' : entry.mediaType}
          </span>
        </div>

        {snippetText ? (
          <p className="exhibit-snippet">{snippetText}</p>
        ) : (
          <p className="exhibit-snippet empty">
            {isClassical
              ? 'No history or sound notes yet.'
              : isSong
                ? 'No song meaning or lyrics yet.'
                : 'No scene notes yet.'}
          </p>
        )}

        <div className="tag-row">
          {entry.moods.slice(0, 2).map((m) => (
            <button
              key={`m-${m}`}
              type="button"
              className="tag tag-mood"
              onClick={(e) => {
                e.stopPropagation();
                onFilterTag('mood', m);
              }}
            >
              {m}
            </button>
          ))}
          {entry.genres.slice(0, 1).map((g) => (
            <button
              key={`g-${g}`}
              type="button"
              className="tag tag-genre"
              onClick={(e) => {
                e.stopPropagation();
                onFilterTag('genre', g);
              }}
            >
              {g}
            </button>
          ))}
          {entry.instruments.slice(0, 2).map((inst) => (
            <button
              key={`i-${inst}`}
              type="button"
              className="tag tag-instrument"
              onClick={(e) => {
                e.stopPropagation();
                onFilterTag('instrument', inst);
              }}
            >
              {inst}
            </button>
          ))}
        </div>

        <div className="exhibit-footer">
          <span style={{ color: pct >= 80 ? '#88f3ad' : 'var(--gold-bright)' }}>
            {entry.keySignature || `${pct}% documented`}
          </span>
          <span>{formatDuration(entry.durationMs)}</span>
        </div>
      </div>
    </article>
  );
};
