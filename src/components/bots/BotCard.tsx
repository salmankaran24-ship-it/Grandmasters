import React, { useState } from 'react';
import { Crown, Lock } from 'lucide-react';
import type { BotProfile } from '../../types/botTypes';

interface BotAvatarBadgeProps {
  bot: BotProfile;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showCrowns?: boolean;
}

export const BotAvatarBadge: React.FC<BotAvatarBadgeProps> = ({
  bot,
  size = 'md',
  showCrowns = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-10 h-10 text-lg'
      : size === 'lg'
        ? 'w-16 h-16 text-3xl'
        : size === 'xl'
          ? 'w-20 h-20 text-4xl'
          : 'w-12 h-12 text-2xl';

  return (
    <div className="relative shrink-0 inline-flex flex-col items-center">
      <div
        className={`${dims} rounded-xl bg-gradient-to-br ${bot.accentGradient} border border-white/15 flex items-center justify-center overflow-hidden shadow-md relative`}
      >
        {bot.avatarUrl && !imgFailed ? (
          <img
            src={bot.avatarUrl}
            alt={bot.name}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span className="leading-none select-none drop-shadow" aria-hidden="true">
            {bot.icon}
          </span>
        )}
        {bot.isLocked && (
          <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
            <Lock className="w-4 h-4 text-[#F7C631]" />
          </div>
        )}
      </div>

      {showCrowns && (
        <div
          className="mt-1 flex items-center gap-0.5"
          aria-label={`${bot.crownsEarned} of 3 crowns earned`}
        >
          {[1, 2, 3].map((idx) => {
            const filled = bot.crownsEarned >= idx;
            return (
              <Crown
                key={idx}
                className={`w-3 h-3 ${
                  filled
                    ? 'text-[#F7C631] fill-[#F7C631]'
                    : 'text-white/20 fill-white/5'
                }`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

interface BotCardProps {
  bot: BotProfile;
  selected: boolean;
  onSelect: (bot: BotProfile) => void;
  onQuickPlay?: (bot: BotProfile) => void;
}

const TITLE_BADGE_STYLE: Record<string, string> = {
  'World Champion': 'bg-[#F7C631] text-[#262421]',
  GM: 'bg-[#CA3431] text-white',
  WGM: 'bg-[#CA3431] text-white',
  IM: 'bg-[#E07A2F] text-white',
  FM: 'bg-[#81B64C] text-white',
  NM: 'bg-[#5C8BB0] text-white',
};

export const BotCard: React.FC<BotCardProps> = ({
  bot,
  selected,
  onSelect,
  onQuickPlay,
}) => {
  return (
    <button
      type="button"
      onClick={() => onSelect(bot)}
      onDoubleClick={() => onQuickPlay?.(bot)}
      className={`group text-left w-full rounded-xl p-2.5 flex items-start gap-2.5 border transition-all cursor-pointer ${
        selected
          ? 'bg-[#3F3C37] border-[#81B64C] shadow-[0_0_0_1px_rgba(129,182,76,0.5)]'
          : 'bg-[#2B2926] border-white/6 hover:bg-[#36332F] hover:border-white/15'
      }`}
    >
      <BotAvatarBadge bot={bot} size="md" showCrowns />

      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          {bot.title !== 'none' && (
            <span
              className={`px-1 py-0.2 rounded-[3px] text-[9px] font-extrabold leading-tight shrink-0 ${
                TITLE_BADGE_STYLE[bot.title] ?? 'bg-[#4B4944] text-white'
              }`}
            >
              {bot.title === 'World Champion' ? 'WC' : bot.title}
            </span>
          )}
          <span className="text-[13px] font-bold text-white truncate">
            {bot.name}
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] tabular-nums">
          <span className="font-mono font-bold text-[#BABABA]">
            {bot.configurableElo ? `${bot.rating}*` : bot.rating}
          </span>
          <span className="px-1 rounded-[3px] bg-[#21201D] text-[9px] font-mono font-semibold text-[#9E9B95]">
            {bot.flag}
          </span>
          {bot.isAdaptive && (
            <span className="text-[9px] font-bold text-[#81B64C] uppercase tracking-wide">
              Live
            </span>
          )}
        </div>

        <div className="text-[10px] text-[#9E9B95] capitalize truncate">
          {bot.playingStyle.replace('-', ' ')}
        </div>
      </div>
    </button>
  );
};
