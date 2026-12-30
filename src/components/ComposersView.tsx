import React, { useMemo } from 'react';
import { ChevronRight, Trash2 } from 'lucide-react';
import type { MuseumKind, OstEntry } from '../types/ost';
import { formatDuration } from '../utils/spotify';

interface ComposersViewProps {
  entries: OstEntry[];
  museumKind?: MuseumKind;
  onOpen: (entry: OstEntry) => void;
  onDelete: (id: string) => void;
  onFilterComposer: (composer: string) => void;
}

export const ComposersView: React.FC<ComposersViewProps> = ({
  entries,
  museumKind = 'ost',
  onOpen,
  onDelete,
  onFilterComposer,
}) => {
  const isSong = museumKind === 'song';
  const isClassical = museumKind === 'classical';
  const groups = useMemo(() => {
    const map = new Map<string, OstEntry[]>();
    for (const entry of entries) {
      const key = entry.composer.trim() || (isSong ? 'Unknown Artist' : 'Unknown Composer');
      const list = map.get(key) ?? [];
      list.push(entry);
      map.set(key, list);
    }

    return Array.from(map.entries())
      .map(([composer, items]) => {
        const moods = Array.from(new Set(items.flatMap((i) => i.moods))).slice(0, 4);
        const instruments = Array.from(new Set(items.flatMap((i) => i.instruments))).slice(0, 5);
        const totalMs = items.reduce((sum, i) => sum + (i.durationMs ?? 0), 0);
        const sortedItems = [...items].sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
        return { composer, items: sortedItems, moods, instruments, totalMs };
      })
      .sort((a, b) => b.items.length - a.items.length || a.composer.localeCompare(b.composer));
  }, [entries, isSong]);

  if (groups.length === 0) {
    return (
      <div className="empty-state">
        <h3>{isSong ? 'No artists archived yet' : 'No composers archived yet'}</h3>
        <p>
          {isSong
            ? 'Add a song or import a Spotify playlist to group tracks by artist.'
            : 'Add a soundtrack or import a Spotify playlist to group tracks by composer.'}
        </p>
      </div>
    );
  }

  return (
    <div className="composers-grid">
      {groups.map(({ composer, items, moods, instruments, totalMs }) => (
        <section key={composer} className="composer-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
            <div>
              <h3 className="composer-name">{composer}</h3>
              <div className="composer-meta">
                {items.length} {items.length === 1 ? 'Exhibit' : 'Exhibits'}
                {totalMs > 0 ? ` · ${formatDuration(totalMs)} total` : ''}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onFilterComposer(composer)}
            >
              View Tracks
            </button>
          </div>

          <div className="composer-track-list">
            {items.map((item) => (
              <div key={item.id} className="composer-track-row">
                <button
                  type="button"
                  className="composer-track-btn"
                  onClick={() => onOpen(item)}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: '1.12rem',
                        fontWeight: 600,
                        color: 'var(--ivory)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.title}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--gold-bright)', opacity: 0.85 }}>
                      {isClassical
                        ? [item.majorWork?.trim() || item.era?.trim() || 'Classical Work', item.year ? `(${item.year})` : '']
                            .filter(Boolean)
                            .join(' ')
                        : `${(isSong ? item.album || item.sourceTitle : item.sourceTitle) || 'Untitled'}${
                            item.year ? ` (${item.year})` : ''
                          }`}
                    </div>
                  </div>
                  <ChevronRight size={15} style={{ color: 'var(--muted)', flexShrink: 0 }} />
                </button>
                <button
                  type="button"
                  className="row-delete-btn"
                  title="Remove from museum"
                  aria-label={`Remove ${item.title} from museum`}
                  onClick={() => onDelete(item.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          {(moods.length > 0 || instruments.length > 0) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem', paddingTop: '0.25rem' }}>
              {moods.map((m) => (
                <span key={m} className="tag tag-mood">
                  {m}
                </span>
              ))}
              {instruments.map((inst) => (
                <span key={inst} className="tag tag-instrument">
                  {inst}
                </span>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
};
