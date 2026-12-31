import { useCallback, useEffect, useRef, useState } from 'react';
import type { SpotifyTrackSearchResult } from '../types/ost';

interface ITunesResult {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
}

const previewUrlCache = new Map<string, string | null>();
const inflightLookups = new Map<string, Promise<string | null>>();

const VARIANT_KEYWORDS = [
  'karaoke',
  'tribute',
  'made famous by',
  'cover',
  'instrumental',
  'acoustic',
  'live',
  'remix',
  'sped up',
  'slowed',
  'reverb',
  '8-bit',
  '8 bit',
  'lullaby',
  'piano version',
  'guitar version',
  'orchestral version',
  'music box',
];

const EDITION_NOISE_RE =
  /\s*(?:\([^)]*(?:remaster(?:ed)?|deluxe|bonus|expanded|anniversary|mono|stereo|from\s+["“'].*["”']|feat\.?|ft\.?|with\s+)[^)]*\)|\[[^\]]*(?:remaster(?:ed)?|deluxe|bonus|expanded|anniversary|mono|stereo|from\s+["“'].*["”']|feat\.?|ft\.?|with\s+)[^\]]*\]|-\s*(?:\d{4}\s*)?(?:remaster(?:ed)?|single version|album version|radio edit|bonus track|from\s+["“'].*["”']).*)$/gi;

