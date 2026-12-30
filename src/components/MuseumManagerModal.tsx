import React, { useMemo, useState } from 'react';
import { Film, Landmark, Music, Trash2, X } from 'lucide-react';
import {
  CLASSICAL_GENRE_SUGGESTIONS,
  DEFAULT_MUSEUM_ID,
  GENRE_SUGGESTIONS,
  SONG_GENRE_SUGGESTIONS,
} from '../data/seedData';
import type { MuseumConfig, MuseumKind } from '../types/ost';
import { hashToWarmHue } from '../utils/csv';
import { createMuseumId, suggestCatalogPrefix } from '../utils/storage';
import { TagInput } from './TagInput';

interface MuseumManagerModalProps {
  existingMuseum: MuseumConfig | null;
  trackCount: number;
  canDelete: boolean;
  onClose: () => void;
  onSave: (museum: MuseumConfig, isNew: boolean) => void;
  onDelete?: (museumId: string) => void;
}

export const MuseumManagerModal: React.FC<MuseumManagerModalProps> = ({
  existingMuseum,
  trackCount,
  canDelete,
  onClose,
  onSave,
  onDelete,
}) => {
  const isNew = !existingMuseum;

  const [name, setName] = useState(existingMuseum?.name ?? '');
  const [subtitle, setSubtitle] = useState(existingMuseum?.subtitle ?? '');
  const [catalogPrefix, setCatalogPrefix] = useState(existingMuseum?.catalogPrefix ?? '');
  const [prefixTouched, setPrefixTouched] = useState(!isNew);
  const [kind, setKind] = useState<MuseumKind>(existingMuseum?.kind ?? 'song');
  const [defaultGenres, setDefaultGenres] = useState<string[]>(existingMuseum?.defaultGenres ?? []);
  const [error, setError] = useState('');

  const genrePool = useMemo(() => {
    if (kind === 'classical') {
      return Array.from(new Set([...CLASSICAL_GENRE_SUGGESTIONS, ...GENRE_SUGGESTIONS]));
    }
    if (kind === 'song') {
      return Array.from(new Set([...SONG_GENRE_SUGGESTIONS, ...GENRE_SUGGESTIONS]));
    }
    return Array.from(new Set([...GENRE_SUGGESTIONS, ...CLASSICAL_GENRE_SUGGESTIONS]));
  }, [kind]);

  const handleNameChange = (value: string) => {
    setName(value);
    if (!prefixTouched) {
      setCatalogPrefix(suggestCatalogPrefix(value));
    }
  };

  const defaultSubtitleForKind = (k: MuseumKind) =>
    k === 'ost'
      ? 'Film Score Archive'
      : k === 'classical'
        ? 'Classical Music Archive'
        : 'Lyrical & Album Archive';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Please enter a museum name.');
      return;
    }

    const cleanPrefix = (
      (catalogPrefix.trim() || suggestCatalogPrefix(cleanName))
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '') || 'MUS'
    ).slice(0, 6);

    const museum: MuseumConfig = {
      id: existingMuseum?.id ?? createMuseumId(),
      name: cleanName,
      subtitle: subtitle.trim() || defaultSubtitleForKind(kind),
      catalogPrefix: cleanPrefix,
      kind,
      accentHue: existingMuseum?.accentHue ?? hashToWarmHue(cleanName),
      defaultGenres,
      createdAt: existingMuseum?.createdAt ?? new Date().toISOString(),
    };

    onSave(museum, isNew);
    onClose();
  };

  const handleDelete = () => {
    if (!existingMuseum || !onDelete || !canDelete) return;
    const message =
      trackCount > 0
        ? `Delete "${existingMuseum.name}" and its ${trackCount} archived ${
            trackCount === 1 ? 'track' : 'tracks'
          }?`
        : `Delete "${existingMuseum.name}"?`;
    if (window.confirm(message)) {
      onDelete(existingMuseum.id);
      onClose();
    }
  };

  const isDefaultOst = existingMuseum?.id === DEFAULT_MUSEUM_ID;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <form
        className="modal-surface museum-manager-modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="modal-header">
          <div>
            <h2 className="modal-title">{isNew ? 'Create New Museum' : 'Edit Museum'}</h2>
            <div className="modal-subtitle">
              {isNew ? 'Add an archive for another music genre' : existingMuseum.name}
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="form-grid">
            <div className="form-field full">
              <label className="form-label">Museum Format</label>
              <div className="museum-kind-grid">
                <button
                  type="button"
                  className={`museum-kind-card ${kind === 'song' ? 'selected' : ''}`}
                  onClick={() => setKind('song')}
                >
                  <div className="museum-kind-head">
                    <Music size={15} />
                    <span>Lyrical</span>
                  </div>
                  <p>
                    Album, song meaning, lyrics, genre, moods, and instruments.
                  </p>
                </button>
                <button
                  type="button"
                  className={`museum-kind-card ${kind === 'classical' ? 'selected' : ''}`}
                  onClick={() => setKind('classical')}
                >
                  <div className="museum-kind-head">
                    <Landmark size={15} />
                    <span>Classical</span>
                  </div>
                  <p>
                    Era, key signature, optional major work, and optional sheet music.
                  </p>
                </button>
                <button
                  type="button"
                  className={`museum-kind-card ${kind === 'ost' ? 'selected' : ''}`}
                  onClick={() => setKind('ost')}
                >
                  <div className="museum-kind-head">
                    <Film size={15} />
                    <span>Soundtrack (OST)</span>
                  </div>
                  <p>
                    Scene context, timestamp, film/game source, and optional sheet music.
                  </p>
                </button>
              </div>
            </div>

            <div className="form-field full">
              <label className="form-label" htmlFor="museum-name">
                Museum Name *
              </label>
              <input
                id="museum-name"
                className="form-input"
                required
                placeholder={
                  kind === 'classical'
                    ? 'e.g. Museum of Classical Music'
                    : kind === 'song'
                      ? 'e.g. Museum of Indie Rock'
                      : 'e.g. Museum of Anime OST'
                }
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                autoFocus
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="museum-subtitle">
                Subtitle
              </label>
              <input
                id="museum-subtitle"
                className="form-input"
                placeholder={
                  kind === 'classical'
                    ? 'e.g. Classical Music Archive'
                    : kind === 'song'
                      ? 'e.g. Indie & Lyric Archive'
                      : 'e.g. Film Score Archive'
                }
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="museum-prefix">
                Catalog Prefix
              </label>
              <input
                id="museum-prefix"
                className="form-input"
                placeholder={kind === 'classical' ? 'CLS' : kind === 'song' ? 'IND' : 'OST'}
                maxLength={6}
                value={catalogPrefix}
                onChange={(e) => {
                  setPrefixTouched(true);
                  setCatalogPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                }}
                style={{ fontFamily: 'var(--font-mono)', letterSpacing: '0.08em' }}
              />
              <span className="form-hint">
                Catalog IDs look like {(catalogPrefix || suggestCatalogPrefix(name || 'MUS'))}-001
              </span>
            </div>

            <div className="form-field full">
              <label className="form-label">
                <span>Default Genre Tags</span>
                <span style={{ color: 'var(--muted)', fontSize: '0.64rem' }}>Optional</span>
              </label>
              <TagInput
                values={defaultGenres}
                onChange={setDefaultGenres}
                suggestions={genrePool}
                placeholder="Pre-fill genre on new tracks (e.g. Jazz, Indie, Hip-Hop)"
                variant="genre"
              />
              <span className="form-hint">
                Automatically added when you create or import tracks in this museum.
              </span>
            </div>
          </div>

          {error && <div className="alert alert-error">{error}</div>}
        </div>

        <div className="modal-footer">
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            {!isNew && onDelete && canDelete && !isDefaultOst && (
              <button type="button" className="btn btn-danger btn-sm" onClick={handleDelete}>
                <Trash2 size={13} /> Delete Museum
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
          </div>
          <button type="submit" className="btn btn-primary">
            {isNew ? 'Create Museum' : 'Save Museum'}
          </button>
        </div>
      </form>
    </div>
  );
};
