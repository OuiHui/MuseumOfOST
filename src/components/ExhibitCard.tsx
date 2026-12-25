import React from 'react';
import { Disc3, Edit3, Heart, Sparkles, Trash2 } from 'lucide-react';
import type { OstEntry } from '../types/ost';
import { completenessScore, formatDuration, isNeedsContext } from '../utils/spotify';
import { ArtworkPoster } from './ArtworkPoster';

interface ExhibitCardProps {
  entry: OstEntry;
  onOpen: (entry: OstEntry) => void;
  onEdit: (entry: OstEntry) => void;
  onDelete: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onFilterTag: (kind: 'mood' | 'genre' | 'instrument', value: string) => void;
}

export const ExhibitCard: React.FC<ExhibitCardProps> = ({
  entry,
  onOpen,
  onEdit,
  onDelete,
  onToggleFavorite,
  onFilterTag,
}) => {
  const needsNotes = isNeedsContext(entry);
  const pct = completenessScore(entry);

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
      <div className="exhibit-plate">
        <ArtworkPoster
          artworkUrl={entry.artworkUrl}
          sourceTitle={entry.sourceTitle}
          title={entry.title}
          accentHue={entry.accentHue}
        />

        <div className="plate-overlay-top">
          <span className="catalog-badge">{entry.catalogNumber}</span>
          <div className="plate-actions">
            <button
              type="button"
              className="plate-icon-btn"
              title="Edit curator notes"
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
            <button
              type="button"
              className={`plate-icon-btn ${entry.favorite ? 'fav' : ''}`}
              title={entry.favorite ? 'Remove from favorites' : 'Mark as favorite'}
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(entry.id);
              }}
            >
              <Heart size={13} fill={entry.favorite ? 'currentColor' : 'none'} />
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
            <span className="badge-mini draft" title="Missing scene, making-of, mood, or instrument notes">
              <Sparkles size={10} /> Needs Context
            </span>
          )}
        </div>
      </div>

      <div className="exhibit-body">
        <div className="exhibit-header">
          <div>
            <h3 className="exhibit-title">{entry.title}</h3>
            <p className="exhibit-source">
              {entry.sourceTitle || 'Untitled Feature'}
              {entry.year ? ` · ${entry.year}` : ''}
            </p>
          </div>
        </div>

        <div className="exhibit-composer">
          <span>{entry.composer || 'Unknown Composer'}</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--muted)' }}>
            {entry.mediaType}
          </span>
        </div>

        {entry.sceneContext ? (
          <p className="exhibit-snippet">{entry.sceneContext}</p>
        ) : (
          <p className="exhibit-snippet empty">
            Add context about the scene and how this cue was scored…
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