function normalizeUnicode(raw: string): string {
  return raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripEditionNoise(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(EDITION_NOISE_RE, '')
    .replace(EDITION_NOISE_RE, '')
    .trim();
}

function hasVariantMismatch(targetFull: string, candidateFull: string): boolean {
  const t = targetFull.toLowerCase();
  const c = candidateFull.toLowerCase();
  for (const kw of VARIANT_KEYWORDS) {
    const inTarget = t.includes(kw);
    const inCand = c.includes(kw);
    if (inCand && !inTarget) return true;
  }
  return false;
}

function tokenMatchScore(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 10;

  const tokensA = a.split(' ').filter(Boolean);
  const tokensB = b.split(' ').filter(Boolean);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const setA = new Set(tokensA);
  const setB = new Set(tokensB);

  let intersection = 0;
  for (const tok of setA) {
    if (setB.has(tok)) intersection++;
  }

  const minSize = Math.min(setA.size, setB.size);
  const maxSize = Math.max(setA.size, setB.size);

  // Require full containment of the shorter title AND close word count so
  // e.g. "Time" never matches "Time After Time" or "Good Time".
  if (intersection === minSize && minSize / maxSize >= 0.75) {
    return 5;
  }
  return 0;
}

function scoreArtistMatch(spotifyComposer: string, candArtistRaw: string): number {
  const candArtist = normalizeUnicode(candArtistRaw);
  if (!candArtist) return 0;

  const artists = spotifyComposer
    .split(',')
    .map((a) => normalizeUnicode(a))
    .filter(Boolean);
  if (artists.length === 0) return 0;

  // Exact match on full artist string or primary artist
  const primary = artists[0];
  if (candArtist === primary) return 8;
  if (candArtist === normalizeUnicode(spotifyComposer)) return 8;

  // Candidate contains the full primary artist as whole words (e.g. "Artist & Guest")
  const candTokens = new Set(candArtist.split(' '));
  for (let i = 0; i < artists.length; i++) {
    const a = artists[i];
    const aTokens = a.split(' ').filter(Boolean);
    if (aTokens.length > 0 && aTokens.every((t) => candTokens.has(t))) {
      return i === 0 ? 6 : 4;
    }
  }

  return 0;
}

function scoreCandidate(track: SpotifyTrackSearchResult, candidate: ITunesResult): number {
  if (!candidate.previewUrl || !candidate.trackName || !candidate.artistName) return -1;

  // Reject karaoke / cover / live / remix / instrumental mismatches unless the target is one too
  const targetCombined = `${track.title} ${track.album}`;
  const candCombined = `${candidate.trackName} ${candidate.collectionName ?? ''}`;
  if (hasVariantMismatch(targetCombined, candCombined)) return -1;

  // 1. STRICT title match required
  const targetTitleExact = normalizeUnicode(track.title);
  const candTitleExact = normalizeUnicode(candidate.trackName);
  const targetTitleClean = normalizeUnicode(stripEditionNoise(track.title));
  const candTitleClean = normalizeUnicode(stripEditionNoise(candidate.trackName));

  let titleScore = 0;
  if (targetTitleExact && candTitleExact && targetTitleExact === candTitleExact) {
    titleScore = 10;
  } else if (targetTitleClean && candTitleClean && targetTitleClean === candTitleClean) {
    titleScore = 8;
  } else {
    titleScore = Math.max(
      tokenMatchScore(targetTitleExact, candTitleExact),
      tokenMatchScore(targetTitleClean, candTitleClean),
    );
  }
  if (titleScore === 0) return -1;

  // 2. STRICT artist match required
  const artistScore = scoreArtistMatch(track.composer, candidate.artistName);
  if (artistScore === 0) return -1;

  // 3. Duration sanity check (reject dramatically different recordings/edits)
  let durationBonus = 0;
  if (track.durationMs && candidate.trackTimeMillis) {
    const diffMs = Math.abs(track.durationMs - candidate.trackTimeMillis);
    if (diffMs > 25_000) return -1;
    if (diffMs <= 3_000) durationBonus = 4;
    else if (diffMs <= 8_000) durationBonus = 2;
  }

  // 4. Album tie-breaker (only applied after title + artist + duration passed)
  let albumBonus = 0;
  const targetAlbumExact = normalizeUnicode(track.album);
  const candAlbumExact = normalizeUnicode(candidate.collectionName ?? '');
  const targetAlbumClean = normalizeUnicode(stripEditionNoise(track.album));
  const candAlbumClean = normalizeUnicode(stripEditionNoise(candidate.collectionName ?? ''));
  if (targetAlbumExact && candAlbumExact && targetAlbumExact === candAlbumExact) {
    albumBonus = 3;
  } else if (targetAlbumClean && candAlbumClean && targetAlbumClean === candAlbumClean) {
    albumBonus = 2;
  }

  return titleScore + artistScore + durationBonus + albumBonus;
}

/**
 * Resolves a direct audio preview URL for instant 1-click playback.
 * Uses Spotify's `preview_url` when available, otherwise falls back to Apple's
 * public CORS-enabled iTunes Search API with strict title/artist/duration matching.
 * Returns null if no high-confidence match exists (caller falls back to Spotify's embed).
 */
export async function resolveTrackPreviewUrl(
  track: SpotifyTrackSearchResult,
): Promise<string | null> {
  if (track.previewUrl) {
    previewUrlCache.set(track.id, track.previewUrl);
    return track.previewUrl;
  }

  if (previewUrlCache.has(track.id)) {
    return previewUrlCache.get(track.id) ?? null;
  }

  const inflight = inflightLookups.get(track.id);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const cleanTitle = stripEditionNoise(track.title) || track.title;
      const primaryArtist = track.composer.split(',')[0]?.trim() ?? '';
      const term = `${cleanTitle} ${primaryArtist}`.trim();
      if (!term) return null;

      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=10`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = (await res.json()) as { results?: ITunesResult[] };
      const candidates = data.results ?? [];

      let bestUrl: string | null = null;
      let bestScore = -1;

      for (const cand of candidates) {
        const score = scoreCandidate(track, cand);
        if (score > bestScore && cand.previewUrl) {
          bestScore = score;
          bestUrl = cand.previewUrl;
        }
      }

      // Both title (>= 5) and artist (>= 4) are mandatory, so minimum valid score is 9
      const resolved = bestScore >= 9 ? bestUrl : null;
      previewUrlCache.set(track.id, resolved);
      return resolved;
    } catch {
      return null;
    } finally {
      inflightLookups.delete(track.id);
    }
  })();

  inflightLookups.set(track.id, promise);
  return promise;
}

export function getCachedPreviewUrl(trackId: string): string | null | undefined {
  return previewUrlCache.get(trackId);
}

/**
 * Manages a single shared HTMLAudioElement for instant 1-click album cover previews
 * across Spotify search results. Falls back to Spotify's embed player only if no
 * direct audio preview URL matches strictly.
 */
export function useTrackAudioPreview(results: SpotifyTrackSearchResult[]) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const requestSeqRef = useRef(0);

  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const [loadingTrackId, setLoadingTrackId] = useState<string | null>(null);
  const [fallbackEmbedId, setFallbackEmbedId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  const getAudio = () => {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.volume = 0.85;
      audio.addEventListener('timeupdate', () => {
        if (activeIdRef.current && audio.duration > 0 && Number.isFinite(audio.duration)) {
          setProgress(Math.min(1, audio.currentTime / audio.duration));
        }
      });
      audio.addEventListener('ended', () => {
        activeIdRef.current = null;
        setPlayingTrackId(null);
        setProgress(0);
      });
      audio.addEventListener('error', () => {
        const failedId = activeIdRef.current;
        if (!failedId) return;
        activeIdRef.current = null;
        setPlayingTrackId(null);
        setLoadingTrackId(null);
        setProgress(0);
        setFallbackEmbedId(failedId);
      });
      audioRef.current = audio;
    }
    return audioRef.current;
  };

  const stop = useCallback(() => {
    requestSeqRef.current++;
    activeIdRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingTrackId(null);
    setLoadingTrackId(null);
    setFallbackEmbedId(null);
    setProgress(0);
  }, []);

  const toggleTrack = useCallback(
    async (track: SpotifyTrackSearchResult) => {
      if (
        playingTrackId === track.id ||
        loadingTrackId === track.id ||
        fallbackEmbedId === track.id
      ) {
        stop();
        return;
      }

      const seq = ++requestSeqRef.current;
      setFallbackEmbedId(null);
      setProgress(0);

      const audio = getAudio();
      audio.pause();

      const knownUrl = track.previewUrl ?? previewUrlCache.get(track.id);
      if (knownUrl) {
        activeIdRef.current = track.id;
        setLoadingTrackId(null);
        setPlayingTrackId(track.id);
        audio.src = knownUrl;
        audio.currentTime = 0;
        audio.play().catch(() => {
          if (requestSeqRef.current !== seq) return;
          activeIdRef.current = null;
          setPlayingTrackId(null);
          setFallbackEmbedId(track.id);
        });
        return;
      }

      if (knownUrl === null) {
        activeIdRef.current = null;
        setPlayingTrackId(null);
        setLoadingTrackId(null);
        setFallbackEmbedId(track.id);
        return;
      }

      activeIdRef.current = track.id;
      setLoadingTrackId(track.id);
      const url = await resolveTrackPreviewUrl(track);
      if (requestSeqRef.current !== seq) return;

      if (!url) {
        activeIdRef.current = null;
        setLoadingTrackId(null);
        setPlayingTrackId(null);
        setFallbackEmbedId(track.id);
        return;
      }

      audio.src = url;
      audio.currentTime = 0;
      audio
        .play()
        .then(() => {
          if (requestSeqRef.current !== seq) {
            audio.pause();
            return;
          }
          setLoadingTrackId(null);
          setPlayingTrackId(track.id);
        })
        .catch(() => {
          if (requestSeqRef.current !== seq) return;
          activeIdRef.current = null;
          setLoadingTrackId(null);
          setPlayingTrackId(null);
          setFallbackEmbedId(track.id);
        });
    },
    [playingTrackId, loadingTrackId, fallbackEmbedId, stop],
  );

  // Prefetch preview URLs in background once search results appear so cover clicks are instant
  useEffect(() => {
    if (results.length === 0) return;
    let cancelled = false;
    const toPrefetch = results.filter(
      (t) => !t.previewUrl && !previewUrlCache.has(t.id),
    );
    if (toPrefetch.length === 0) return;

    const timers: number[] = [];
    toPrefetch.slice(0, 10).forEach((track, idx) => {
      const id = window.setTimeout(() => {
        if (!cancelled) void resolveTrackPreviewUrl(track);
      }, idx * 80);
      timers.push(id);
    });

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [results]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      activeIdRef.current = null;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
        audioRef.current = null;
      }
    };
  }, []);

  return {
    playingTrackId,
    loadingTrackId,
    fallbackEmbedId,
    progress,
    toggleTrack,
    stop,
  };
}
