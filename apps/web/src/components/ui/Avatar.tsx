import { useState } from 'react';
import { AVATAR_PRESETS } from '@squadchoice/shared';
import './Avatar.css';

type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';

interface AvatarProps {
  name: string;
  avatarUrl?: string | null;
  size?: AvatarSize;
  className?: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function resolveBackground(name: string, avatarUrl?: string | null): string {
  if (avatarUrl?.startsWith('preset:')) {
    const presetId = avatarUrl.slice('preset:'.length);
    const match = AVATAR_PRESETS.find((preset) => preset.id === presetId);
    if (match) return match.color;
  }

  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  const preset = AVATAR_PRESETS[hash % AVATAR_PRESETS.length];
  return preset.color;
}

export function Avatar({ name, avatarUrl, size = 'md', className = '' }: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const isImageUrl =
    Boolean(avatarUrl) &&
    !avatarUrl!.startsWith('preset:') &&
    !imgFailed;

  const classes = ['sc-avatar', `sc-avatar--${size}`, className].filter(Boolean).join(' ');
  const backgroundColor = resolveBackground(name, avatarUrl);

  return (
    <span
      className={classes}
      style={isImageUrl ? undefined : { backgroundColor }}
      title={name}
      aria-label={name}
    >
      {isImageUrl ? (
        <img
          src={avatarUrl!}
          alt={name}
          className="sc-avatar__img"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <span aria-hidden="true">{getInitials(name)}</span>
      )}
    </span>
  );
}
