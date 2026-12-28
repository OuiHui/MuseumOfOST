import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  BookOpen,
  Cloud,
  CloudOff,
  Disc3,
  Download,
  FileJson,
  FileSpreadsheet,
  Heart,
  KeyRound,
  LayoutGrid,
  List,
  MoreVertical,
  Music,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { ArchiveIndexTable } from './components/ArchiveIndexTable';
import { ArtworkPoster } from './components/ArtworkPoster';
import { ComposersView } from './components/ComposersView';
import { ExhibitCard } from './components/ExhibitCard';
import { ExhibitDetailModal } from './components/ExhibitDetailModal';
import { ExhibitEditorModal } from './components/ExhibitEditorModal';
import { ImportModal } from './components/ImportModal';
import { SEED_ENTRIES } from './data/seedData';
import type {
  ActiveTab,
  FilterState,
  MediaType,
  OstEntry,
  SortField,
  SpotifyAuthConfig,
  ViewMode,
} from './types/ost';
import {
  completenessScore,
  finishSpotifyPkceCallback,
  formatDuration,
  isNeedsContext,
} from './utils/spotify';
import {
  deleteRemoteEntry,
  fetchRemoteEntries,
  loadAdminToken,
  replaceRemoteEntries,
  saveAdminToken,
  saveRemoteEntry,
  upsertRemoteEntries,
  type ApiResult,
} from './utils/api';
import {
  exportEntriesToCsv,
  exportEntriesToJson,
  loadEntries,
  loadSpotifyAuth,
  saveEntries,
  saveSpotifyAuth,
} from './utils/storage';

const DEFAULT_FILTERS: FilterState = {
  search: '',
  moods: [],
  genres: [],
  instruments: [],
  composer: '',
  mediaType: '',
  favoritesOnly: false,
  needsContextOnly: false,
  sortBy: 'createdAt',
  sortDir: 'desc',
};

const SORT_LABELS: Record<SortField, string> = {
  createdAt: 'Date Added',
  title: 'Track Title',
  sourceTitle: 'Film / Source',
  composer: 'Composer',
  year: 'Release Year',
  durationMs: 'Duration',
  catalogNumber: 'Catalog #',
  completeness: 'Notes Completeness',
};

