import React, { useEffect, useState } from 'react';
import { httpClient } from '../../../../shared/api/httpClient';

export interface AuthenticatedImageProps {
  readonly src: string;
  readonly alt: string;
  readonly className?: string;
}

interface ImageLoadState {
  readonly src: string;
  readonly objectUrl: string | null;
  readonly failed: boolean;
}

/**
 * Renders an image served by a protected endpoint. A plain <img> cannot send the Bearer token, so
 * the bytes are fetched through the shared HTTP client and exposed as an object URL.
 */
export const AuthenticatedImage: React.FC<AuthenticatedImageProps> = ({ src, alt, className }) => {
  const [state, setState] = useState<ImageLoadState>({
    src,
    objectUrl: null,
    failed: false,
  });

  useEffect(() => {
    let active = true;
    let created: string | null = null;
    const load = async () => {
      try {
        const blob = await httpClient.requestBlob(src);
        if (!active) {
          return;
        }
        created = URL.createObjectURL(blob.blob);
        setState({ src, objectUrl: created, failed: false });
      } catch {
        if (active) {
          setState({ src, objectUrl: null, failed: true });
        }
      }
    };
    void load();
    return () => {
      active = false;
      if (created) {
        URL.revokeObjectURL(created);
      }
    };
  }, [src]);

  const current = state.src === src ? state : null;

  if (current?.failed) {
    // Stay visible with the same footprint instead of collapsing to an empty frame; HR reading a
    // public profile needs to know the image exists but could not be loaded.
    return (
      <span className="hs-cover-unavailable" role="img" aria-label={`${alt} (không tải được)`}>
        <span aria-hidden>Ảnh không tải được</span>
      </span>
    );
  }
  if (!current?.objectUrl) {
    return <span className="hs-cover-loading rj-skeleton" aria-hidden />;
  }
  return <img src={current.objectUrl} alt={alt} className={className} loading="lazy" />;
};
