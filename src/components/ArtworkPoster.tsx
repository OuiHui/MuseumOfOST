import React, { useState } from 'react';

interface ArtworkPosterProps {
  artworkUrl: string;
  sourceTitle: string;
  title: string;
  accentHue: number;
  className?: string;
  showCaption?: boolean;
}

export const ArtworkPoster: React.FC<ArtworkPosterProps> = ({
  artworkUrl,
  sourceTitle,
  title,
  accentHue,
  className = '',
  showCaption = true,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (artworkUrl && !imgFailed) {
    return (
      <img
        src={artworkUrl}
        alt={sourceTitle ? `${title} (${sourceTitle})` : title}
        className={`exhibit-artwork-img ${className}`}
        loading="lazy"
        onError={() => setImgFailed(true)}
      />
    );
  }

  const h1 = accentHue;
  const h2 = (accentHue + 28) % 360;

  return (
    <div
      className={`poster-art ${className}`}
      style={{
        background: `
          radial-gradient(circle at 76% 24%, hsla(${h1}, 58%, 42%, 0.42), transparent 55%),
          radial-gradient(circle at 18% 82%, hsla(${h2}, 48%, 26%, 0.55), transparent 60%),
          linear-gradient(145deg, hsl(${h1}, 22%, 13%) 0%, hsl(${h2}, 18%, 7%) 100%)
        `,
      }}
    >
      {/* Subtle architectural musical staff lines motif */}
      <svg
        className="poster-art-staff"
        viewBox="0 0 280 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {[20, 36, 52, 68, 84].map((y) => (
          <line
            key={y}
            x1="0"
            y1={y}
            x2="280"
            y2={y - 10}
            stroke={`hsl(${h1}, 60%, 72%)`}
            strokeWidth="1"
          />
        ))}
        <circle cx="88" cy="59" r="5.5" fill={`hsl(${h1}, 65%, 76%)`} />
        <line x1="93" y1="59" x2="93" y2="26" stroke={`hsl(${h1}, 65%, 76%)`} strokeWidth="1.4" />
        <circle cx="144" cy="41" r="5.5" fill={`hsl(${h1}, 65%, 76%)`} />
        <line x1="149" y1="41" x2="149" y2="10" stroke={`hsl(${h1}, 65%, 76%)`} strokeWidth="1.4" />
        <circle cx="204" cy="61" r="5.5" fill={`hsl(${h1}, 65%, 76%)`} />
        <line x1="209" y1="61" x2="209" y2="28" stroke={`hsl(${h1}, 65%, 76%)`} strokeWidth="1.4" />
      </svg>

      {showCaption && (
        <div className="poster-art-film">
          {sourceTitle || title}
        </div>
      )}
    </div>
  );
};
