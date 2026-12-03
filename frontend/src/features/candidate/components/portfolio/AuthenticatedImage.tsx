import React, { useEffect, useState } from 'react';
import { httpClient } from '../../../../shared/api/httpClient';

export interface AuthenticatedImageProps {
  readonly src: string;
  readonly alt: string;
}

/**
 * Renders an image served by a protected endpoint. A plain <img> cannot send the Bearer token, so
 * the bytes are fetched through the shared HTTP client and exposed as an object URL.
 */
export const AuthenticatedImage: React.FC<AuthenticatedImageProps> = ({ src, alt }) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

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
        setObjectUrl(created);
      } catch {
        if (active) {
          setFailed(true);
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

  if (failed) {
    // Stay visible with the same footprint instead of collapsing to an empty frame; HR reading a
    // public profile needs to know the image exists but could not be loaded.
    return (
      <span className="hs03-cover-unavailable" role="img" aria-label={`${alt} (không tải được)`}>
        <span aria-hidden>Ảnh không tải được</span>
      </span>
    );
  }
  if (!objectUrl) {
    return <span className="hs03-cover-loading" aria-hidden />;
  }
  return <img src={objectUrl} alt={alt} loading="lazy" />;
};
