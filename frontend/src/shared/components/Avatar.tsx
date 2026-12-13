import React, { useState } from 'react';

export type AvatarSize = 'sm' | 'md' | 'lg';

const AVATAR_TONE_COUNT = 6;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return Array.from(parts[0]).slice(0, 2).join('').toLocaleUpperCase('vi-VN');
  }
  const first = Array.from(parts[0])[0] ?? '';
  const last = Array.from(parts[parts.length - 1])[0] ?? '';
  return `${first}${last}`.toLocaleUpperCase('vi-VN');
}

function getAvatarToneIndex(name: string): number {
  const normalized = name.trim().toLocaleLowerCase('vi-VN');
  if (!normalized) {
    return 0;
  }
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % AVATAR_TONE_COUNT;
}

function getSafeImageUrl(url?: string | null): string | null {
  if (typeof url !== 'string') {
    return null;
  }
  const trimmed = url.trim();
  if (!trimmed) {
    return null;
  }
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('https://') ||
    lower.startsWith('http://') ||
    lower.startsWith('/') ||
    lower.startsWith('blob:') ||
    lower.startsWith('data:image/')
  ) {
    return trimmed;
  }
  return null;
}

interface BaseAvatarProps {
  readonly name: string;
  readonly imageUrl?: string | null;
  readonly shape: 'company' | 'user';
  readonly size?: AvatarSize;
  readonly className?: string;
  readonly 'aria-label'?: string;
}

const BaseAvatar: React.FC<BaseAvatarProps> = ({
  name,
  imageUrl,
  shape,
  size = 'md',
  className,
  'aria-label': ariaLabel,
}) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const safeUrl = getSafeImageUrl(imageUrl);
  const showImage = safeUrl !== null && failedUrl !== safeUrl;
  const toneIndex = getAvatarToneIndex(name);
  const initials = getInitials(name);
  const isDecorative = !ariaLabel;

  const rootClassName = [
    'rj-avatar',
    `rj-avatar--${shape}`,
    `rj-avatar--${size}`,
    showImage ? '' : `rj-avatar-tone-${toneIndex}`,
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span
      className={rootClassName}
      aria-hidden={isDecorative && !showImage ? 'true' : undefined}
      role={!showImage && ariaLabel ? 'img' : undefined}
      aria-label={!showImage ? ariaLabel : undefined}
    >
      {showImage ? (
        <img
          src={safeUrl}
          alt={ariaLabel ?? (isDecorative ? '' : name)}
          className="rj-avatar-img"
          onError={() => setFailedUrl(safeUrl)}
        />
      ) : (
        <span className="rj-avatar-initials" aria-hidden="true">
          {initials}
        </span>
      )}
    </span>
  );
};

export interface CompanyAvatarProps {
  readonly name: string;
  readonly logoUrl?: string | null;
  readonly size?: AvatarSize;
  readonly className?: string;
  readonly 'aria-label'?: string;
}

export const CompanyAvatar: React.FC<CompanyAvatarProps> = ({
  name,
  logoUrl,
  size = 'md',
  className,
  'aria-label': ariaLabel,
}) => (
  <BaseAvatar
    name={name}
    imageUrl={logoUrl}
    shape="company"
    size={size}
    className={className}
    aria-label={ariaLabel}
  />
);

export interface UserAvatarProps {
  readonly name: string;
  readonly avatarUrl?: string | null;
  readonly size?: AvatarSize;
  readonly className?: string;
  readonly 'aria-label'?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  name,
  avatarUrl,
  size = 'md',
  className,
  'aria-label': ariaLabel,
}) => (
  <BaseAvatar
    name={name}
    imageUrl={avatarUrl}
    shape="user"
    size={size}
    className={className}
    aria-label={ariaLabel}
  />
);
