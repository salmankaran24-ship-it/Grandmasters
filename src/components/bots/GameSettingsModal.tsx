import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Crown,
  Flame,
  Infinity as InfinityIcon,
  Shuffle,
  Sliders,
  X,
  Zap,
} from 'lucide-react';
import {
  type AssistanceToggles,
  BOT_TIME_CONTROLS,
  type BotGameSettings,
  type BotPlayMode,
  type BotProfile,
  MODE_PRESETS,
  OPENING_PRACTICE_PRESETS,
  type PlayerColorChoice,
  calculateCrownPotential,
} from '../../types/botTypes';
import { parseFen } from '../../engine/chessEngine';
import { computeContinuousEloCalibration } from '../../engine/eloCalibration';
import { BotAvatarBadge } from './BotCard';

interface GameSettingsModalProps {
  open: boolean;
  bot: BotProfile;
  settings: BotGameSettings;
  coachElo: number;
  engineElo: number;
  onCoachEloChange: (elo: number) => void;
  onEngineEloChange: (elo: number) => void;
  onUpdateSettings: (patch: Partial<BotGameSettings>) => void;
  onSetMode: (mode: BotPlayMode) => void;
  onToggleAssistance: (key: keyof AssistanceToggles) => void;
  onStartGame: () => void;
  onClose: () => void;
}

const AID_LABELS: Array<{ key: keyof AssistanceToggles; label: string }> = [
  { key: 'botChat', label: 'Bot Chat' },
  { key: 'evalBar', label: 'Eval Bar (Post-Game)' },
  { key: 'threatArrows', label: 'Threat Arrows (Red)' },
  { key: 'suggestionArrows', label: 'Best Move Arrows (Green)' },
  { key: 'moveFeedback', label: 'Move Feedback Badges' },
  { key: 'engineLines', label: 'Engine PV Lines' },
];