export default function App() {
  const [entries, setEntries] = useState<OstEntry[]>(() => loadEntries());
  const [spotifyAuth, setSpotifyAuth] = useState<SpotifyAuthConfig | null>(() => loadSpotifyAuth());
  const [activeTab, setActiveTab] = useState<ActiveTab>('exhibition');
  const [viewMode, setViewMode] = useState<ViewMode>('gallery');
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [editingEntry, setEditingEntry] = useState<OstEntry | null | 'new'>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; undo?: () => void } | null>(null);
  const [syncStatus, setSyncStatus] = useState<'connecting' | 'cloud' | 'local' | 'error'>(
    'connecting',
  );
  const [adminProtected, setAdminProtected] = useState(false);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const syncStatusRef = useRef(syncStatus);
  syncStatusRef.current = syncStatus;

  const showToast = (message: string, undo?: () => void) => {
    setToast({ message, undo });
  };

  const handleApiWriteResult = <T,>(result: ApiResult<T>, context: string) => {
    if (result.status === 'ok') {
      if (syncStatusRef.current !== 'cloud') setSyncStatus('cloud');
      return;
    }
    if (result.status === 'unavailable') {
      setSyncStatus('local');
      return;
    }
    if (result.status === 'unauthorized') {
      showToast(`Admin key required to ${context} in MongoDB (set in ⋮ menu).`);
      return;
    }
    setSyncStatus('error');
    showToast(`Cloud sync error (${context}): ${result.message}`);
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), toast.undo ? 6000 : 3400);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    saveEntries(entries);
  }, [entries]);

  useEffect(() => {
    saveSpotifyAuth(spotifyAuth);
  }, [spotifyAuth]);

  // Hydrate from MongoDB API when deployed on Vercel (falls back to localStorage on static hosts)
  useEffect(() => {
    let cancelled = false;
    fetchRemoteEntries().then(async (result) => {
      if (cancelled) return;
      if (result.status === 'ok') {
        setSyncStatus('cloud');
        setAdminProtected(Boolean(result.data.adminProtected));
        if (result.data.initialized || result.data.entries.length > 0) {
          setEntries(result.data.entries);
        } else if (!result.data.adminProtected || loadAdminToken()) {
          const seed = loadEntries();
          if (seed.length > 0) {
            const seeded = await replaceRemoteEntries(seed);
            if (!cancelled && seeded.status !== 'ok') {
              handleApiWriteResult(seeded, 'initialize archive');
            }
          }
        }
      } else if (result.status === 'unavailable') {
        setSyncStatus('local');
      } else if (result.status === 'error') {
        setSyncStatus('error');
        showToast(`Could not reach MongoDB: ${result.message}`);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Complete Spotify OAuth PKCE redirect callback if present in URL
  useEffect(() => {
    const saved = loadSpotifyAuth();
    if (!saved?.clientId) return;
    finishSpotifyPkceCallback(saved.clientId)
      .then((auth) => {
        if (auth) {
          setSpotifyAuth(auth);
          setImportOpen(true);
          showToast(
            auth.userDisplayName
              ? `Connected to Spotify as ${auth.userDisplayName}`
              : 'Connected to Spotify!',
          );
        }
      })
      .catch((err: unknown) => {
        showToast(err instanceof Error ? err.message : 'Spotify authorization failed.');
      });
  }, []);

  // Close menus & modals on Escape / outside click
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingEntry !== null) {
          setEditingEntry(null);
        } else if (importOpen) {
          setImportOpen(false);
        } else if (selectedEntryId) {
          setSelectedEntryId(null);
        } else if (menuOpen) {
          setMenuOpen(false);
        }
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onClickOutside);
    };
  }, [editingEntry, importOpen, selectedEntryId, menuOpen]);

  // Facets & stats derived from collection
  const facets = useMemo(() => {
    const moods = new Set<string>();
    const genres = new Set<string>();
    const instruments = new Set<string>();
    const composers = new Set<string>();
    let totalDurationMs = 0;

    for (const e of entries) {
      e.moods.forEach((m) => moods.add(m));
      e.genres.forEach((g) => genres.add(g));
      e.instruments.forEach((i) => instruments.add(i));
      if (e.composer.trim()) composers.add(e.composer.trim());
      if (e.durationMs) totalDurationMs += e.durationMs;
    }

    return {
      moods: Array.from(moods).sort((a, b) => a.localeCompare(b)),
      genres: Array.from(genres).sort((a, b) => a.localeCompare(b)),
      instruments: Array.from(instruments).sort((a, b) => a.localeCompare(b)),
      composers: Array.from(composers).sort((a, b) => a.localeCompare(b)),
      totalDurationMs,
    };
  }, [entries]);

  const unannotatedEntries = useMemo(
    () => entries.filter((e) => isNeedsContext(e)),
    [entries],
  );

  // Spotlight hero selection
  const spotlightPool = useMemo(() => {
    const favs = entries.filter((e) => e.favorite);
    return favs.length > 0 ? favs : entries;
  }, [entries]);

  const spotlightEntry =
    spotlightPool.length > 0 ? spotlightPool[spotlightIndex % spotlightPool.length] : null;

  // Filtered + sorted collection
  const filteredEntries = useMemo(() => {
    const q = filters.search.trim().toLowerCase();

    const base = entries.filter((e) => {
      if (activeTab === 'unannotated' && !isNeedsContext(e)) return false;
      if (filters.favoritesOnly && !e.favorite) return false;
      if (filters.needsContextOnly && !isNeedsContext(e)) return false;
      if (filters.mediaType && e.mediaType !== filters.mediaType) return false;
      if (filters.composer && e.composer.toLowerCase() !== filters.composer.toLowerCase()) {
        return false;
      }
      if (
        filters.moods.length > 0 &&
        !filters.moods.every((m) => e.moods.some((em) => em.toLowerCase() === m.toLowerCase()))
      ) {
        return false;
      }
      if (
        filters.genres.length > 0 &&
        !filters.genres.every((g) => e.genres.some((eg) => eg.toLowerCase() === g.toLowerCase()))
      ) {
        return false;
      }
      if (
        filters.instruments.length > 0 &&
        !filters.instruments.every((inst) =>
          e.instruments.some((ei) => ei.toLowerCase() === inst.toLowerCase()),
        )
      ) {
        return false;
      }

      if (q) {
        const haystack = [
          e.catalogNumber,
          e.title,
          e.sourceTitle,
          e.composer,
          e.album,
          e.sceneContext,
          e.makingOfContext,
          e.playlistSource,
          ...e.moods,
          ...e.genres,
          ...e.instruments,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    const dir = filters.sortDir === 'asc' ? 1 : -1;

    return [...base].sort((a, b) => {
      switch (filters.sortBy) {
        case 'title':
          return a.title.localeCompare(b.title) * dir;
        case 'sourceTitle':
          return a.sourceTitle.localeCompare(b.sourceTitle) * dir;
        case 'composer':
          return a.composer.localeCompare(b.composer) * dir;
        case 'year':
          return ((a.year ?? 0) - (b.year ?? 0)) * dir;
        case 'durationMs':
          return ((a.durationMs ?? 0) - (b.durationMs ?? 0)) * dir;
        case 'catalogNumber':
          return a.catalogNumber.localeCompare(b.catalogNumber, undefined, { numeric: true }) * dir;
        case 'completeness':
          return (completenessScore(a) - completenessScore(b)) * dir;
        case 'createdAt':
        default:
          return a.createdAt.localeCompare(b.createdAt) * dir;
      }
    });
  }, [entries, filters, activeTab]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedEntryId) ?? null,
    [entries, selectedEntryId],
  );

  const selectedIndexInFiltered = useMemo(
    () => filteredEntries.findIndex((e) => e.id === selectedEntryId),
    [filteredEntries, selectedEntryId],
  );

  const activeFilterCount =
    filters.moods.length +
    filters.genres.length +
    filters.instruments.length +
    (filters.composer ? 1 : 0) +
    (filters.mediaType ? 1 : 0) +
    (filters.favoritesOnly ? 1 : 0) +
    (filters.needsContextOnly ? 1 : 0);

  // Mutations
  const handleSaveEntry = (entry: OstEntry, isNew: boolean) => {
    setEntries((prev) =>
      isNew ? [entry, ...prev] : prev.map((item) => (item.id === entry.id ? entry : item)),
    );
    showToast(isNew ? `Added "${entry.title}" (${entry.catalogNumber})` : `Updated "${entry.title}"`);
    if (syncStatusRef.current === 'cloud') {
      void saveRemoteEntry(entry).then((res) => handleApiWriteResult(res, 'save exhibit'));
    }
  };

  const handleDeleteEntry = (id: string) => {
    const idx = entries.findIndex((e) => e.id === id);
    if (idx === -1) return;
    const target = entries[idx];
    setEntries((prev) => prev.filter((item) => item.id !== id));
    if (selectedEntryId === id) setSelectedEntryId(null);
    if (syncStatusRef.current === 'cloud') {
      void deleteRemoteEntry(id).then((res) => handleApiWriteResult(res, 'delete exhibit'));
    }
    showToast(`Removed "${target.title}" from archive`, () => {
      setEntries((prev) => {
        if (prev.some((e) => e.id === target.id)) return prev;
        const next = [...prev];
        next.splice(Math.min(idx, next.length), 0, target);
        return next;
      });
      if (syncStatusRef.current === 'cloud') {
        void saveRemoteEntry(target).then((res) => handleApiWriteResult(res, 'restore exhibit'));
      }
    });
  };

  const handleToggleFavorite = (id: string) => {
    const existing = entries.find((item) => item.id === id);
    if (!existing) return;
    const updated: OstEntry = {
      ...existing,
      favorite: !existing.favorite,
      updatedAt: new Date().toISOString(),
    };
    setEntries((prev) => prev.map((item) => (item.id === id ? updated : item)));
    if (syncStatusRef.current === 'cloud') {
      void saveRemoteEntry(updated).then((res) => handleApiWriteResult(res, 'update favorite'));
    }
  };

  const handleImportEntries = (newItems: OstEntry[], sourceLabel: string) => {
    setEntries((prev) => [...newItems, ...prev]);
    setActiveTab('unannotated');
    showToast(`Imported ${newItems.length} track${newItems.length === 1 ? '' : 's'} from ${sourceLabel}`);
    if (syncStatusRef.current === 'cloud') {
      void upsertRemoteEntries(newItems).then((res) => handleApiWriteResult(res, 'import tracks'));
    }
  };

  const handleReplaceAllEntries = (next: OstEntry[]) => {
    setEntries(next);
    showToast(`Loaded ${next.length} exhibits from backup`);
    if (syncStatusRef.current === 'cloud') {
      void replaceRemoteEntries(next).then((res) => handleApiWriteResult(res, 'restore backup'));
    }
  };

  const toggleFacet = (key: 'moods' | 'genres' | 'instruments', value: string) => {
    setFilters((prev) => {
      const exists = prev[key].includes(value);
      return {
        ...prev,
        [key]: exists ? prev[key].filter((v) => v !== value) : [...prev[key], value],
      };
    });
  };

  const handleFilterTagFromCard = (
    kind: 'mood' | 'genre' | 'instrument' | 'composer',
    value: string,
  ) => {
    if (!value) return;
    setActiveTab('exhibition');
    setFilters((prev) => {
      if (kind === 'composer') {
        return { ...prev, composer: prev.composer === value ? '' : value };
      }
      const key = kind === 'mood' ? 'moods' : kind === 'genre' ? 'genres' : 'instruments';
      const exists = prev[key].includes(value);
      return {
        ...prev,
        [key]: exists ? prev[key].filter((v) => v !== value) : [...prev[key], value],
      };
    });
  };

  const handleTableSort = (field: SortField) => {
    setFilters((prev) => ({
      ...prev,
      sortBy: field,
      sortDir: prev.sortBy === field && prev.sortDir === 'asc' ? 'desc' : 'asc',
    }));
  };

  const handleRestoreSamples = () => {
    setMenuOpen(false);
    if (
      window.confirm(
        'Restore the 8 starter Museum of OST exhibits? Existing entries with the same IDs will be replaced.',
      )
    ) {
      const seedIds = new Set(SEED_ENTRIES.map((s) => s.id));
      const custom = entries.filter((e) => !seedIds.has(e.id));
      const next = [...custom, ...SEED_ENTRIES];
      setEntries(next);
      showToast('Starter museum exhibits restored');
      if (syncStatusRef.current === 'cloud') {
        void replaceRemoteEntries(next).then((res) =>
          handleApiWriteResult(res, 'restore starter exhibits'),
        );
      }
    }
  };

  const handleClearAll = () => {
    setMenuOpen(false);
    if (window.confirm('Clear every exhibit from your Museum of OST? Consider exporting JSON first.')) {
      setEntries([]);
      showToast('Museum cleared');
      if (syncStatusRef.current === 'cloud') {
        void replaceRemoteEntries([]).then((res) => handleApiWriteResult(res, 'clear archive'));
      }
    }
  };

  const handleConfigureAdminToken = () => {
    setMenuOpen(false);
    const current = loadAdminToken();
    const input = window.prompt(
      'Enter your ADMIN_TOKEN passphrase to allow saving changes to MongoDB (leave blank to clear):',
      current,
    );
    if (input === null) return;
    saveAdminToken(input);
    showToast(input.trim() ? 'Admin key saved in this browser.' : 'Admin key cleared.');
  };

  const handlePushLocalToCloud = async () => {
    setMenuOpen(false);
    if (!window.confirm(`Upload all ${entries.length} local exhibits to MongoDB? This replaces the remote archive.`)) {
      return;
    }
    const res = await replaceRemoteEntries(entries);
    if (res.status === 'ok') {
      setSyncStatus('cloud');
      showToast(`Synced ${entries.length} exhibits to MongoDB.`);
    } else {
      handleApiWriteResult(res, 'sync archive');
    }
  };

  const resetFilters = () => setFilters(DEFAULT_FILTERS);

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="topbar">
        <div className="topbar-inner">
          <button
            type="button"
            className="brand"
            onClick={() => {
              setActiveTab('exhibition');
              resetFilters();
            }}
          >
            <div className="brand-mark">M</div>
            <div>
              <div className="brand-title">Museum of OST</div>
              <div className="brand-subtitle">Film Score Archive</div>
            </div>
          </button>

          <nav className="nav-tabs" aria-label="Museum wings">
            <button
              type="button"
              className={`nav-tab ${activeTab === 'exhibition' ? 'active' : ''}`}
              onClick={() => setActiveTab('exhibition')}
            >
              <BookOpen size={14} /> Exhibition
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'composers' ? 'active' : ''}`}
              onClick={() => setActiveTab('composers')}
            >
              <UserRound size={14} /> Composers
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'unannotated' ? 'active' : ''}`}
              onClick={() => setActiveTab('unannotated')}
            >
              <Sparkles size={14} /> Queue
              {unannotatedEntries.length > 0 && (
                <span className="nav-badge">{unannotatedEntries.length}</span>
              )}
            </button>
          </nav>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-spotify btn-sm"
              onClick={() => setImportOpen(true)}
            >
              <Disc3 size={14} /> Import Spotify
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setEditingEntry('new')}
            >
              <Plus size={14} /> Add OST
            </button>

            <div className="menu-wrapper" ref={menuRef}>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setMenuOpen((o) => !o)}
                title="Archive data & settings"
                aria-expanded={menuOpen}
              >
                <MoreVertical size={17} />
              </button>

              {menuOpen && (
                <div className="menu-popover">
                  <div
                    className="menu-item"
                    style={{ cursor: 'default', opacity: 0.85, fontSize: '0.78rem' }}
                  >
                    {syncStatus === 'cloud' ? (
                      <>
                        <Cloud size={14} style={{ color: 'var(--spotify)' }} /> MongoDB Sync Active
                      </>
                    ) : syncStatus === 'connecting' ? (
                      <>
                        <Cloud size={14} /> Connecting to MongoDB…
                      </>
                    ) : syncStatus === 'error' ? (
                      <>
                        <CloudOff size={14} style={{ color: 'var(--danger)' }} /> MongoDB Sync Error
                      </>
                    ) : (
                      <>
                        <CloudOff size={14} /> Local Storage Mode
                      </>
                    )}
                  </div>
                  {(syncStatus === 'cloud' || syncStatus === 'error') && (
                    <>
                      <button
                        type="button"
                        className="menu-item"
                        onClick={() => void handlePushLocalToCloud()}
                      >
                        <Cloud size={15} /> Push Local to MongoDB
                      </button>
                      {(adminProtected || loadAdminToken()) && (
                        <button
                          type="button"
                          className="menu-item"
                          onClick={handleConfigureAdminToken}
                        >
                          <KeyRound size={15} /> Set Admin Key
                        </button>
                      )}
                    </>
                  )}
                  <div className="menu-divider" />
                  <button
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      exportEntriesToJson(entries);
                      setMenuOpen(false);
                      showToast('Exported museum JSON backup');
                    }}
                  >
                    <FileJson size={15} /> Export JSON Backup
                  </button>
                  <button
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      exportEntriesToCsv(entries);
                      setMenuOpen(false);
                      showToast('Exported museum CSV spreadsheet');
                    }}
                  >
                    <FileSpreadsheet size={15} /> Export CSV Catalog
                  </button>
                  <button
                    type="button"
                    className="menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      setImportOpen(true);
                    }}
                  >
                    <Download size={15} /> Restore / Import File
                  </button>
                  <div className="menu-divider" />
                  <button type="button" className="menu-item" onClick={handleRestoreSamples}>
                    <RotateCcw size={15} /> Restore Starter Exhibits
                  </button>
                  <button type="button" className="menu-item danger" onClick={handleClearAll}>
                    <Trash2 size={15} /> Clear Archive
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="main-content">
        {/* Featured Exhibition Hero (on main Exhibition tab when no search/filter is active) */}
        {activeTab === 'exhibition' && spotlightEntry && activeFilterCount === 0 && !filters.search && (
          <section className="hero" aria-label="Featured exhibition">
            <div
              className="hero-ambient"
              style={{
                background: `
                  radial-gradient(ellipse 65% 95% at 15% 40%, hsla(${spotlightEntry.accentHue}, 58%, 38%, 0.24), transparent 62%),
                  radial-gradient(ellipse 50% 80% at 85% 50%, hsla(${(spotlightEntry.accentHue + 32) % 360}, 45%, 24%, 0.25), transparent 65%)
                `,
              }}
            />

            <div className="hero-body">
              <div>
                <div className="hero-eyebrow">
                  <span className="hero-dot" />
                  Curator&apos;s Spotlight · {spotlightEntry.catalogNumber}
                </div>
                <h1 className="hero-title">{spotlightEntry.title}</h1>
                <p className="hero-film">
                  {spotlightEntry.sourceTitle}
                  {spotlightEntry.year ? ` (${spotlightEntry.year})` : ''}
                </p>
                <p className="hero-excerpt">
                  {spotlightEntry.sceneContext ||
                    spotlightEntry.makingOfContext ||
                    'Open this exhibit to listen on Spotify and read its full curatorial notes.'}
                </p>
                <div className="hero-meta-row">
                  <span style={{ color: 'var(--ivory)' }}>{spotlightEntry.composer}</span>
                  <span>{formatDuration(spotlightEntry.durationMs)}</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem' }}>
                    {spotlightEntry.moods.slice(0, 2).map((m) => (
                      <span key={m} className="tag tag-mood">
                        {m}
                      </span>
                    ))}
                    {spotlightEntry.instruments.slice(0, 2).map((inst) => (
                      <span key={inst} className="tag tag-instrument">
                        {inst}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="hero-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setSelectedEntryId(spotlightEntry.id)}
                >
                  Inspect Exhibit &amp; Listen
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setSpotlightIndex((i) => i + 1)}
                  title="Show another featured piece"
                >
                  <Shuffle size={14} /> Next Spotlight
                </button>
              </div>
            </div>

            <div className="hero-stage">
              <div
                className="hero-poster-frame"
                style={{ aspectRatio: '16 / 10', cursor: 'pointer' }}
                onClick={() => setSelectedEntryId(spotlightEntry.id)}
              >
                <ArtworkPoster
                  artworkUrl={spotlightEntry.artworkUrl}
                  sourceTitle={spotlightEntry.sourceTitle}
                  title={spotlightEntry.title}
                  accentHue={spotlightEntry.accentHue}
                />
              </div>
            </div>
          </section>
        )}

        {/* Stats Strip */}
        <section className="stats-strip" aria-label="Archive summary">
          <div className="stat-card">
            <div>
              <div className="stat-label">Exhibits Archived</div>
              <div className="stat-value">{entries.length}</div>
            </div>
            <div className="stat-icon">
              <BookOpen size={16} />
            </div>
          </div>
          <div className="stat-card">
            <div>
              <div className="stat-label">Composers</div>
              <div className="stat-value">{facets.composers.length}</div>
            </div>
            <div className="stat-icon">
              <UserRound size={16} />
            </div>
          </div>
          <div className="stat-card">
            <div>
              <div className="stat-label">Instruments Tagged</div>
              <div className="stat-value">{facets.instruments.length}</div>
            </div>
            <div className="stat-icon">
              <Music size={16} />
            </div>
          </div>
          <div className="stat-card">
            <div>
              <div className="stat-label">Runtime Cataloged</div>
              <div className="stat-value">
                {facets.totalDurationMs > 0
                  ? `${Math.round(facets.totalDurationMs / 60000)}m`
                  : '0m'}
              </div>
            </div>
            <div className="stat-icon">
              <Disc3 size={16} />
            </div>
          </div>
        </section>

        {/* Unannotated Queue Banner */}
        {activeTab === 'unannotated' && (
          <div className="curator-banner">
            <div>
              <h2>Curator&apos;s Annotation Queue</h2>
              <p>
                Freshly imported Spotify tracks missing scene context, making-of notes, moods, or
                instrumentals appear here so you can flesh them out one by one.
              </p>
            </div>
            <button type="button" className="btn btn-spotify btn-sm" onClick={() => setImportOpen(true)}>
              <Disc3 size={14} /> Import More Tracks
            </button>
          </div>
        )}

        {/* Composers Wing */}
        {activeTab === 'composers' ? (
          <ComposersView
            entries={entries}
            onOpen={(entry) => setSelectedEntryId(entry.id)}
            onDelete={handleDeleteEntry}
            onFilterComposer={(composer) => {
              setFilters((prev) => ({ ...prev, composer }));
              setActiveTab('exhibition');
            }}
          />
        ) : (
          <>
            {/* Search / Filter / Sort Bar */}
            <section className="controls-shell" aria-label="Search, sort, and filter controls">
              <div className="controls-row">
                <div className="search-box">
                  <Search size={15} />
                  <input
                    className="search-input"
                    placeholder="Search title, film, composer, scene context, instrument, mood..."
                    value={filters.search}
                    onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
                  />
                  {filters.search && (
                    <button
                      type="button"
                      className="search-clear"
                      onClick={() => setFilters((prev) => ({ ...prev, search: '' }))}
                      aria-label="Clear search"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <select
                  className="select-control"
                  value={filters.sortBy}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, sortBy: e.target.value as SortField }))
                  }
                  aria-label="Sort by"
                >
                  {Object.entries(SORT_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      Sort: {label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={() =>
                    setFilters((prev) => ({
                      ...prev,
                      sortDir: prev.sortDir === 'asc' ? 'desc' : 'asc',
                    }))
                  }
                  title={filters.sortDir === 'asc' ? 'Ascending order' : 'Descending order'}
                >
                  {filters.sortDir === 'asc' ? (
                    <ArrowUpNarrowWide size={16} />
                  ) : (
                    <ArrowDownWideNarrow size={16} />
                  )}
                </button>

                <button
                  type="button"
                  className={`btn btn-sm ${filters.favoritesOnly ? 'btn-primary' : ''}`}
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, favoritesOnly: !prev.favoritesOnly }))
                  }
                  title="Show favorites only"
                >
                  <Heart size={13} fill={filters.favoritesOnly ? 'currentColor' : 'none'} />
                  Favorites
                </button>

                <button
                  type="button"
                  className={`btn btn-sm ${filtersOpen || activeFilterCount > 0 ? '' : ''}`}
                  style={
                    filtersOpen || activeFilterCount > 0
                      ? { borderColor: 'var(--gold)', color: 'var(--gold-bright)' }
                      : undefined
                  }
                  onClick={() => setFiltersOpen((o) => !o)}
                >
                  <SlidersHorizontal size={13} />
                  Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                </button>

                <div className="view-toggle" role="group" aria-label="View mode">
                  <button
                    type="button"
                    className={viewMode === 'gallery' ? 'active' : ''}
                    onClick={() => setViewMode('gallery')}
                    title="Gallery cards"
                  >
                    <LayoutGrid size={15} />
                  </button>
                  <button
                    type="button"
                    className={viewMode === 'index' ? 'active' : ''}
                    onClick={() => setViewMode('index')}
                    title="Catalog index table"
                  >
                    <List size={15} />
                  </button>
                </div>
              </div>

              {filtersOpen && (
                <div className="filter-drawer">
                  <div>
                    <div className="filter-group-title">
                      <span>Moods</span>
                      {filters.moods.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setFilters((p) => ({ ...p, moods: [] }))}
                          style={{ background: 'none', border: 'none', color: 'var(--muted)', fontSize: '0.68rem' }}
                        >
                          clear
                        </button>
                      )}
                    </div>
                    <div className="filter-chips">
                      {facets.moods.map((m) => (
                        <button
                          key={m}
                          type="button"
                          className={`filter-chip ${filters.moods.includes(m) ? 'selected' : ''}`}
                          onClick={() => toggleFacet('moods', m)}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="filter-group-title">
                      <span>Genres</span>
                      {filters.genres.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setFilters((p) => ({ ...p, genres: [] }))}
                          style={{ background: 'none', border: 'none', color: 'var(--muted)', fontSize: '0.68rem' }}
                        >
                          clear
                        </button>
                      )}
                    </div>
                    <div className="filter-chips">
                      {facets.genres.map((g) => (
                        <button
                          key={g}
                          type="button"
                          className={`filter-chip ${filters.genres.includes(g) ? 'selected' : ''}`}
                          onClick={() => toggleFacet('genres', g)}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="filter-group-title">
                      <span>Instrumentals</span>
                      {filters.instruments.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setFilters((p) => ({ ...p, instruments: [] }))}
                          style={{ background: 'none', border: 'none', color: 'var(--muted)', fontSize: '0.68rem' }}
                        >
                          clear
                        </button>
                      )}
                    </div>
                    <div className="filter-chips">
                      {facets.instruments.map((inst) => (
                        <button
                          key={inst}
                          type="button"
                          className={`filter-chip ${filters.instruments.includes(inst) ? 'selected' : ''}`}
                          onClick={() => toggleFacet('instruments', inst)}
                        >
                          {inst}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <select
                      className="select-control"
                      value={filters.composer}
                      onChange={(e) => setFilters((p) => ({ ...p, composer: e.target.value }))}
                    >
                      <option value="">All Composers</option>
                      {facets.composers.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>

                    <select
                      className="select-control"
                      value={filters.mediaType}
                      onChange={(e) =>
                        setFilters((p) => ({ ...p, mediaType: e.target.value as MediaType | '' }))
                      }
                    >
                      <option value="">All Media Types</option>
                      <option value="Film">Film</option>
                      <option value="Series">Series</option>
                      <option value="Anime">Anime</option>
                      <option value="Game">Game</option>
                      <option value="Other">Other</option>
                    </select>

                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        fontSize: '0.8rem',
                        color: 'var(--stone)',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={filters.needsContextOnly}
                        onChange={(e) =>
                          setFilters((p) => ({ ...p, needsContextOnly: e.target.checked }))
                        }
                        style={{ accentColor: 'var(--gold)' }}
                      />
                      Needs context notes only
                    </label>
                  </div>
                </div>
              )}

              {(activeFilterCount > 0 || filters.search) && (
                <div className="active-filters-bar">
                  <span>Active:</span>
                  {filters.composer && (
                    <span className="active-pill">
                      Composer: {filters.composer}
                      <button
                        type="button"
                        onClick={() => setFilters((p) => ({ ...p, composer: '' }))}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  )}
                  {filters.mediaType && (
                    <span className="active-pill">
                      {filters.mediaType}
                      <button
                        type="button"
                        onClick={() => setFilters((p) => ({ ...p, mediaType: '' }))}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  )}
                  {filters.moods.map((m) => (
                    <span key={m} className="active-pill">
                      {m}
                      <button type="button" onClick={() => toggleFacet('moods', m)}>
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                  {filters.genres.map((g) => (
                    <span key={g} className="active-pill">
                      {g}
                      <button type="button" onClick={() => toggleFacet('genres', g)}>
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                  {filters.instruments.map((inst) => (
                    <span key={inst} className="active-pill">
                      {inst}
                      <button type="button" onClick={() => toggleFacet('instruments', inst)}>
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                  {filters.favoritesOnly && (
                    <span className="active-pill">
                      Favorites
                      <button
                        type="button"
                        onClick={() => setFilters((p) => ({ ...p, favoritesOnly: false }))}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  )}
                  {filters.needsContextOnly && (
                    <span className="active-pill">
                      Needs Context
                      <button
                        type="button"
                        onClick={() => setFilters((p) => ({ ...p, needsContextOnly: false }))}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={resetFilters}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--gold)',
                      fontSize: '0.75rem',
                      marginLeft: '0.25rem',
                      textDecoration: 'underline',
                    }}
                  >
                    Reset all
                  </button>
                </div>
              )}
            </section>

            <div className="results-bar">
              <div className="results-count">
                Showing <strong>{filteredEntries.length}</strong> of{' '}
                <strong>{activeTab === 'unannotated' ? unannotatedEntries.length : entries.length}</strong>{' '}
                {filteredEntries.length === 1 ? 'exhibit' : 'exhibits'}
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem' }}>
                SORTED BY {SORT_LABELS[filters.sortBy].toUpperCase()} ({filters.sortDir.toUpperCase()})
              </div>
            </div>

            {filteredEntries.length === 0 ? (
              <div className="empty-state">
                <Music size={34} style={{ color: 'var(--gold)', opacity: 0.75 }} />
                <h3>
                  {activeTab === 'unannotated' && unannotatedEntries.length === 0
                    ? 'Every exhibit is fully curated'
                    : 'No soundtracks match this view'}
                </h3>
                <p>
                  {activeTab === 'unannotated' && unannotatedEntries.length === 0
                    ? 'All archived pieces include scene context, making-of notes, moods, and instrumentals. Import a Spotify playlist to queue more!'
                    : 'Try clearing a filter, broadening your search, or importing a new track from Spotify.'}
                </p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                  {(activeFilterCount > 0 || filters.search) && (
                    <button type="button" className="btn" onClick={resetFilters}>
                      Clear Filters
                    </button>
                  )}
                  <button type="button" className="btn btn-spotify" onClick={() => setImportOpen(true)}>
                    <Disc3 size={14} /> Import Spotify Playlist
                  </button>
                  <button type="button" className="btn btn-primary" onClick={() => setEditingEntry('new')}>
                    <Plus size={14} /> Add Exhibit
                  </button>
                </div>
              </div>
            ) : viewMode === 'gallery' ? (
              <div className="gallery-grid">
                {filteredEntries.map((entry) => (
                  <ExhibitCard
                    key={entry.id}
                    entry={entry}
                    onOpen={(e) => setSelectedEntryId(e.id)}
                    onEdit={(e) => setEditingEntry(e)}
                    onDelete={handleDeleteEntry}
                    onToggleFavorite={handleToggleFavorite}
                    onFilterTag={handleFilterTagFromCard}
                  />
                ))}
              </div>
            ) : (
              <ArchiveIndexTable
                entries={filteredEntries}
                sortBy={filters.sortBy}
                sortDir={filters.sortDir}
                onSort={handleTableSort}
                onOpen={(e) => setSelectedEntryId(e.id)}
                onDelete={handleDeleteEntry}
                onToggleFavorite={handleToggleFavorite}
              />
            )}
          </>
        )}
      </main>

      <footer className="site-footer">
        MUSEUM OF OST · STORED LOCALLY IN YOUR BROWSER · EXPORT JSON ANYTIME FOR PERMANENT ARCHIVING
      </footer>

      {/* Detail Modal */}
      {selectedEntry && (
        <ExhibitDetailModal
          entry={selectedEntry}
          onClose={() => setSelectedEntryId(null)}
          onEdit={(e) => {
            setSelectedEntryId(null);
            setEditingEntry(e);
          }}
          onDelete={handleDeleteEntry}
          onToggleFavorite={handleToggleFavorite}
          onFilterTag={handleFilterTagFromCard}
          onNavigatePrev={
            selectedIndexInFiltered > 0
              ? () => setSelectedEntryId(filteredEntries[selectedIndexInFiltered - 1].id)
              : undefined
          }
          onNavigateNext={
            selectedIndexInFiltered >= 0 && selectedIndexInFiltered < filteredEntries.length - 1
              ? () => setSelectedEntryId(filteredEntries[selectedIndexInFiltered + 1].id)
              : undefined
          }
        />
      )}

      {/* Editor Modal */}
      {editingEntry !== null && (
        <ExhibitEditorModal
          existingEntry={editingEntry === 'new' ? null : editingEntry}
          allEntries={entries}
          onClose={() => setEditingEntry(null)}
          onSave={handleSaveEntry}
          onDelete={handleDeleteEntry}
        />
      )}

      {/* Spotify Import Hub */}
      {importOpen && (
        <ImportModal
          existingEntries={entries}
          spotifyAuth={spotifyAuth}
          onUpdateSpotifyAuth={setSpotifyAuth}
          onImportEntries={handleImportEntries}
          onReplaceAllEntries={handleReplaceAllEntries}
          onClose={() => setImportOpen(false)}
        />
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <Sparkles size={14} />
          <span>{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              className="toast-undo-btn"
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
