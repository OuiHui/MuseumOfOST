import React from 'react';
import { ArrowDown, ArrowUp, Disc3, Heart, Trash2 } from 'lucide-react';
import type { OstEntry, SortDirection, SortField } from '../types/ost';
import { completenessScore, formatDuration } from '../utils/spotify';

interface ArchiveIndexTableProps {
  entries: OstEntry[];
  sortBy: SortField;
  sortDir: SortDirection;
  onSort: (field: SortField) => void;
  onOpen: (entry: OstEntry) => void;
  onDelete: (id: string) => void;
  onToggleFavorite: (id: string) => void;
}

export const ArchiveIndexTable: React.FC<ArchiveIndexTableProps> = ({
  entries,
  sortBy,
  sortDir,
  onSort,
  onOpen,
  onDelete,
  onToggleFavorite,
}) => {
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
              Piece / Film{renderSortIcon('title')}
            </th>
            <th className="sortable" onClick={() => onSort('composer')}>
              Composer{renderSortIcon('composer')}
            </th>
            <th className="sortable" onClick={() => onSort('year')}>
              Year{renderSortIcon('year')}
            </th>
            <th>Mood &amp; Genre</th>
            <th>Instrumentals</th>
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
            const pct = completenessScore(entry);
            return (
              <tr key={entry.id} onClick={() => onOpen(entry)}>
                <td>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--gold)' }}>
                    {entry.catalogNumber}
                  </span>
                </td>
                <td>
                  <div className="index-title">
                    {entry.title}{' '}
                    {entry.spotifyTrackId && (
                      <Disc3
                        size={12}
                        style={{ color: 'var(--spotify)', verticalAlign: 'middle', marginLeft: 4 }}
                      />
                    )}
                  </div>
                  <div className="index-film">{entry.sourceTitle || '—'}</div>
                </td>
                <td style={{ color: 'var(--stone)' }}>{entry.composer || '—'}</td>
                <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--muted)' }}>
                  {entry.year ?? '—'}
                </td>
                <td>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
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
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.15rem' }}>
                    <button
                      type="button"
                      className="btn-ghost btn-icon"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(entry.id);
                      }}
                      title="Toggle favorite"
                      style={{
                        background: 'none',
                        border: 'none',
                        color: entry.favorite ? 'var(--gold)' : 'var(--muted)',
                      }}
                    >
                      <Heart size={14} fill={entry.favorite ? 'currentColor' : 'none'} />
                    </button>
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
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
