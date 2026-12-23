import React from 'react';
import { Sparkles } from 'lucide-react';
import type { BotProfile } from '../../types/botTypes';
import { BotAvatarBadge } from './BotCard';

interface BotChatBubbleProps {
  bot: BotProfile;
  message: string;
  isThinking?: boolean;
  coachTip?: string | null;
  chatEnabled: boolean;
  onRequestHint?: () => void;
}

export const BotChatBubble: React.FC<BotChatBubbleProps> = ({
  bot,
  message,
  isThinking = false,
  coachTip,
  chatEnabled,
}) => {
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-3">
        <BotAvatarBadge bot={bot} size="md" showCrowns />

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-1">
            {bot.title !== 'none' && (
              <span className="px-1.5 py-0.5 rounded-[3px] bg-[#CA3431] text-white text-[9px] font-extrabold leading-none">
                {bot.title === 'World Champion' ? 'WC' : bot.title}
              </span>
            )}
            <span className="text-[13px] font-extrabold text-white truncate">
              {bot.name}
            </span>
            <span className="text-[12px] font-mono text-[#BABABA] tabular-nums">
              ({bot.rating})
            </span>
          </div>

          {chatEnabled ? (
            <div className="relative bg-[#FFFFFF] text-[#262421] rounded-xl rounded-tl-sm px-3.5 py-2.5 text-[12.5px] leading-snug font-medium shadow-md">
              {isThinking ? (
                <span className="inline-flex items-center gap-1.5 text-[#5C5853]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#81B64C] animate-bounce [animation-delay:0ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#81B64C] animate-bounce [animation-delay:120ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#81B64C] animate-bounce [animation-delay:240ms]" />
                  <span className="ml-1 text-[11px] font-semibold">Thinking...</span>
                </span>
              ) : (
                message
              )}
            </div>
          ) : (
            <div className="rounded-xl bg-[#2B2926] border border-white/6 px-3 py-2 text-[11px] text-[#9E9B95] italic">
              Bot chat muted — toggle Bot Chat below to show reactions.
            </div>
          )}
        </div>
      </div>

      {coachTip && (
        <div className="rounded-xl bg-[#2B3B24] border border-[#81B64C]/45 px-3 py-2 flex items-start gap-2 text-[12px] leading-snug text-[#E8F5DB]">
          <Sparkles className="w-4 h-4 text-[#95BB4A] shrink-0 mt-0.5" />
          <span>{coachTip}</span>
        </div>
      )}
    </div>
  );
};
