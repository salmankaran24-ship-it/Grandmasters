import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Clock,
  Flame,
  FlipVertical2,
  Shuffle,
  SlidersHorizontal,
  X,
  Zap,
} from 'lucide-react';
import { STARTING_FEN } from '../engine/chessEngine';
import {
  KEY_POSITIONS,
  getChess960BackRank,
  getChess960Fen,
  randomChess960Index,
} from '../engine/chess960';
import { BoardEditor } from './BoardEditor';

export type InPersonVariant = 'standard' | 'chess960' | 'custom' | 'key';
export type InPersonFlipMode = 'animated' | 'instant' | 'rotate-top' | 'none';

export interface InPersonConfig {
  timeLabel: string;
  initialMs: number;
  incrementMs: number;
  variant: InPersonVariant;
  chess960Index: number;
  initialFen: string;
  flipMode: InPersonFlipMode;
  whiteThreats: boolean;
  whiteHints: boolean;
  blackThreats: boolean;
  blackHints: boolean;
  showEngineLine: boolean;
}

interface PlayInPersonViewProps {
  onClose: () => void;
  onStart: (config: InPersonConfig) => void;
}

const TIME_GROUPS = {
  bullet: [
    { label: '1 min', initialMs: 60_000, incrementMs: 0 },
    { label: '1 + 1', initialMs: 60_000, incrementMs: 1_000 },
    { label: '2 + 1', initialMs: 120_000, incrementMs: 1_000 },
  ],
  blitz: [
    { label: '3 + 2', initialMs: 180_000, incrementMs: 2_000 },
    { label: '5 min', initialMs: 300_000, incrementMs: 0 },
    { label: '5 + 5', initialMs: 300_000, incrementMs: 5_000 },
  ],
  rapid: [
    { label: '10 min', initialMs: 600_000, incrementMs: 0 },
    { label: '15 + 10', initialMs: 900_000, incrementMs: 10_000 },
    { label: '30 min', initialMs: 1_800_000, incrementMs: 0 },
    { label: '10 + 5', initialMs: 600_000, incrementMs: 5_000 },
    { label: '20 min', initialMs: 1_200_000, incrementMs: 0 },
    { label: '60 min', initialMs: 3_600_000, incrementMs: 0 },
  ],
};

const FLIP_OPTIONS: Array<{ id: InPersonFlipMode; label: string }> = [
  { id: 'animated', label: 'Animated board flip' },
  { id: 'instant', label: 'Non-animated board flip' },
  { id: 'rotate-top', label: 'Rotate top pieces' },
  { id: 'none', label: 'No Flip' },
];

const VARIANT_OPTIONS: Array<{ id: InPersonVariant; label: string; tag: string }> = [
  { id: 'standard', label: 'Standard', tag: 'Std' },
  { id: 'chess960', label: 'Chess960', tag: '960' },
  { id: 'custom', label: 'Custom Setup', tag: 'Set' },
  { id: 'key', label: 'Key Position', tag: 'Key' },
];

const PIECE_GLYPH: Record<string, string> = {
  k: '♔',
  q: '♕',
  r: '♖',
  b: '♗',
  n: '♘',
};

