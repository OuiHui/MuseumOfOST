import React, { useEffect, useRef, useState } from 'react';
import { buildSpotifyEmbedUrl } from '../utils/spotify';

interface SpotifyEmbedController {
  loadUri: (uri: string) => void;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  destroy: () => void;
  addListener: (event: string, callback: (data?: unknown) => void) => void;
}

interface SpotifyIFrameAPI {
  createController: (
    element: HTMLElement,
    options: { width: string | number; height: string | number; uri: string },
    callback: (controller: SpotifyEmbedController) => void,
  ) => void;
}

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (IFrameAPI: SpotifyIFrameAPI) => void;
  }
}

let apiPromise: Promise<SpotifyIFrameAPI> | null = null;
let cachedApi: SpotifyIFrameAPI | null = null;

function loadSpotifyIframeApi(): Promise<SpotifyIFrameAPI> {
  if (cachedApi) return Promise.resolve(cachedApi);
  if (apiPromise) return apiPromise;

  apiPromise = new Promise<SpotifyIFrameAPI>((resolve, reject) => {
    const prevReady = window.onSpotifyIframeApiReady;
    window.onSpotifyIframeApiReady = (IFrameAPI: SpotifyIFrameAPI) => {
      cachedApi = IFrameAPI;
      prevReady?.(IFrameAPI);
      resolve(IFrameAPI);
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://open.spotify.com/embed/iframe-api/v1"]',
    );
    if (existing) {
      existing.addEventListener('error', () => {
        apiPromise = null;
        reject(new Error('Failed to load Spotify Embed IFrame API.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://open.spotify.com/embed/iframe-api/v1';
    script.async = true;
    script.onerror = () => {
      apiPromise = null;
      reject(new Error('Failed to load Spotify Embed IFrame API.'));
    };
    document.head.appendChild(script);
  });

  return apiPromise;
}

interface SpotifyMiniEmbedProps {
  trackId: string;
  title?: string;
  autoPlay?: boolean;
  height?: number;
}

export const SpotifyMiniEmbed: React.FC<SpotifyMiniEmbedProps> = ({
  trackId,
  title = 'Spotify preview',
  autoPlay = false,
  height = 80,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SpotifyEmbedController | null>(null);
  const isReadyRef = useRef(false);
  const latestTrackRef = useRef(trackId);
  const latestAutoPlayRef = useRef(autoPlay);
  const [useFallback, setUseFallback] = useState(false);

  latestTrackRef.current = trackId;
  latestAutoPlayRef.current = autoPlay;

  // Initialize controller once via Spotify Embed IFrame API
  useEffect(() => {
    let cancelled = false;
    const host = hostRef.current;
    if (!host || !trackId) return;

    const target = document.createElement('div');
    host.innerHTML = '';
    host.appendChild(target);

    loadSpotifyIframeApi()
      .then((IFrameAPI) => {
        if (cancelled || !hostRef.current) return;
        IFrameAPI.createController(
          target,
          {
            width: '100%',
            height,
            uri: `spotify:track:${latestTrackRef.current}`,
          },
          (controller) => {
            if (cancelled) {
              try {
                controller.destroy();
              } catch {
                // ignore
              }
              return;
            }
            controllerRef.current = controller;
            controller.addListener('ready', () => {
              if (cancelled) return;
              isReadyRef.current = true;
              if (latestAutoPlayRef.current) {
                try {
                  controller.play();
                } catch {
                  // Browser autoplay policy may require clicking play inside the embed
                }
              }
            });
          },
        );
      })
      .catch(() => {
        if (!cancelled) setUseFallback(true);
      });

    return () => {
      cancelled = true;
      isReadyRef.current = false;
      const ctrl = controllerRef.current;
      controllerRef.current = null;
      if (ctrl) {
        try {
          ctrl.destroy();
        } catch {
          // ignore
        }
      }
    };
    // Intentionally initialize once per mount; trackId updates use loadUri below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [height]);

  // Swap tracks cleanly using loadUri so playback starts immediately without recreating the iframe
  const initialMountRef = useRef(true);
  useEffect(() => {
    if (initialMountRef.current) {
      initialMountRef.current = false;
      return;
    }
    const ctrl = controllerRef.current;
    if (!ctrl || !trackId) return;
    try {
      ctrl.loadUri(`spotify:track:${trackId}`);
      if (autoPlay && isReadyRef.current) {
        ctrl.play();
      }
    } catch {
      // ignore
    }
  }, [trackId, autoPlay]);

  if (useFallback) {
    return (
      <iframe
        title={title}
        src={buildSpotifyEmbedUrl(trackId)}
        width="100%"
        height={height}
        frameBorder="0"
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        loading="lazy"
        style={{ borderRadius: 10, display: 'block', background: '#121212' }}
      />
    );
  }

  return <div ref={hostRef} className="spotify-embed-host" style={{ minHeight: height }} />;
};