export const GameSettingsModal: React.FC<GameSettingsModalProps> = ({
  open,
  bot,
  settings,
  coachElo,
  engineElo,
  onCoachEloChange,
  onEngineEloChange,
  onUpdateSettings,
  onSetMode,
  onToggleAssistance,
  onStartGame,
  onClose,
}) => {
  const [fenDraft, setFenDraft] = useState(settings.startFen);
  const [showCustomFen, setShowCustomFen] = useState(
    settings.selectedOpeningId === 'custom'
  );

  const fenValidation = useMemo(() => {
    if (!showCustomFen) return { valid: true, error: '' };
    const parsed = parseFen(fenDraft.trim());
    return { valid: Boolean(parsed.position), error: parsed.error ?? '' };
  }, [showCustomFen, fenDraft]);

  if (!open) return null;

  const crownPreview = calculateCrownPotential(
    settings.mode,
    0,
    0,
    settings.assistance
  );

  const isEngine = bot.category === 'Engine';
  const isCoach = bot.category === 'Coaches';
  const activeSliderElo = isEngine ? engineElo : coachElo;

  const groupedTimes: Array<{
    cat: 'Untimed' | 'Bullet' | 'Blitz' | 'Rapid';
    Icon: React.FC<{ className?: string }>;
    accent: string;
  }> = [
    { cat: 'Untimed', Icon: InfinityIcon, accent: 'text-[#BABABA]' },
    { cat: 'Bullet', Icon: Flame, accent: 'text-[#E3A02B]' },
    { cat: 'Blitz', Icon: Zap, accent: 'text-[#F7C631]' },
    { cat: 'Rapid', Icon: Clock, accent: 'text-[#81B64C]' },
  ];

  const handleApplyAndStart = () => {
    if (showCustomFen) {
      const parsed = parseFen(fenDraft.trim());
      if (!parsed.position) return;
      onUpdateSettings({
        startFen: fenDraft.trim(),
        selectedOpeningId: 'custom',
      });
    }
    onStartGame();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[600px] max-h-[90dvh] rounded-2xl bg-[#262421] border border-white/10 shadow-2xl flex flex-col overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between gap-3 shrink-0 bg-[#21201D]">
          <div className="flex items-center gap-3 min-w-0">
            <BotAvatarBadge bot={bot} size="sm" />
            <div className="min-w-0">
              <div className="text-[15px] font-extrabold truncate">
                Play vs. {bot.name}
              </div>
              <div className="text-[11px] text-[#BABABA] font-mono tabular-nums">
                {bot.configurableElo ? activeSliderElo : bot.rating} Elo · Unrated Practice
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup"
            className="w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5 text-[#BABABA]" />
          </button>
        </div>

        {/* Scrollable Setup Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Adjustable Strength Slider for Coaches & Stockfish Engine */}
          {bot.configurableElo && (() => {
            const liveCal = computeContinuousEloCalibration(activeSliderElo);
            const setElo = (val: number) => {
              const sanitized = Math.max(0, Math.round(Number.isFinite(val) ? val : 0));
              if (isEngine) onEngineEloChange(sanitized);
              else onCoachEloChange(sanitized);
            };
            return (
              <section className="rounded-xl bg-[#302E2B] border border-white/8 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#BABABA]">
                    <Sliders className="w-3.5 h-3.5 text-[#81B64C]" />
                    {isCoach ? 'Coach Strength (any Elo ≥ 0)' : 'Engine Strength (any Elo ≥ 0)'}
                  </span>
                  <label className="inline-flex items-center gap-1 font-mono text-sm font-extrabold text-[#81B64C] tabular-nums">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={activeSliderElo}
                      onChange={(e) => setElo(Number(e.target.value))}
                      aria-label="Target Elo"
                      className="w-20 h-7 px-2 rounded-md bg-[#21201D] border border-white/10 text-right text-[#81B64C] font-mono text-sm focus:outline-none focus:border-[#81B64C]"
                    />
                    <span>Elo</span>
                  </label>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3500}
                  step={1}
                  value={Math.min(3500, activeSliderElo)}
                  onChange={(e) => setElo(Number(e.target.value))}
                  className="w-full accent-[#81B64C] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] font-mono text-[#9E9B95]">
                  <span>0</span>
                  <span>500</span>
                  <span>1500</span>
                  <span>2500</span>
                  <span>3500+</span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 pt-2 border-t border-white/8 text-center">
                  <div>
                    <div className="text-[9px] uppercase font-bold text-[#9E9B95]">Depth</div>
                    <div className="text-[10px] font-mono font-bold text-white tabular-nums">
                      {liveCal.searchDepth}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase font-bold text-[#9E9B95]">Horizon</div>
                    <div className="text-[10px] font-mono font-bold text-white tabular-nums">
                      {liveCal.tacticalHorizonPlies}p
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase font-bold text-[#9E9B95]">Temp T</div>
                    <div className="text-[10px] font-mono font-bold text-[#DFDDD9] tabular-nums">
                      {liveCal.softmaxTemperatureCp.toFixed(1)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase font-bold text-[#9E9B95]">Pool K</div>
                    <div className="text-[10px] font-mono font-bold text-[#DFDDD9] tabular-nums">
                      {liveCal.candidatePoolSize}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase font-bold text-[#9E9B95]">Blunder</div>
                    <div className="text-[10px] font-mono font-bold text-[#FFA459] tabular-nums">
                      {(liveCal.blunderRate * 100).toFixed(2)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase font-bold text-[#9E9B95]">Inacc</div>
                    <div className="text-[10px] font-mono font-bold text-[#F7C631] tabular-nums">
                      {(liveCal.inaccuracyRate * 100).toFixed(2)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase font-bold text-[#9E9B95]">Pacing</div>
                    <div className="text-[10px] font-mono font-bold text-[#81B64C] tabular-nums">
                      {liveCal.thinkPacing.toFixed(2)}×
                    </div>
                  </div>
                </div>
              </section>
            );
          })()}

          {/* Color Selector */}
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#BABABA]">
              I Play As
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['white', 'White', '♔'],
                  ['random', 'Random', ''],
                  ['black', 'Black', '♚'],
                ] as Array<[PlayerColorChoice, string, string]>
              ).map(([choice, label, glyph]) => {
                const active = settings.colorChoice === choice;
                return (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => onUpdateSettings({ colorChoice: choice })}
                    className={`h-11 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#81B64C]/20 border-[#81B64C] text-white'
                        : 'bg-[#302E2B] border-white/8 text-[#BABABA] hover:bg-[#3A3835]'
                    }`}
                  >
                    {choice === 'random' ? (
                      <Shuffle className="w-4 h-4" />
                    ) : (
                      <span className="text-lg leading-none">{glyph}</span>
                    )}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4 Play Modes + Live Crown Preview */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#BABABA]">
                Play Mode
              </h3>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#F7C631]">
                {[1, 2, 3].map((i) => (
                  <Crown
                    key={i}
                    className={`w-3.5 h-3.5 ${
                      crownPreview >= i
                        ? 'text-[#F7C631] fill-[#F7C631]'
                        : 'text-white/20 fill-white/5'
                    }`}
                  />
                ))}
                <span className="ml-1">Up to {crownPreview} Crowns</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['challenge', 'friendly', 'assisted', 'custom'] as BotPlayMode[]).map(
                (m) => {
                  const preset = MODE_PRESETS[m];
                  const active = settings.mode === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onSetMode(m)}
                      className={`text-left rounded-xl p-3 border cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#3C4A33] border-[#81B64C]'
                          : 'bg-[#302E2B] border-white/8 hover:bg-[#3A3835]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-white">
                          {preset.label}
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          {[1, 2, 3].map((i) => (
                            <Crown
                              key={i}
                              className={`w-3 h-3 ${
                                preset.maxCrowns >= i
                                  ? 'text-[#F7C631] fill-[#F7C631]'
                                  : 'text-white/15'
                              }`}
                            />
                          ))}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#BABABA] mt-1 leading-snug">
                        {preset.subtitle}
                      </p>
                    </button>
                  );
                }
              )}
            </div>

            {/* Individual Assistance Toggles (active for Custom or inspectable for any mode) */}
            <div className="rounded-xl bg-[#21201D] border border-white/6 p-3 space-y-2">
              <div className="text-[11px] font-bold text-[#9E9B95]">
                Assistance Toggles (auto-switches to Custom Mode)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {AID_LABELS.map(({ key, label }) => {
                  const on = settings.assistance[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onToggleAssistance(key)}
                      className={`h-9 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                        on
                          ? 'bg-[#81B64C]/20 border-[#81B64C] text-[#E8F5DB]'
                          : 'bg-[#2C2A27] border-white/6 text-[#9E9B95]'
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-[4px] flex items-center justify-center shrink-0 ${
                          on ? 'bg-[#81B64C] text-white' : 'bg-white/10'
                        }`}
                      >
                        {on && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </span>
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Time Controls */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#BABABA]">
              Time Control
            </h3>
            <div className="space-y-2">
              {groupedTimes.map(({ cat, Icon, accent }) => {
                const items = BOT_TIME_CONTROLS.filter((t) => t.category === cat);
                return (
                  <div key={cat} className="space-y-1">
                    <div className={`inline-flex items-center gap-1.5 text-[11px] font-bold ${accent}`}>
                      <Icon className="w-3.5 h-3.5" />
                      <span>{cat}</span>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                      {items.map((tc) => {
                        const active = settings.timeControlId === tc.id;
                        return (
                          <button
                            key={tc.id}
                            type="button"
                            onClick={() => onUpdateSettings({ timeControlId: tc.id })}
                            className={`h-9 rounded-lg border text-[11px] font-bold tabular-nums cursor-pointer transition-colors ${
                              active
                                ? 'bg-[#81B64C] border-[#81B64C] text-white'
                                : 'bg-[#302E2B] border-white/8 text-[#DFDDD9] hover:bg-[#3A3835]'
                            }`}
                          >
                            {tc.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Starting Position / Opening Practice / Custom FEN */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#BABABA]">
                Starting Position
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowCustomFen((v) => !v);
                  if (!showCustomFen) {
                    setFenDraft(settings.startFen);
                  }
                }}
                className="text-[11px] font-bold text-[#81B64C] hover:underline cursor-pointer"
              >
                {showCustomFen ? 'Use Opening Preset' : 'Custom FEN'}
              </button>
            </div>

            {!showCustomFen ? (
              <select
                value={settings.selectedOpeningId === 'custom' ? 'standard' : settings.selectedOpeningId}
                onChange={(e) => {
                  const found =
                    OPENING_PRACTICE_PRESETS.find((o) => o.id === e.target.value) ??
                    OPENING_PRACTICE_PRESETS[0];
                  onUpdateSettings({
                    selectedOpeningId: found.id,
                    startFen: found.fen,
                  });
                }}
                className="w-full h-11 px-3 rounded-xl bg-[#302E2B] border border-white/10 text-xs font-semibold text-white outline-none focus:border-[#81B64C]"
              >
                {OPENING_PRACTICE_PRESETS.map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.eco !== 'START' ? `[${op.eco}] ` : ''}
                    {op.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="space-y-1">
                <input
                  type="text"
                  value={fenDraft}
                  onChange={(e) => setFenDraft(e.target.value)}
                  placeholder="Paste FEN string..."
                  className="w-full h-10 px-3 rounded-xl bg-[#21201D] border border-white/10 font-mono text-[11px] text-white outline-none focus:border-[#81B64C]"
                />
                {!fenValidation.valid && (
                  <p className="text-[11px] text-[#FA412D]">
                    Invalid FEN: {fenValidation.error}
                  </p>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Footer CTA */}
        <div className="p-4 border-t border-white/8 bg-[#21201D] shrink-0 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-12 px-5 rounded-xl bg-[#3B3935] hover:bg-[#494641] text-sm font-bold text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={showCustomFen && !fenValidation.valid}
            onClick={handleApplyAndStart}
            className="flex-1 h-12 rounded-xl bg-[#81B64C] hover:bg-[#95BB4A] disabled:opacity-45 border-b-[4px] border-[#45753C] text-white font-extrabold text-[15px] cursor-pointer transition-colors"
          >
            Start Game
          </button>
        </div>
      </div>
    </div>
  );
};
