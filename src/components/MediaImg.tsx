import React, { useEffect, useState } from 'react';
import { getMediaBlob } from '../lib/db';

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
  const [resolved, setResolved] = useState<string | undefined>(
    src && !src.startsWith('idb:') ? src : undefined
  );

  useEffect(() => {
    let active = true;
    if (!src) {
      setResolved(undefined);
      return;
    }
    if (!src.startsWith('idb:')) {
      setResolved(src);
      return;
    }
    getMediaBlob(src).then((url) => {
      if (active) setResolved(url);
    });
    return () => {
      active = false;
    };
  }, [src]);

  if (!resolved) return null;
  return <img src={resolved} alt={alt} className={className} onClick={onClick} loading="lazy" />;
}
