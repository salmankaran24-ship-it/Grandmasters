import React, { useState } from 'react';
import {
  BarChart3,
  Bot,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  GraduationCap,
  Minus,
  Plus,
  Puzzle,
  QrCode,
  Search,
  SlidersHorizontal,
  Star,
  Sun,
  Swords,
  Trophy,
  Users,
  X,
  Zap,
  Microscope,
  Settings,
} from 'lucide-react';
import { type TimeControlPreset } from '../engine/clock';
import { type ChessBot } from '../data/bots';
import { type StatsMode } from '../engine/statsEngine';
import { formatTimeControlPretty } from './TimeControlModal';

export interface HistoryEntry {
  id: string;
  opponentName: string;
  opponentElo: number;
  flag: string;
  category: 'Bullet' | 'Blitz' | 'Rapid' | 'Classical' | 'Daily';
  result: 'win' | 'loss' | 'draw';
  dateLabel: string;
  pgn?: string;
  playerColor?: 'white' | 'black';
  resultReason?: string;
  timestampMs?: number;
  ratingDelta?: number;
}

export interface PlayerRatings {
  rapid: number;
  daily: number;
  blitz: number;
  bullet: number;
  puzzle: number;
}

interface HomeDashboardProps {
  ratings: PlayerRatings;
  streak: number;
  selectedPreset: TimeControlPreset;
  recommendedBot: ChessBot;
  history: HistoryEntry[];
  onOpenTimePicker: () => void;
  onStartGame: (opts?: { bot?: ChessBot; coachMode?: boolean; preset?: TimeControlPreset }) => void;
  onOpenPuzzles: () => void;
  onOpenBots: () => void;
  onOpenTournaments: () => void;
  onOpenFriendMatch: (subView?: 'menu' | 'challenge' | 'qr') => void;
  onOpenPlayInPerson: () => void;
  onOpenYearRecap: () => void;
  onOpenAnalysis: () => void;
  onOpenSettings: () => void;
  onReviewHistory: (entry: HistoryEntry) => void;
  onOpenRatingsModal: (mode?: StatsMode) => void;
}

const MiniPawnAvatar: React.FC<{ checkerboard?: boolean }> = ({ checkerboard = false }) => (
  <div
    className={`w-full h-full flex items-center justify-center overflow-hidden ${
      checkerboard ? '' : 'bg-[#D6D4CF]'
    }`}
    style={
      checkerboard
        ? {
            backgroundImage:
              'linear-gradient(45deg, #739552 25%, #EBECD0 25%, #EBECD0 50%, #739552 50%, #739552 75%, #EBECD0 75%, #EBECD0)',
            backgroundSize: '20px 20px',
          }
        : undefined
    }
  >
    <div
      className={`${
        checkerboard ? 'w-10 h-10 bg-[#ECEAE4] rounded-md shadow-sm' : 'w-full h-full'
      } flex items-center justify-center`}
    >
      <svg viewBox="0 0 40 40" className="w-[74%] h-[74%]" aria-hidden="true">
        <path
          d="M20 7c-2.6 0-4.6 2-4.6 4.5 0 1 .3 1.9.9 2.6-2.2 1.2-3.6 3.5-3.6 6.1 0 2.2 1 4.2 2.7 5.5-3.6 1.3-7.9 5.5-7.9 11.3h25c0-5.8-4.3-10-7.9-11.3 1.7-1.3 2.7-3.3 2.7-5.5 0-2.6-1.4-4.9-3.6-6.1.6-.7.9-1.6.9-2.6C24.6 9 22.6 7 20 7z"
          fill="#F4F3EF"
          stroke="#A6A39D"
          strokeWidth="1.4"
        />
      </svg>
    </div>
  </div>
);

