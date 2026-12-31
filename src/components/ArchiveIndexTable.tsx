import React from 'react';
import { ArrowDown, ArrowUp, Disc3, Play, Square, Trash2 } from 'lucide-react';
import type { MuseumKind, OstEntry, SortDirection, SortField } from '../types/ost';
import { completenessScore, formatDuration } from '../utils/spotify';
import { ArtworkPoster } from './ArtworkPoster';

interface ArchiveIndexTableProps {
  entries: OstEntry[];
  museumKind?: MuseumKind;
  previewingEntryId?: string | null;
  onPreview?: (entry: OstEntry) => void;
  sortBy: SortField;
  sortDir: SortDirection;
  onSort: (field: SortField) => void;
  onOpen: (entry: OstEntry) => void;
  onDelete: (id: string) => void;
}

export const ArchiveIndexTable: React.FC<ArchiveIndexTableProps> = ({
  entries,
  museumKind = 'ost',
  previewingEntryId = null,
  onPreview,
  sortBy,
  sortDir,
  onSort,
  onOpen,
  onDelete,
}) => {
  const isSong = museumKind === 'song';
  const isClassical = museumKind === 'classical';
  const renderSortIcon = (field: SortField) => {
    if (sortBy !== field) return null;
    return sortDir === 'asc' ? (
      <ArrowUp size={11} style={{ marginLeft: 4, verticalAlign: 'middle' }} />
    ) : (
      <ArrowDown size={11} style={{ marginLeft: 4, verticalAlign: 'middle' }} />
    );
  };

  return (
    <div className="index-wrap">
      <table className="index-table">
        <thead>
          <tr>
            <th className="sortable" onClick={() => onSort('catalogNumber')}>
              Cat #{renderSortIcon('catalogNumber')}
            </th>
            <th className="sortable" onClick={() => onSort('title')}>
              {isClassical ? 'Piece / Major Work' : isSong ? 'Track / Album' : 'Track / Film'}
              {renderSortIcon('title')}
            </th>
            <th className="sortable" onClick={() => onSort('composer')}>
              {isSong ? 'Artist' : 'Composer'}{renderSortIcon('composer')}
            </th>
            <th className="sortable" onClick={() => onSort('year')}>
              Year{renderSortIcon('year')}
            </th>
            {isClassical ? (
              <th>Era & Key</th>
            ) : (
              <th className="sortable" onClick={() => onSort('genre')}>
                Mood & Genre{renderSortIcon('genre')}
              </th>
            )}
            <th>Instruments</th>
            <th className="sortable" onClick={() => onSort('durationMs')}>
              Len{renderSortIcon('durationMs')}
            </th>
            <th className="sortable" onClick={() => onSort('completeness')}>
              Notes{renderSortIcon('completeness')}
            </th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => {
            const pct = completenessScore(entry, museumKind);
            const subLabel = isClassical
              ? (entry.majorWork ?? '').trim() || '—'
              : isSong
                ? entry.album || entry.sourceTitle || '—'
                : entry.sourceTitle || '—';
            const canPreview = Boolean(entry.spotifyTrackId && onPreview);
            const isPreviewing = previewingEntryId === entry.id;
            return (
              <tr key={entry.id} className={isPreviewing ? 'previewing' : undefined} onClick={() => onOpen(entry)}>
                <td>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--gold)' }}>
                    {entry.catalogNumber}
                  </span>
                </td>
                <td>
                  <div className="index-track-cell">
                    {canPreview ? (
                      <button
                        type="button"
                        className={`index-art-thumb index-art-btn ${isPreviewing ? 'previewing' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onPreview?.(entry);
                        }}
                        title={isPreviewing ? `Stop preview of "${entry.title}"` : `Preview "${entry.title}"`}
                        aria-label={isPreviewing ? `Stop preview of ${entry.title}` : `Preview ${entry.title}`}
                      >
                        <ArtworkPoster
                          artworkUrl={entry.artworkUrl}
                          sourceTitle={subLabel === '—' ? '' : subLabel}
                          title={entry.title}
                          accentHue={entry.accentHue}
                          showCaption={false}
                        />
                        <span className="index-art-overlay" aria-hidden="true">
                          {isPreviewing ? <Square size={12} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
                        </span>
                      </button>
                    ) : (
                      <div className="index-art-thumb">
                        <ArtworkPoster
                          artworkUrl={entry.artworkUrl}
                          sourceTitle={subLabel === '—' ? '' : subLabel}
                          title={entry.title}
                          accentHue={entry.accentHue}
                          showCaption={false}
                        />
                      </div>
                    )}
                    <div className="index-track-text">
                      <div className="index-title">
                        <span>{entry.title}</span>
                        {entry.spotifyTrackId && (
                          <Disc3
                            size={12}
                            style={{ color: 'var(--spotify)', flexShrink: 0 }}
                          />
                        )}
                      </div>
                      <div className="index-film">{subLabel}</div>
                    </div>
                  </div>
                </td>
                <td style={{ color: 'var(--stone)' }}>{entry.composer || '—'}</td>
                <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--muted)' }}>
                  {entry.year ?? '—'}
                </td>
                <td>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                    {isClassical ? (
                      <>
                        {entry.era && <span className="tag tag-era">{entry.era}</span>}
                        {entry.keySignature && (
                          <span className="tag tag-genre">{entry.keySignature}</span>
                        )}
                      </>
                    ) : (
                      <>
                        {entry.moods.slice(0, 2).map((m) => (
                          <span key={m} className="tag tag-mood">
                            {m}
                          </span>
                        ))}
                        {entry.genres.slice(0, 1).map((g) => (
                          <span key={g} className="tag tag-genre">
                            {g}
                          </span>
                        ))}
                      </>
                    )}
                  </div>
                </td>
                <td>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                    {entry.instruments.slice(0, 2).map((inst) => (
                      <span key={inst} className="tag tag-instrument">
                        {inst}
                      </span>
                    ))}
                    {entry.instruments.length > 2 && (
                      <span style={{ fontSize: '0.7rem', color: 'var(--muted)' }}>
                        +{entry.instruments.length - 2}
                      </span>
                    )}
                  </div>
                </td>
                <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.73rem', color: 'var(--muted)' }}>
                  {formatDuration(entry.durationMs)}
                </td>
                <td>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.68rem',
                      color: pct >= 80 ? '#88f3ad' : 'var(--gold-bright)',
                    }}
                  >
                    {pct}%
                  </span>
                </td>
                <td>
                  <button
                    type="button"
                    className="row-delete-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(entry.id);
                    }}
                    title="Remove from museum"
                    aria-label={`Remove ${entry.title} from museum`}
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
