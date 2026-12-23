import React, { useState } from 'react';
import type { ArchetypeId } from '../engine/aiEngine';

interface BotAvatarProps {
  name: string;
  avatarUrl?: string;
  archetype: ArchetypeId;
  initials: string;
  size?: 'sm' | 'md' | 'lg';
}

const ARCHETYPE_BG: Record<ArchetypeId, string> = {
  tactician: 'from-amber-700 via-stone-800 to-slate-900',
  strategist: 'from-emerald-800 via-slate-800 to-slate-900',
  attacker: 'from-rose-800 via-stone-800 to-slate-900',
  grinder: 'from-slate-600 via-slate-800 to-slate-950',
  club: 'from-violet-800 via-slate-800 to-slate-900',
};

export const BotAvatar: React.FC<BotAvatarProps> = ({
  name,
  avatarUrl,
  archetype,
  initials,
  size = 'md',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-10 h-10 text-xs'
      : size === 'lg'
        ? 'w-16 h-16 text-lg'
        : 'w-12 h-12 text-sm';

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${dims} rounded-lg object-cover shrink-0 border border-slate-200 dark:border-white/10`}
      />
    );
  }

  return (
    <div
      className={`${dims} rounded-lg bg-gradient-to-br ${ARCHETYPE_BG[archetype]} flex items-center justify-center shrink-0 border border-white/15 font-serif font-semibold text-white/95 tracking-tight`}
      aria-label={name}
    >
      {initials}
    </div>
  );
};
