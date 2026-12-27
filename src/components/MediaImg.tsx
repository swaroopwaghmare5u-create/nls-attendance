import React, { useEffect, useState } from 'react';
import { getMediaBlob } from '../lib/db';
import { safeUrl } from '../lib/security';

export function MediaImg({
  src,
  alt = '',
  className = '',
  onClick,
}: {
  src?: string;
  alt?: string;
  className?: string;
  onClick?: (e: React.MouseEvent<HTMLImageElement>) => void;
}) {
  const safeSrc = safeUrl(src);
  const [resolved, setResolved] = useState<string | undefined>(
    safeSrc && !safeSrc.startsWith('idb:') ? safeSrc : undefined
  );
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    setLoaded(false);
    if (!safeSrc) {
      setResolved(undefined);
      return;
    }
    if (!safeSrc.startsWith('idb:')) {
      setResolved(safeSrc);
      return;
    }
    getMediaBlob(safeSrc).then((url) => {
      if (active) setResolved(safeUrl(url));
    });
    return () => {
      active = false;
    };
  }, [safeSrc]);

  if (!safeSrc) return null;
  if (!resolved) {
    return <div className={`nls-skeleton ${className}`} aria-hidden="true" />;
  }
  return (
    <img
      src={resolved}
      alt={alt}
      className={`${className} ${loaded ? 'opacity-100' : 'opacity-85 nls-skeleton'} transition-opacity duration-200`}
      onClick={onClick}
      onLoad={() => setLoaded(true)}
      loading="lazy"
      decoding="async"
    />
  );
}
