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

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\([^)]*(?:remaster|deluxe|bonus|version|edit|mono|stereo|live|feat\.?)[^)]*\)/gi, '')
    .replace(/\[[^\]]*(?:remaster|deluxe|bonus|version|edit|mono|stereo|live|feat\.?)[^\]]*\]/gi, '')
    .replace(/\s*-\s*(?:remastered|\d{4}\s*remaster|single version|radio edit|album version).*$/gi, '')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreCandidate(track: SpotifyTrackSearchResult, candidate: ITunesResult): number {
  if (!candidate.previewUrl) return -1;

  const targetTitle = normalizeText(track.title);
  const candTitle = normalizeText(candidate.trackName ?? '');
  const primaryArtist = normalizeText(track.composer.split(',')[0] ?? '');
  const candArtist = normalizeText(candidate.artistName ?? '');
  const targetAlbum = normalizeText(track.album);
  const candAlbum = normalizeText(candidate.collectionName ?? '');

  let score = 0;

  if (targetTitle && candTitle) {
    if (candTitle === targetTitle) {
      score += 6;
    } else if (candTitle.includes(targetTitle) || targetTitle.includes(candTitle)) {
      score += 3;
    }
  }

  if (primaryArtist && candArtist) {
    if (candArtist === primaryArtist) {
      score += 5;
    } else if (candArtist.includes(primaryArtist) || primaryArtist.includes(candArtist)) {
      score += 3;
    }
  }

  if (targetAlbum && candAlbum) {
    if (candAlbum === targetAlbum) {
      score += 2;
    } else if (candAlbum.includes(targetAlbum) || targetAlbum.includes(candAlbum)) {
      score += 1;
    }
  }

  if (track.durationMs && candidate.trackTimeMillis) {
    const diffMs = Math.abs(track.durationMs - candidate.trackTimeMillis);
    if (diffMs <= 5_000) score += 2;
    else if (diffMs <= 15_000) score += 1;
  }

  return score;
}

/**
 * Resolves a direct audio preview URL for instant 1-click playback.
 * Uses Spotify's `preview_url` when available, otherwise falls back to Apple's
 * public CORS-enabled iTunes Search API for a 30-second AAC preview clip.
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
      const primaryArtist = track.composer.split(',')[0]?.trim() ?? '';
      const term = `${track.title} ${primaryArtist}`.trim();
      if (!term) return null;

      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=6`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = (await res.json()) as { results?: ITunesResult[] };
      const candidates = data.results ?? [];

      let bestUrl: string | null = null;
      let bestScore = 0;

      for (const cand of candidates) {
        const score = scoreCandidate(track, cand);
        if (score > bestScore && cand.previewUrl) {
          bestScore = score;
          bestUrl = cand.previewUrl;
        }
      }

      // Require reasonable title/artist match to avoid playing the wrong song
      const resolved = bestScore >= 5 ? bestUrl : null;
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
 * direct audio preview URL is found.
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
        if (audio.duration > 0 && Number.isFinite(audio.duration)) {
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
        activeIdRef.current = null;
        setPlayingTrackId(null);
        setLoadingTrackId(null);
        setProgress(0);
        if (failedId) {
          setFallbackEmbedId(failedId);
        }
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
      // Clicking the active track pauses/stops it immediately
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

      // Pause any currently playing track
      const audio = getAudio();
      audio.pause();

      // Synchronous path when URL is already cached/prefetched: instant audio on click!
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

      // Explicitly cached as unavailable: open Spotify embed fallback immediately
      if (knownUrl === null) {
        activeIdRef.current = null;
        setPlayingTrackId(null);
        setLoadingTrackId(null);
        setFallbackEmbedId(track.id);
        return;
      }

      // Not resolved yet: look it up now, then play (or fall back to Spotify embed)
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

    // Gentle staggered prefetch so we don't burst requests on large result sets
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
