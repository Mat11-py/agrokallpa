type Props = { className?: string };

/** Ilustraciones simples por cultivo (sin fotos). */
export function CropArtPapa({ className = "h-16 w-16" }: Props) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <ellipse cx="32" cy="36" rx="18" ry="14" fill="#C4A35A" />
      <ellipse cx="32" cy="36" rx="14" ry="10" fill="#D4B56A" />
      <circle cx="24" cy="32" r="1.6" fill="#8A6B2E" />
      <circle cx="30" cy="40" r="1.4" fill="#8A6B2E" />
      <circle cx="38" cy="34" r="1.5" fill="#8A6B2E" />
      <path d="M28 22c2-6 8-8 12-6" stroke="#00540C" strokeWidth="2" fill="none" strokeLinecap="round" />
      <ellipse cx="40" cy="14" rx="5" ry="3" fill="#78C000" transform="rotate(-20 40 14)" />
    </svg>
  );
}

export function CropArtFlor({ className = "h-16 w-16" }: Props) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <path d="M32 28v22" stroke="#00540C" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M32 42c-6 2-8 8-6 10M32 38c6 3 9 8 7 11" stroke="#78C000" strokeWidth="2" fill="none" strokeLinecap="round" />
      {[0, 60, 120, 180, 240, 300].map((deg) => (
        <ellipse
          key={deg}
          cx="32"
          cy="22"
          rx="6"
          ry="10"
          fill="#F4A4B8"
          transform={`rotate(${deg} 32 22)`}
        />
      ))}
      <circle cx="32" cy="22" r="5" fill="#F2C14E" />
    </svg>
  );
}

export function CropArtPalta({ className = "h-16 w-16" }: Props) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <path
        d="M32 10c-9 0-16 12-16 24 0 10 7 18 16 18s16-8 16-18c0-12-7-24-16-24Z"
        fill="#5B8C3E"
      />
      <path
        d="M32 16c-6.5 0-12 9-12 18 0 7.5 5 13.5 12 13.5S44 41.5 44 34c0-9-5.5-18-12-18Z"
        fill="#78C000"
      />
      <ellipse cx="32" cy="36" rx="7" ry="8" fill="#6B4226" />
      <ellipse cx="30" cy="34" rx="2" ry="2.5" fill="#8A5A32" opacity="0.5" />
    </svg>
  );
}

export function cropArtFor(id: string) {
  if (id === "flores") return CropArtFlor;
  if (id === "palta") return CropArtPalta;
  return CropArtPapa;
}
