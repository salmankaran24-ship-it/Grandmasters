import React from 'react';
import {
  Activity,
  AlertTriangle,
  Crown,
  Lightbulb,
  MessageSquare,
  RotateCcw,
  Sparkles,
  Terminal,
  TrendingUp,
} from 'lucide-react';
import {
  type AssistanceToggles,
  type BotPlayMode,
  MODE_PRESETS,
} from '../../types/botTypes';

interface AssistanceToolbarProps {
  mode: BotPlayMode;
  assistance: AssistanceToggles;
  hintsUsed: number;
  undosUsed: number;
  crownPotential: 1 | 2 | 3;
  canHint: boolean;
  canUndo: boolean;
  onToggleAid: (key: keyof AssistanceToggles) => void;
  onHint: () => void;
  onUndo: () => void;
}

const AID_ITEMS: Array<{
  key: keyof AssistanceToggles;
  label: string;
  Icon: React.FC<{ className?: string }>;
  activeClass: string;
}> = [
  { key: 'botChat', label: 'Bot Chat', Icon: MessageSquare, activeClass: 'border-[#81B64C] bg-[#81B64C]/18 text-[#C8EA9D]' },
  { key: 'evalBar', label: 'Post-Game Eval', Icon: Activity, activeClass: 'border-[#81B64C] bg-[#81B64C]/18 text-[#C8EA9D]' },
  { key: 'threatArrows', label: 'Threats', Icon: AlertTriangle, activeClass: 'border-[#CA3431] bg-[#CA3431]/20 text-[#FFD0CE]' },
  { key: 'suggestionArrows', label: 'Best Arrow', Icon: TrendingUp, activeClass: 'border-[#81B64C] bg-[#81B64C]/22 text-[#C8EA9D]' },
  { key: 'moveFeedback', label: 'Feedback', Icon: Sparkles, activeClass: 'border-[#F7C631] bg-[#F7C631]/18 text-[#FFE89C]' },
  { key: 'engineLines', label: 'PV Lines', Icon: Terminal, activeClass: 'border-[#4EC5F1] bg-[#4EC5F1]/18 text-[#C4EEFF]' },
];

export const AssistanceToolbar: React.FC<AssistanceToolbarProps> = ({
  mode,
  assistance,
  hintsUsed,
  undosUsed,
  crownPotential,
  canHint,
  canUndo,
  onToggleAid,
  onHint,
  onUndo,
}) => {
  const preset = MODE_PRESETS[mode];
  const hintsRemaining =
    preset.hintLimit === null ? null : Math.max(0, preset.hintLimit - hintsUsed);
  const undosRemaining =
    preset.undoLimit === null ? null : Math.max(0, preset.undoLimit - undosUsed);

  return (
    <div className="rounded-xl bg-[#21201D] border border-white/6 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#BABABA]">
          <span>{preset.label} Mode</span>
        </div>
        <div
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#302E2B] border border-white/8 text-[11px] font-bold text-[#F7C631]"
          title="Crowns awarded if you win with current settings and aid usage"
        >
          {[1, 2, 3].map((i) => (
            <Crown
              key={i}
              className={`w-3 h-3 ${
                crownPotential >= i
                  ? 'text-[#F7C631] fill-[#F7C631]'
                  : 'text-white/20 fill-white/5'
              }`}
            />
          ))}
          <span className="ml-0.5 tabular-nums">{crownPotential}</span>
        </div>
      </div>

      {/* Primary Action Buttons: Hint & Takeback (Undo) */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={!canHint || hintsRemaining === 0}
          onClick={onHint}
          className="h-9 px-3 rounded-lg bg-[#3B3935] hover:bg-[#494641] disabled:opacity-35 disabled:cursor-not-allowed border border-white/6 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <Lightbulb className="w-3.5 h-3.5 text-[#F7C631]" />
          <span>Hint</span>
          <span className="font-mono text-[10px] text-[#BABABA]">
            {hintsRemaining === null ? `(${hintsUsed})` : `(${hintsRemaining})`}
          </span>
        </button>

        <button
          type="button"
          disabled={!canUndo || undosRemaining === 0}
          onClick={onUndo}
          className="h-9 px-3 rounded-lg bg-[#3B3935] hover:bg-[#494641] disabled:opacity-35 disabled:cursor-not-allowed border border-white/6 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#87BFFF]" />
          <span>Takeback</span>
          <span className="font-mono text-[10px] text-[#BABABA]">
            {undosRemaining === null ? `(${undosUsed})` : `(${undosRemaining})`}
          </span>
        </button>
      </div>

      {/* Individual Assistance Toggles (switches to Custom Mode dynamically) */}
      <div className="grid grid-cols-3 gap-1.5">
        {AID_ITEMS.map(({ key, label, Icon, activeClass }) => {
          const on = assistance[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => onToggleAid(key)}
              className={`h-8 px-1.5 rounded-lg border text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                on
                  ? activeClass
                  : 'border-white/6 bg-[#2A2825] text-[#9E9B95] hover:text-white hover:bg-[#35332F]'
              }`}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