const ToggleSwitch: React.FC<{ checked: boolean; onChange: () => void; label: string }> = ({
  checked,
  onChange,
  label,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onChange}
    className={`w-12 h-7 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
      checked ? 'bg-[#81B64C]' : 'bg-[#4E4A45]'
    }`}
  >
    <span
      className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${
        checked ? 'translate-x-5' : 'translate-x-0'
      }`}
    />
  </button>
);

const SidePawnBadge: React.FC<{ side: 'white' | 'black' }> = ({ side }) => (
  <div
    className="w-7 h-7 rounded-[4px] overflow-hidden flex items-center justify-center shrink-0"
    style={{
      backgroundImage:
        'linear-gradient(45deg, #769656 25%, #EEEED2 25%, #EEEED2 50%, #769656 50%, #769656 75%, #EEEED2 75%, #EEEED2)',
      backgroundSize: '14px 14px',
    }}
  >
    <span
      className={`text-[17px] leading-none drop-shadow-sm ${
        side === 'white' ? 'text-white' : 'text-[#1E1C1A]'
      }`}
    >
      ♟
    </span>
  </div>
);

export const PlayInPersonView: React.FC<PlayInPersonViewProps> = ({ onClose, onStart }) => {
  const [timeLabel, setTimeLabel] = useState('No Timer');
  const [initialMs, setInitialMs] = useState(0);
  const [incrementMs, setIncrementMs] = useState(0);
  const [timeModalOpen, setTimeModalOpen] = useState(false);

  const [variant, setVariant] = useState<InPersonVariant>('standard');
  const [variantExpanded, setVariantExpanded] = useState(false);
  const [chess960Index, setChess960Index] = useState<number>(518);
  const [customFen, setCustomFen] = useState<string>(STARTING_FEN);
  const [customEditorOpen, setCustomEditorOpen] = useState(false);
  const [keyPosId, setKeyPosId] = useState<string>(KEY_POSITIONS[0].id);

  const [flipMode, setFlipMode] = useState<InPersonFlipMode>('animated');
  const [flipExpanded, setFlipExpanded] = useState(false);

  const [whiteThreats, setWhiteThreats] = useState(false);
  const [whiteHints, setWhiteHints] = useState(true);
  const [blackThreats, setBlackThreats] = useState(false);
  const [blackHints, setBlackHints] = useState(true);
  const [showEngineLine, setShowEngineLine] = useState(false);

  const chess960Rank = useMemo(() => getChess960BackRank(chess960Index), [chess960Index]);
  const activeKeyPos = KEY_POSITIONS.find((k) => k.id === keyPosId) ?? KEY_POSITIONS[0];

  const handleLaunch = () => {
    const initialFen =
      variant === 'chess960'
        ? getChess960Fen(chess960Index)
        : variant === 'custom'
          ? customFen
          : variant === 'key'
            ? activeKeyPos.fen
            : STARTING_FEN;

    onStart({
      timeLabel,
      initialMs,
      incrementMs,
      variant,
      chess960Index,
      initialFen,
      flipMode,
      whiteThreats,
      whiteHints,
      blackThreats,
      blackHints,
      showEngineLine,
    });
  };

  if (customEditorOpen) {
    return (
      <div className="fixed inset-0 z-50 bg-[#262421] text-white flex flex-col overflow-hidden">
        <header className="h-12 bg-[#262421] border-b border-white/[0.06] px-2 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => setCustomEditorOpen(false)}
            aria-label="Back"
            className="w-9 h-9 rounded-lg hover:bg-white/10 text-[#DAD7D2] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="text-[15px] font-extrabold">Custom Setup</span>
          <button
            type="button"
            onClick={() => {
              setVariant('custom');
              setCustomEditorOpen(false);
            }}
            className="px-3 h-8 rounded-lg bg-[#81B64C] text-white text-xs font-extrabold cursor-pointer"
          >
            Use Position
          </button>
        </header>
        <div className="flex-1 min-h-0 overflow-y-auto p-4 max-w-[920px] w-full mx-auto">
          <BoardEditor
            initialFen={customFen}
            boardTheme="green"
            pieceSet="staunton"
            onLaunchPlay={(fen) => {
              setCustomFen(fen);
              setVariant('custom');
              setCustomEditorOpen(false);
            }}
            onLaunchAnalysis={(fen) => {
              setCustomFen(fen);
              setVariant('custom');
              setCustomEditorOpen(false);
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#2B2825] text-white flex flex-col overflow-hidden">
      {/* Slim Header matching frame 0:42 */}
      <header className="h-12 bg-[#262421] border-b border-white/[0.06] px-2 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="w-9 h-9 rounded-lg hover:bg-white/10 text-[#DAD7D2] hover:text-white flex items-center justify-center cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <span className="text-[15.5px] font-extrabold text-white tracking-tight">
          Play In Person
        </span>

        <div className="w-9 h-9 shrink-0" aria-hidden="true" />
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-5 pb-28">
        <div className="w-full max-w-[680px] mx-auto space-y-3">
          {/* 1. Time Control Dropdown (opens modal matching frame 0:48!) */}
          <button
            type="button"
            onClick={() => setTimeModalOpen(true)}
            className="w-full h-12 px-4 rounded-xl bg-[#383531] hover:bg-[#43403B] border border-white/[0.06] flex items-center justify-between cursor-pointer"
          >
            <span className="inline-flex items-center gap-3 text-[14.5px] font-bold text-white">
              <Clock className="w-5 h-5 text-[#9E9B95]" />
              <span>{timeLabel === 'No Timer' ? 'Time Control' : `Time Control · ${timeLabel}`}</span>
            </span>
            <ChevronDown className="w-5 h-5 text-[#9E9B95]" />
          </button>

          {/* 2. Variant Dropdown (Standard | Chess960 #0-959 | Custom Setup | Key Position — frame 0:51!) */}
          <div className="rounded-xl bg-[#383531] border border-white/[0.06] overflow-hidden">
            <button
              type="button"
              onClick={() => setVariantExpanded((v) => !v)}
              className="w-full h-12 px-4 flex items-center justify-between cursor-pointer hover:bg-[#43403B]"
            >
              <span className="inline-flex items-center gap-3 text-[14.5px] font-bold text-white">
                <SlidersHorizontal className="w-5 h-5 text-[#9E9B95]" />
                <span>
                  {variant === 'chess960'
                    ? `Chess960 · #${chess960Index}`
                    : VARIANT_OPTIONS.find((o) => o.id === variant)?.label}
                </span>
              </span>
              <ChevronDown
                className={`w-5 h-5 text-[#9E9B95] transition-transform ${variantExpanded ? 'rotate-180' : ''}`}
              />
            </button>

            {variantExpanded && (
              <div className="border-t border-white/[0.06] divide-y divide-white/[0.06]">
                {VARIANT_OPTIONS.map((opt) => {
                  const active = variant === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setVariant(opt.id);
                        if (opt.id === 'custom') setCustomEditorOpen(true);
                      }}
                      className="w-full h-12 px-4 flex items-center justify-between hover:bg-white/[0.05] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-3 text-[14px] font-bold text-white">
                        <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#262421] text-[#BABABA] min-w-[34px] text-center">
                          {opt.tag}
                        </span>
                        <span>{opt.label}</span>
                      </span>
                      {active ? (
                        <CheckCircle2 className="w-5 h-5 text-[#81B64C] fill-[#81B64C]/20" />
                      ) : (
                        <span className="w-5 h-5 rounded-full border-2 border-[#6F6C68]" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* ALL 960 Chess960 Selector */}
            {variant === 'chess960' && (
              <div className="border-t border-white/[0.06] bg-[#302E2B] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-bold text-[#DAD7D2]">Position #</span>
                    <input
                      type="number"
                      min={0}
                      max={959}
                      value={chess960Index}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val)) setChess960Index(Math.max(0, Math.min(959, Math.round(val))));
                      }}
                      className="w-20 h-9 px-2 rounded-lg bg-[#22201D] border border-white/15 font-mono text-[14px] font-black text-white text-center outline-none focus:border-[#81B64C]"
                    />
                    <span className="text-[11.5px] text-[#8B8987] font-mono">/ 0–959</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setChess960Index(518)}
                      className="h-9 px-3 rounded-lg bg-[#3D3A35] hover:bg-[#4A4640] text-[12px] font-bold text-white cursor-pointer"
                    >
                      #518 Std
                    </button>
                    <button
                      type="button"
                      onClick={() => setChess960Index(randomChess960Index())}
                      className="h-9 px-3 rounded-lg bg-[#81B64C] hover:bg-[#95BB4A] text-[12px] font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      Random 960
                    </button>
                  </div>
                </div>

                <input
                  type="range"
                  min={0}
                  max={959}
                  value={chess960Index}
                  onChange={(e) => setChess960Index(Number(e.target.value))}
                  className="w-full accent-[#81B64C] cursor-pointer"
                  aria-label="Select Chess960 position number 0 to 959"
                />

                {/* Live Back-Rank Preview */}
                <div className="grid grid-cols-8 rounded-lg overflow-hidden border border-white/10 max-w-[320px] mx-auto">
                  {chess960Rank.split('').map((p, i) => (
                    <div
                      key={i}
                      className={`h-9 flex items-center justify-center text-[22px] leading-none ${
                        i % 2 === 0 ? 'bg-[#EEEED2] text-[#262421]' : 'bg-[#769656] text-[#262421]'
                      }`}
                    >
                      {PIECE_GLYPH[p]}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Key Position Selector */}
            {variant === 'key' && (
              <div className="border-t border-white/[0.06] bg-[#302E2B] p-3 space-y-1.5">
                {KEY_POSITIONS.map((kp) => (
                  <button
                    key={kp.id}
                    type="button"
                    onClick={() => setKeyPosId(kp.id)}
                    className={`w-full px-3 py-2.5 rounded-lg text-left flex items-center justify-between gap-2 cursor-pointer ${
                      keyPosId === kp.id ? 'bg-[#46433E] text-white' : 'hover:bg-white/[0.05] text-[#DAD7D2]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold truncate">{kp.name}</div>
                      <div className="text-[11px] text-[#9E9B95] truncate">{kp.description}</div>
                    </div>
                    <span className="text-[10.5px] font-mono text-[#81B64C] shrink-0">{kp.category}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 3. Flip Mode Dropdown (exact 4 options from frame 0:56!) */}
          <div className="rounded-xl bg-[#383531] border border-white/[0.06] overflow-hidden">
            <button
              type="button"
              onClick={() => setFlipExpanded((v) => !v)}
              className="w-full h-12 px-4 flex items-center justify-between cursor-pointer hover:bg-[#43403B]"
            >
              <span className="inline-flex items-center gap-3 text-[14.5px] font-bold text-white">
                <FlipVertical2 className="w-5 h-5 text-[#9E9B95]" />
                <span>{FLIP_OPTIONS.find((f) => f.id === flipMode)?.label}</span>
              </span>
              <ChevronDown
                className={`w-5 h-5 text-[#9E9B95] transition-transform ${flipExpanded ? 'rotate-180' : ''}`}
              />
            </button>

            {flipExpanded && (
              <div className="border-t border-white/[0.06] divide-y divide-white/[0.06]">
                {FLIP_OPTIONS.map((opt) => {
                  const active = flipMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setFlipMode(opt.id);
                        setFlipExpanded(false);
                      }}
                      className="w-full h-12 px-4 flex items-center justify-between hover:bg-white/[0.05] cursor-pointer"
                    >
                      <span className="text-[14px] font-bold text-white">{opt.label}</span>
                      {active ? (
                        <CheckCircle2 className="w-5 h-5 text-[#81B64C] fill-[#81B64C]/20" />
                      ) : (
                        <span className="w-5 h-5 rounded-full border-2 border-[#6F6C68]" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* White Side Assist Toggles (matching frame 0:42) */}
          <div className="pt-4 space-y-3">
            <div className="flex items-center gap-2.5 px-1">
              <SidePawnBadge side="white" />
              <span className="text-[14.5px] font-extrabold text-white">White</span>
            </div>
            <div className="flex items-center justify-between px-1 py-1">
              <span className="text-[14.5px] font-semibold text-[#DAD7D2]">Show Threats</span>
              <ToggleSwitch
                checked={whiteThreats}
                onChange={() => setWhiteThreats((v) => !v)}
                label="White show threats"
              />
            </div>
            <div className="flex items-center justify-between px-1 py-1">
              <span className="text-[14.5px] font-semibold text-[#DAD7D2]">Hints</span>
              <ToggleSwitch
                checked={whiteHints}
                onChange={() => setWhiteHints((v) => !v)}
                label="White hints"
              />
            </div>
          </div>

          {/* Black Side Assist Toggles (matching frame 0:42) */}
          <div className="pt-3 space-y-3">
            <div className="flex items-center gap-2.5 px-1">
              <SidePawnBadge side="black" />
              <span className="text-[14.5px] font-extrabold text-white">Black</span>
            </div>
            <div className="flex items-center justify-between px-1 py-1">
              <span className="text-[14.5px] font-semibold text-[#DAD7D2]">Show Threats</span>
              <ToggleSwitch
                checked={blackThreats}
                onChange={() => setBlackThreats((v) => !v)}
                label="Black show threats"
              />
            </div>
            <div className="flex items-center justify-between px-1 py-1">
              <span className="text-[14.5px] font-semibold text-[#DAD7D2]">Hints</span>
              <ToggleSwitch
                checked={blackHints}
                onChange={() => setBlackHints((v) => !v)}
                label="Black hints"
              />
            </div>
          </div>

          {/* Show Engine Line toggle (matching frame 0:44) */}
          <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between px-1">
            <span className="text-[14.5px] font-bold text-[#DAD7D2]">Show Engine Line</span>
            <ToggleSwitch
              checked={showEngineLine}
              onChange={() => setShowEngineLine((v) => !v)}
              label="Show engine line"
            />
          </div>
        </div>
      </div>

      {/* Pinned Beveled Green Start Game CTA */}
      <div className="shrink-0 bg-[#262421] border-t border-white/[0.06] p-4">
        <div className="w-full max-w-[680px] mx-auto">
          <button
            type="button"
            onClick={handleLaunch}
            className="w-full h-14 rounded-xl bg-[#81B64C] hover:bg-[#95BB4A] active:translate-y-[1px] border-b-[4px] border-[#45753C] text-white font-extrabold text-[17px] cursor-pointer shadow-md"
          >
            Start Game
          </button>
        </div>
      </div>

      {/* Time Control Grid Modal (exact match to frame 0:48!) */}
      {timeModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setTimeModalOpen(false)}
        >
          <div
            className="w-full max-w-[520px] rounded-2xl bg-[#2B2825] border border-white/10 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setTimeModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <span className="text-[15.5px] font-extrabold text-white">Time Control</span>
              <span className="w-8" />
            </div>

            <button
              type="button"
              onClick={() => {
                setTimeLabel('No Timer');
                setInitialMs(0);
                setIncrementMs(0);
                setTimeModalOpen(false);
              }}
              className={`w-full h-12 rounded-xl font-extrabold text-[14.5px] cursor-pointer border-2 transition-colors ${
                timeLabel === 'No Timer'
                  ? 'bg-[#3B3935] border-[#81B64C] text-white'
                  : 'bg-[#383531] border-transparent text-[#DAD7D2] hover:bg-[#46433E]'
              }`}
            >
              No Timer
            </button>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#DAD7D2]">
                <Flame className="w-4 h-4 text-[#E8882B] fill-[#E8882B]" />
                <span>Bullet</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {TIME_GROUPS.bullet.map((t) => (
                  <button
                    key={t.label}
                    type="button"
                    onClick={() => {
                      setTimeLabel(t.label);
                      setInitialMs(t.initialMs);
                      setIncrementMs(t.incrementMs);
                      setTimeModalOpen(false);
                    }}
                    className={`h-12 rounded-lg text-[14px] font-extrabold cursor-pointer border-2 ${
                      timeLabel === t.label
                        ? 'bg-[#3B3935] border-[#81B64C] text-white'
                        : 'bg-[#383531] border-transparent text-white hover:bg-[#46433E]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#DAD7D2]">
                <Zap className="w-4 h-4 text-[#F7C631] fill-[#F7C631]" />
                <span>Blitz</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {TIME_GROUPS.blitz.map((t) => (
                  <button
                    key={t.label}
                    type="button"
                    onClick={() => {
                      setTimeLabel(t.label);
                      setInitialMs(t.initialMs);
                      setIncrementMs(t.incrementMs);
                      setTimeModalOpen(false);
                    }}
                    className={`h-12 rounded-lg text-[14px] font-extrabold cursor-pointer border-2 ${
                      timeLabel === t.label
                        ? 'bg-[#3B3935] border-[#81B64C] text-white'
                        : 'bg-[#383531] border-transparent text-white hover:bg-[#46433E]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#DAD7D2]">
                <Clock className="w-4 h-4 text-[#81B64C]" />
                <span>Rapid</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {TIME_GROUPS.rapid.map((t) => (
                  <button
                    key={t.label}
                    type="button"
                    onClick={() => {
                      setTimeLabel(t.label);
                      setInitialMs(t.initialMs);
                      setIncrementMs(t.incrementMs);
                      setTimeModalOpen(false);
                    }}
                    className={`h-12 rounded-lg text-[14px] font-extrabold cursor-pointer border-2 ${
                      timeLabel === t.label
                        ? 'bg-[#3B3935] border-[#81B64C] text-white'
                        : 'bg-[#383531] border-transparent text-white hover:bg-[#46433E]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