function CategoryIcon({ category, className = 'w-4 h-4' }: { category: string; className?: string }) {
  if (category === 'Blitz') return <Zap className={`${className} text-[#F7C631] fill-[#F7C631]`} />;
  if (category === 'Bullet') return <Flame className={`${className} text-[#E3A02B] fill-[#E3A02B]`} />;
  if (category === 'Classical') return <Sun className={`${className} text-[#F0B429] fill-[#F0B429]`} />;
  return <Clock className={`${className} text-[#81B64C]`} />;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  ratings,
  streak,
  selectedPreset,
  recommendedBot,
  history,
  onOpenTimePicker,
  onStartGame,
  onOpenPuzzles,
  onOpenBots,
  onOpenTournaments,
  onOpenFriendMatch,
  onOpenPlayInPerson,
  onOpenYearRecap,
  onOpenAnalysis,
  onOpenSettings,
  onReviewHistory,
  onOpenRatingsModal,
}) => {
  const [showYearBanner, setShowYearBanner] = useState(true);
  const [showRecommended, setShowRecommended] = useState(true);
  const [showMoreActions, setShowMoreActions] = useState(false);

  return (
    <div className="w-full max-w-[1140px] mx-auto px-3 sm:px-5 pt-2 pb-10">
      {/* Centered Wordmark Bar matching screenshot */}
      <div className="flex items-center justify-center py-2.5 mb-1.5 select-none">
        <div className="inline-flex items-center gap-1.5">
          <svg viewBox="0 0 28 32" className="w-5 h-6" aria-hidden="true">
            <path
              d="M14 2c-2.6 0-4.7 2.1-4.7 4.7 0 1 .3 1.9.9 2.7-2 1.2-3.4 3.4-3.4 5.9 0 2.1.9 4 2.4 5.2C6 21.8 3 25.4 3 30h22c0-4.6-3-8.2-6.2-9.5 1.5-1.2 2.4-3.1 2.4-5.2 0-2.5-1.4-4.7-3.4-5.9.6-.8.9-1.7.9-2.7C18.7 4.1 16.6 2 14 2z"
              fill="#81B64C"
            />
          </svg>
          <span className="text-[20px] font-extrabold tracking-tight text-white">
            Grandmaster
          </span>
          <span className="text-[13px] font-semibold text-[#BABABA] -ml-1 mt-1">.app</span>
        </div>
      </div>

      {/* Main Two-Column Asymmetric Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_310px] gap-4 lg:gap-5 items-start">
        {/* === RIGHT PANEL FIRST ON MOBILE? NO — KEEP EXACT SCREENSHOT ORDER ON TABLET/DESKTOP, QUICK PLAY EASY TO REACH === */}
        <aside className="order-1 lg:order-2 lg:sticky lg:top-[76px] bg-[#262421] rounded-2xl p-4 space-y-3 border border-white/5 shadow-lg">
          <h2 className="text-[14px] font-bold text-white px-0.5">Play Online</h2>

          {/* Time Control Dropdown Bar (e.g., ⚡ 5 + 3 ⌄) */}
          <button
            type="button"
            onClick={onOpenTimePicker}
            className="w-full h-12 px-4 rounded-xl bg-[#3B3935] hover:bg-[#45423E] flex items-center justify-between text-white font-bold text-[15px] cursor-pointer transition-colors"
          >
            <span className="w-5" aria-hidden="true" />
            <span className="inline-flex items-center gap-2">
              <CategoryIcon category={selectedPreset.category} className="w-5 h-5" />
              <span className="tabular-nums">{formatTimeControlPretty(selectedPreset)}</span>
            </span>
            <ChevronDown className="w-4 h-4 text-[#BABABA]" />
          </button>

          {/* Primary Beveled Green Start Game Button */}
          <button
            type="button"
            onClick={() => onStartGame({ preset: selectedPreset })}
            className="w-full h-[54px] rounded-xl bg-[#81B64C] hover:bg-[#95BB4A] active:translate-y-[1px] border-b-[4px] border-[#45753C] text-white font-extrabold text-[18px] tracking-tight cursor-pointer transition-colors shadow-md"
          >
            Start Game
          </button>

          {/* Stacked Secondary Action Cards */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={onOpenTournaments}
              className="w-full h-[54px] px-4 rounded-xl bg-[#3B3935] hover:bg-[#45423E] flex items-center gap-3.5 text-left cursor-pointer transition-colors"
            >
              <span className="w-8 h-8 rounded-lg bg-[#F7C631]/15 flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5 text-[#F7C631]" />
              </span>
              <span className="text-[15px] font-bold text-white">Tournaments</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenFriendMatch('menu')}
              className="w-full h-[54px] px-4 rounded-xl bg-[#3B3935] hover:bg-[#45423E] flex items-center gap-3.5 text-left cursor-pointer transition-colors"
            >
              <span className="w-8 h-8 rounded-lg bg-[#4EC5F1]/15 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5 text-[#4EC5F1]" />
              </span>
              <span className="text-[15px] font-bold text-white">Play a Friend</span>
            </button>

            <button
              type="button"
              onClick={onOpenBots}
              className="w-full h-[54px] px-4 rounded-xl bg-[#3B3935] hover:bg-[#45423E] flex items-center gap-3.5 text-left cursor-pointer transition-colors"
            >
              <span className="w-8 h-8 rounded-lg bg-[#5C8BB0]/18 flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5 text-[#87BFFF]" />
              </span>
              <span className="text-[15px] font-bold text-white">Play Bots</span>
            </button>

            <button
              type="button"
              onClick={() => onStartGame({ bot: recommendedBot, coachMode: true, preset: selectedPreset })}
              className="w-full h-[54px] px-4 rounded-xl bg-[#3B3935] hover:bg-[#45423E] flex items-center gap-3.5 text-left cursor-pointer transition-colors"
            >
              <span className="w-8 h-8 rounded-lg bg-[#FFA459]/18 flex items-center justify-center shrink-0">
                <GraduationCap className="w-5 h-5 text-[#FFA459]" />
              </span>
              <span className="text-[15px] font-bold text-white">Play Coach</span>
            </button>

            {showMoreActions && (
              <div className="space-y-2.5 pt-0.5">
                <button
                  type="button"
                  onClick={onOpenPlayInPerson}
                  className="w-full h-[50px] px-4 rounded-xl bg-[#3B3935] hover:bg-[#45423E] flex items-center gap-3.5 text-left cursor-pointer transition-colors"
                >
                  <span className="w-7 h-7 rounded-md bg-[#E8B54C]/20 flex items-center justify-center shrink-0">
                    <SlidersHorizontal className="w-4 h-4 text-[#E8B54C]" />
                  </span>
                  <span className="text-[14.5px] font-bold text-white">Custom</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenPlayInPerson}
                  className="w-full h-[50px] px-4 rounded-xl bg-[#3B3935] hover:bg-[#45423E] flex items-center gap-3.5 text-left cursor-pointer transition-colors"
                >
                  <span
                    className="w-7 h-7 rounded-md shrink-0 border border-white/15"
                    style={{
                      backgroundImage:
                        'linear-gradient(45deg, #262421 25%, #EEEED2 25%, #EEEED2 50%, #262421 50%, #262421 75%, #EEEED2 75%, #EEEED2)',
                      backgroundSize: '14px 14px',
                    }}
                  />
                  <span className="text-[14.5px] font-bold text-white">Play In Person</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenAnalysis}
                  className="w-full h-[46px] px-4 rounded-xl bg-[#3B3935] hover:bg-[#45423E] flex items-center gap-3.5 text-left cursor-pointer transition-colors"
                >
                  <span className="w-7 h-7 rounded-lg bg-[#81B64C]/18 flex items-center justify-center shrink-0">
                    <Microscope className="w-4 h-4 text-[#81B64C]" />
                  </span>
                  <span className="text-[14px] font-semibold text-white">Analysis Board</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="w-full h-[46px] px-4 rounded-xl bg-[#3B3935] hover:bg-[#45423E] flex items-center gap-3.5 text-left cursor-pointer transition-colors"
                >
                  <span className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                    <Settings className="w-4 h-4 text-[#BABABA]" />
                  </span>
                  <span className="text-[14px] font-semibold text-white">Audio & Theme</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowMoreActions((s) => !s)}
            aria-label={showMoreActions ? 'Collapse extra options' : 'Expand extra options'}
            className="w-full h-7 flex items-center justify-center text-[#BABABA] hover:text-white cursor-pointer"
          >
            {showMoreActions ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
          </button>
        </aside>

        {/* === LEFT SCROLLABLE DASHBOARD FEED === */}
        <div className="order-2 lg:order-1 space-y-5 min-w-0">
          {/* 1. Year in Chess Promo Banner */}
          {showYearBanner && (
            <div className="relative">
              <button
                type="button"
                onClick={onOpenYearRecap}
                className="w-full rounded-2xl overflow-hidden text-left cursor-pointer relative px-5 py-4 flex items-center justify-between gap-3 border border-white/10 shadow-md"
                style={{
                  background:
                    'linear-gradient(115deg, #1E4D45 0%, #1F393D 55%, #2B3B45 100%)',
                }}
              >
                {/* Left stylized pawn */}
                <svg viewBox="0 0 40 44" className="w-12 h-14 shrink-0 -rotate-12 opacity-95" aria-hidden="true">
                  <path
                    d="M20 4c-3.3 0-6 2.7-6 6 0 1.3.4 2.5 1.1 3.5-2.6 1.6-4.4 4.5-4.4 7.8 0 2.8 1.2 5.3 3.2 7C9.4 30 5.5 34.7 5.5 41h29c0-6.3-3.9-11-8.4-12.7 2-1.7 3.2-4.2 3.2-7 0-3.3-1.8-6.2-4.4-7.8.7-1 1.1-2.2 1.1-3.5 0-3.3-2.7-6-6-6z"
                    fill="#81B64C"
                  />
                </svg>

                {/* Center headline */}
                <div className="flex-1 min-w-0 text-center">
                  <div className="text-[20px] sm:text-[26px] font-black tracking-tight text-white leading-none flex items-center justify-center gap-0.5 flex-wrap">
                    <span>Y</span>
                    <span className="inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#1BACA6] text-[#0D2E2C] text-xs font-black mx-0.5 shadow">
                      !!
                    </span>
                    <span>UR YEAR</span>
                  </div>
                  <div className="text-[20px] sm:text-[26px] font-black tracking-tight text-white leading-tight">
                    IN CHESS
                  </div>
                  <div className="text-[10px] font-bold tracking-[0.22em] text-[#D7E6E4] mt-1">
                    TAP TO REVEAL
                  </div>
                </div>

                {/* Right tilted 2026 calendar badge */}
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-[#81B64C] border-b-4 border-[#45753C] rotate-6 flex flex-col items-center justify-center shrink-0 shadow-lg relative">
                  <div className="absolute -top-2 flex gap-4">
                    <span className="w-2 h-4 rounded-full bg-[#EBECD0]" />
                    <span className="w-2 h-4 rounded-full bg-[#EBECD0]" />
                  </div>
                  <span className="text-[19px] sm:text-[22px] font-black text-white leading-none tracking-tight">
                    20
                  </span>
                  <span className="text-[19px] sm:text-[22px] font-black text-white leading-none tracking-tight">
                    26
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setShowYearBanner(false)}
                aria-label="Dismiss banner"
                className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-[#4A4844] hover:bg-[#5E5B56] text-white flex items-center justify-center shadow cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* 2. Puzzles Row (Wide Hero Card + Daily Puzzle Card) */}
          <div className="grid grid-cols-[1fr_132px] sm:grid-cols-[1fr_168px] gap-3">
            {/* Primary Puzzles Hero */}
            <div
              onClick={onOpenPuzzles}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onOpenPuzzles()}
              className="relative rounded-2xl overflow-hidden p-4 sm:p-5 min-h-[168px] flex flex-col justify-between cursor-pointer border border-white/10 shadow-md"
              style={{
                background:
                  'linear-gradient(135deg, #2E4860 0%, #3E5468 48%, #2C3E50 100%)',
              }}
            >
              {/* Decorative subtle grid */}
              <div
                className="absolute inset-0 opacity-20 pointer-events-none"
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #8DA6BC 25%, transparent 25%), linear-gradient(-45deg, #8DA6BC 25%, transparent 25%)',
                  backgroundSize: '42px 42px',
                }}
              />
              {/* Green Pawn graphic */}
              <svg
                viewBox="0 0 40 44"
                className="absolute right-4 sm:right-6 top-3 w-16 h-20 sm:w-20 sm:h-24 drop-shadow-[0_10px_14px_rgba(0,0,0,0.45)] pointer-events-none"
                aria-hidden="true"
              >
                <path
                  d="M20 4c-3.3 0-6 2.7-6 6 0 1.3.4 2.5 1.1 3.5-2.6 1.6-4.4 4.5-4.4 7.8 0 2.8 1.2 5.3 3.2 7C9.4 30 5.5 34.7 5.5 41h29c0-6.3-3.9-11-8.4-12.7 2-1.7 3.2-4.2 3.2-7 0-3.3-1.8-6.2-4.4-7.8.7-1 1.1-2.2 1.1-3.5 0-3.3-2.7-6-6-6z"
                  fill="#81B64C"
                  stroke="#45753C"
                  strokeWidth="1.6"
                />
              </svg>

              <div className="relative flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg bg-[#5C8BB0]/45 border border-white/20 flex items-center justify-center">
                  <Puzzle className="w-5 h-5 text-white" />
                </span>
                <span className="text-[20px] sm:text-[22px] font-extrabold text-white tracking-tight">
                  Puzzles
                </span>
              </div>

              <div className="relative flex items-end justify-between gap-3 pt-6">
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="font-mono text-[13px] font-bold text-white tabular-nums">
                    {ratings.puzzle.toLocaleString()}
                  </div>
                  <div className="h-3.5 rounded-full bg-black/35 overflow-hidden p-0.5 max-w-[200px]">
                    <div
                      className="h-full rounded-full bg-[#81B64C]"
                      style={{ width: `${Math.min(100, Math.max(25, ((ratings.puzzle - 400) / 1800) * 100))}%` }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenPuzzles();
                  }}
                  className="px-5 h-10 rounded-lg bg-[#81B64C] hover:bg-[#95BB4A] border-b-[3px] border-[#45753C] text-white font-extrabold text-sm cursor-pointer shrink-0 shadow"
                >
                  Solve!
                </button>
              </div>
            </div>

            {/* Daily Puzzle Secondary Card */}
            <button
              type="button"
              onClick={onOpenPuzzles}
              className="rounded-2xl bg-[#3B3935] hover:bg-[#45423E] p-3 flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-colors border border-white/5 shadow-md"
            >
              <div className="w-12 h-12 rounded-xl bg-[#81B64C] border-b-[3px] border-[#45753C] flex items-center justify-center shadow">
                <Puzzle className="w-6 h-6 text-white" />
              </div>
              <div className="text-[13px] font-bold text-white leading-tight">Daily Puzzle</div>
              <div className="text-[11px] text-[#BABABA] tabular-nums">Streak: {streak}</div>
            </button>
          </div>

          {/* 3. Recommended Match */}
          {showRecommended && (
            <section className="space-y-2.5">
              <h2 className="text-[14px] font-bold text-white">Recommended Match</h2>
              <div className="relative bg-[#3B3935] rounded-2xl p-2.5 flex items-center gap-3 border border-white/5">
                <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0">
                  <MiniPawnAvatar checkerboard />
                </div>

                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[14px] font-bold text-white truncate">
                      {recommendedBot.name}
                    </span>
                    <span className="text-[10px] font-mono font-bold px-1 rounded-[3px] bg-[#262421] text-[#BABABA]">
                      PL
                    </span>
                  </div>
                  <div className="text-[12px] text-[#BABABA] flex items-center gap-1.5 tabular-nums">
                    <span>{recommendedBot.elo}</span>
                    <span>·</span>
                    <Sun className="w-3 h-3 text-[#F0B429]" />
                    <span>{formatTimeControlPretty(selectedPreset)}</span>
                  </div>
                  <div className="inline-flex items-center px-2 py-0.5 rounded-[4px] bg-[#4D6B33] text-[#C8EA9D] text-[10px] font-extrabold tracking-wide uppercase mt-0.5">
                    Recent Opponent
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onStartGame({ bot: recommendedBot, preset: selectedPreset })}
                  aria-label={`Challenge ${recommendedBot.name}`}
                  className="w-12 h-12 rounded-xl bg-[#81B64C] hover:bg-[#95BB4A] border-b-[3px] border-[#45753C] text-white flex items-center justify-center shrink-0 cursor-pointer shadow"
                >
                  <Plus className="w-6 h-6" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowRecommended(false)}
                  aria-label="Dismiss recommended match"
                  className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-[#52504B] hover:bg-[#66635E] text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </section>
          )}

          {/* 4. Ratings Live Horizontal Strip (6 cards matching video: Rapid, Daily, Blitz, Bullet, Puzzles, All Stats) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-extrabold text-white tracking-tight">Ratings</h2>
              <button
                type="button"
                onClick={() => onOpenRatingsModal('all')}
                className="text-[13px] font-bold text-[#BABABA] hover:text-white cursor-pointer transition-colors"
              >
                View All
              </button>
            </div>
            <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1 snap-x snap-mandatory">
              {(
                [
                  { mode: 'rapid' as StatsMode, label: 'Rapid', score: ratings.rapid, Icon: Clock, color: '#81B64C', fill: false },
                  { mode: 'daily' as StatsMode, label: 'Daily', score: ratings.daily, Icon: Sun, color: '#E8B54C', fill: false },
                  { mode: 'blitz' as StatsMode, label: 'Blitz', score: ratings.blitz, Icon: Zap, color: '#F7C631', fill: true },
                  { mode: 'bullet' as StatsMode, label: 'Bullet', score: ratings.bullet, Icon: Flame, color: '#E8882B', fill: true },
                  { mode: 'puzzles' as StatsMode, label: 'Puzzles', score: ratings.puzzle, Icon: Puzzle, color: '#E3892B', fill: false },
                ]
              ).map(({ mode, label, score, Icon, color, fill }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onOpenRatingsModal(mode)}
                  className="snap-start shrink-0 w-[104px] sm:w-[114px] flex-1 min-w-[98px] rounded-[14px] bg-[#363430] hover:bg-[#403D38] active:translate-y-[1px] py-3.5 px-2.5 flex flex-col items-center justify-center gap-2 cursor-pointer transition-all border border-white/[0.06] border-b-[3px] border-b-[#23211E] shadow-[0_4px_12px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.06)]"
                >
                  <span style={{ color }}>
                    <Icon
                      className="w-7 h-7 drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)]"
                      fill={fill ? color : 'none'}
                    />
                  </span>
                  <div className="flex flex-col items-center gap-1">
                    <span className="font-mono text-[17px] font-black text-white tabular-nums leading-none tracking-tight">
                      {score}
                    </span>
                    <span className="text-[11.5px] font-semibold text-[#A9A6A0] leading-none">
                      {label}
                    </span>
                  </div>
                </button>
              ))}

              <button
                type="button"
                onClick={() => onOpenRatingsModal('all')}
                className="snap-start shrink-0 w-[104px] sm:w-[114px] flex-1 min-w-[98px] rounded-[14px] bg-[#363430] hover:bg-[#403D38] active:translate-y-[1px] py-3.5 px-2.5 flex flex-col items-center justify-center gap-2 cursor-pointer transition-all border border-white/[0.06] border-b-[3px] border-b-[#23211E] shadow-[0_4px_12px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.06)]"
              >
                <BarChart3 className="w-7 h-7 text-[#6CA2D6] drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)]" />
                <span className="text-[13px] font-extrabold text-[#78B0E6] leading-none mt-1">
                  All Stats
                </span>
              </button>
            </div>
          </section>

          {/* 5. Friends Row (exact match to video frames 0:00 & 0:33: Find Friends | Challenge | Share Profile — ZERO bots!) */}
          <section className="space-y-2.5">
            <h2 className="text-[15px] font-extrabold text-white tracking-tight">Friends</h2>
            <div className="grid grid-cols-3 gap-2.5">
              {/* Find Friends */}
              <button
                type="button"
                onClick={() => onOpenFriendMatch('menu')}
                className="rounded-[14px] bg-[#363430] hover:bg-[#403D38] active:translate-y-[1px] p-4 min-h-[118px] flex flex-col items-center justify-center gap-3 cursor-pointer border border-white/[0.06] border-b-[3px] border-b-[#23211E] transition-all"
              >
                <div className="w-12 h-12 rounded-full bg-[#4A5E73]/55 flex items-center justify-center">
                  <Search className="w-6 h-6 text-[#A3C4E0]" />
                </div>
                <span className="text-[13px] font-extrabold text-white text-center leading-tight">
                  Find Friends
                </span>
              </button>

              {/* Challenge */}
              <button
                type="button"
                onClick={() => onOpenFriendMatch('challenge')}
                className="rounded-[14px] bg-[#363430] hover:bg-[#403D38] active:translate-y-[1px] p-4 min-h-[118px] flex flex-col items-center justify-center gap-3 cursor-pointer border border-white/[0.06] border-b-[3px] border-b-[#23211E] transition-all"
              >
                <div className="w-12 h-12 rounded-full bg-[#E8B54C]/18 flex items-center justify-center">
                  <Swords className="w-6 h-6 text-[#E8B54C]" />
                </div>
                <span className="text-[13px] font-extrabold text-white text-center leading-tight">
                  Challenge
                </span>
              </button>

              {/* Share Profile (QR Code) */}
              <button
                type="button"
                onClick={() => onOpenFriendMatch('qr')}
                className="rounded-[14px] bg-[#363430] hover:bg-[#403D38] active:translate-y-[1px] p-4 min-h-[118px] flex flex-col items-center justify-center gap-3 cursor-pointer border border-white/[0.06] border-b-[3px] border-b-[#23211E] transition-all"
              >
                <div className="w-12 h-12 rounded-lg bg-[#81B64C]/22 flex items-center justify-center">
                  <QrCode className="w-7 h-7 text-[#81B64C]" />
                </div>
                <span className="text-[13px] font-extrabold text-white text-center leading-tight">
                  Share Profile
                </span>
              </button>
            </div>
          </section>

          {/* 6. Game History Timeline */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] font-bold text-white">Game History</h2>
                <span className="px-2 py-0.5 rounded-full bg-[#3B3935] text-[11px] font-mono font-bold text-[#BABABA] tabular-nums">
                  {history.length}
                </span>
              </div>
              <span className="text-[12px] font-bold text-[#BABABA]">Accuracy</span>
            </div>

            <div className="rounded-xl overflow-hidden bg-[#2A2825] border border-white/5 divide-y divide-[#3D3B38]">
              {history.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onReviewHistory(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onReviewHistory(item);
                    }
                  }}
                  aria-label={`Open Game Review vs ${item.opponentName}`}
                  className="px-3 py-2.5 flex items-center gap-3 hover:bg-white/[0.05] cursor-pointer transition-colors"
                >
                  <CategoryIcon category={item.category} className="w-4 h-4 shrink-0" />
                  <div className="w-8 h-8 rounded-[4px] overflow-hidden shrink-0">
                    <MiniPawnAvatar />
                  </div>
                  <div className="flex-1 min-w-0 flex items-center gap-1.5">
                    <span className="text-[13px] font-bold text-white truncate">
                      {item.opponentName}
                    </span>
                    <span className="text-[12px] text-[#BABABA] tabular-nums">
                      ({item.opponentElo})
                    </span>
                    <span className="text-[9px] font-mono font-bold px-1 rounded-[2px] bg-[#3B3935] text-[#BABABA]">
                      {item.flag}
                    </span>
                  </div>

                  {/* Result badge (+ / - / =) */}
                  <span
                    className={`w-4 h-4 rounded-[3px] flex items-center justify-center shrink-0 text-white ${
                      item.result === 'win'
                        ? 'bg-[#81B64C]'
                        : item.result === 'loss'
                          ? 'bg-[#CA3431]'
                          : 'bg-[#75726D]'
                    }`}
                  >
                    {item.result === 'win' ? (
                      <Plus className="w-3 h-3 stroke-[3]" />
                    ) : item.result === 'loss' ? (
                      <Minus className="w-3 h-3 stroke-[3]" />
                    ) : (
                      <span className="text-[10px] font-black leading-none">=</span>
                    )}
                  </span>

                  {/* Accuracy / Review Star Button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onReviewHistory(item);
                    }}
                    aria-label={`Review game vs ${item.opponentName}`}
                    className="w-9 h-9 rounded-lg bg-[#81B64C] hover:bg-[#95BB4A] border-b-2 border-[#45753C] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center">
                      <Star className="w-3 h-3 text-[#81B64C] fill-[#81B64C]" />
                    </span>
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
