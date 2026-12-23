import React from 'react';
import {
  Bot,
  Code2,
  Eye,
  Microscope,
  Play,
  Volume2,
} from 'lucide-react';
import {
  BOARD_PALETTES,
  type AppThemeMode,
  type BoardPaletteId,
  type ThemePalette,
} from '../theme/designTokens';
import {
  playSound,
  warmUpAudioEngine,
  type SoundEvent,
} from '../engine/soundEngine';
import { triggerHapticEvent } from '../engine/haptics';

export interface FeaturedWatchGame {
  id: string;
  event: string;
  white: string;
  whiteElo: number;
  black: string;
  blackElo: number;
  result: string;
  opening: string;
  pgn: string;
}

export const FEATURED_WATCH_GAMES: FeaturedWatchGame[] = [
  {
    id: 'opera-1858',
    event: 'Opera House Classic',
    white: 'Paul Morphy',
    whiteElo: 2690,
    black: 'Duke Karl / Count Isouard',
    blackElo: 2150,
    result: '1-0',
    opening: 'Philidor Defense (C41)',
    pgn: '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0',
  },
  {
    id: 'immortal-1851',
    event: 'London Immortal',
    white: 'Adolf Anderssen',
    whiteElo: 2600,
    black: 'Lionel Kieseritzky',
    blackElo: 2480,
    result: '1-0',
    opening: "King's Gambit (C33)",
    pgn: '1. e4 e5 2. f4 exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5 8. Nh4 Qg5 9. Nf5 c6 10. g4 Nf6 11. Rg1 cxb5 12. h4 Qg6 13. h5 Qg5 14. Qf3 Ng8 15. Bxf4 Qf6 16. Nc3 Bc5 17. Nd5 Qxb2 18. Bd6 Bxg1 19. e5 Qxa1+ 20. Ke2 Na6 21. Nxg7+ Kd8 22. Qf6+ Nxf6 23. Be7# 1-0',
  },
  {
    id: 'century-1956',
    event: 'Game of the Century',
    white: 'Donald Byrne',
    whiteElo: 2510,
    black: 'Bobby Fischer',
    blackElo: 2650,
    result: '0-1',
    opening: 'Grünfeld Defense (D92)',
    pgn: '1. Nf3 Nf6 2. c4 g6 3. Nc3 Bg7 4. d4 O-O 5. Bf4 d5 6. Qb3 dxc4 7. Qxc4 c6 8. e4 Nbd7 9. Rd1 Nb6 10. Qc5 Bg4 11. Bg5 Na4 12. Qa3 Nxc3 13. bxc3 Nxe4 14. Bxe7 Qb6 15. Bc4 Nxc3 16. Bc5 Rfe8+ 17. Kf1 Be6 18. Bxb6 Bxc4+ 19. Kg1 Ne2+ 20. Kf1 Nxd4+ 0-1',
  },
];

export const WatchView: React.FC<{
  onWatchGame: (game: FeaturedWatchGame) => void;
}> = ({ onWatchGame }) => (
  <div className="w-full max-w-[920px] mx-auto px-4 py-5 space-y-4">
    <div>
      <h1 className="text-xl font-extrabold text-white tracking-tight">Watch Featured Games</h1>
      <p className="text-xs text-[#BABABA] mt-0.5">
        Replay iconic master encounters move-by-move with live evaluation and Multi-PV arrows.
      </p>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      {FEATURED_WATCH_GAMES.map((game) => (
        <div
          key={game.id}
          className="rounded-2xl bg-[#262421] border border-[#3D3B38] p-4 flex flex-col justify-between gap-4"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#81B64C]">
                <Eye className="w-3.5 h-3.5" /> Featured
              </span>
              <span className="text-[11px] font-mono font-bold text-[#BABABA]">{game.result}</span>
            </div>
            <h2 className="text-sm font-extrabold text-white leading-snug">{game.event}</h2>
            <p className="text-[11px] text-[#8B8987]">{game.opening}</p>
            <div className="text-xs text-[#E8E6E3] space-y-1 pt-1">
              <div className="flex justify-between gap-2">
                <span className="truncate font-semibold">{game.white}</span>
                <span className="font-mono text-[#BABABA]">{game.whiteElo}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="truncate font-semibold">{game.black}</span>
                <span className="font-mono text-[#BABABA]">{game.blackElo}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onWatchGame(game)}
            className="w-full h-10 rounded-lg bg-[#81B64C] hover:bg-[#95BB4A] border-b-[3px] border-[#45753C] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" /> Watch Replay
          </button>
        </div>
      ))}
    </div>
  </div>
);

interface MoreMenuViewProps {
  palette: ThemePalette;
  themeMode: AppThemeMode;
  boardPalette: BoardPaletteId;
  pieceSet: 'neo' | 'classic';
  evalBarMode: 'vertical' | 'horizontal' | 'both' | 'off';
  soundEnabled: boolean;
  foleyVolume: number;
  alertVolume: number;
  hapticsEnabled: boolean;
  onChangeTheme: (mode: AppThemeMode) => void;
  onChangeBoardPalette: (id: BoardPaletteId) => void;
  onChangePieceSet: (set: 'neo' | 'classic') => void;
  onChangeEvalBarMode: (mode: 'vertical' | 'horizontal' | 'both' | 'off') => void;
  onToggleSound: () => void;
  onChangeFoley: (v: number) => void;
  onChangeAlert: (v: number) => void;
  onToggleHaptics: () => void;
  onOpenAnalysis: () => void;
  onOpenBots: () => void;
  onOpenSpecs: () => void;
}

export const MoreMenuView: React.FC<MoreMenuViewProps> = ({
  palette,
  themeMode,
  boardPalette,
  pieceSet,
  evalBarMode,
  soundEnabled,
  foleyVolume,
  alertVolume,
  hapticsEnabled,
  onChangeTheme,
  onChangeBoardPalette,
  onChangePieceSet,
  onChangeEvalBarMode,
  onToggleSound,
  onChangeFoley,
  onChangeAlert,
  onToggleHaptics,
  onOpenAnalysis,
  onOpenBots,
  onOpenSpecs,
}) => (
  <div className="w-full max-w-[780px] mx-auto px-4 py-5 space-y-5">
    <div>
      <h1 className="text-xl font-extrabold" style={{ color: palette.textPrimary }}>
        More & Settings
      </h1>
      <p className="text-xs mt-0.5" style={{ color: palette.textSecondary }}>
        Board appearance, procedural audio mixer, haptics, and tools.
      </p>
    </div>

    {/* Quick Tools */}
    <section className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
      <button
        type="button"
        onClick={onOpenAnalysis}
        className="p-4 rounded-xl border text-left flex items-center gap-3 cursor-pointer hover:brightness-105"
        style={{ backgroundColor: palette.surfaceElevated, borderColor: palette.divider }}
      >
        <Microscope className="w-5 h-5 shrink-0" style={{ color: palette.accentGreen }} />
        <div>
          <div className="text-xs font-bold" style={{ color: palette.textPrimary }}>Analysis Board</div>
          <div className="text-[11px]" style={{ color: palette.textSecondary }}>Multi-PV & PGN</div>
        </div>
      </button>
      <button
        type="button"
        onClick={onOpenBots}
        className="p-4 rounded-xl border text-left flex items-center gap-3 cursor-pointer hover:brightness-105"
        style={{ backgroundColor: palette.surfaceElevated, borderColor: palette.divider }}
      >
        <Bot className="w-5 h-5 shrink-0 text-[#87BFFF]" />
        <div>
          <div className="text-xs font-bold" style={{ color: palette.textPrimary }}>Bot Roster</div>
          <div className="text-[11px]" style={{ color: palette.textSecondary }}>450–3150 Elo</div>
        </div>
      </button>
      <button
        type="button"
        onClick={onOpenSpecs}
        className="p-4 rounded-xl border text-left flex items-center gap-3 cursor-pointer hover:brightness-105"
        style={{ backgroundColor: palette.surfaceElevated, borderColor: palette.divider }}
      >
        <Code2 className="w-5 h-5 shrink-0 text-[#F7C631]" />
        <div>
          <div className="text-xs font-bold" style={{ color: palette.textPrimary }}>Compose Specs</div>
          <div className="text-[11px]" style={{ color: palette.textSecondary }}>M3 & rAF contracts</div>
        </div>
      </button>
    </section>

    {/* Theme & Board */}
    <section
      className="rounded-2xl border p-4 space-y-3"
      style={{ backgroundColor: palette.surfaceElevated, borderColor: palette.divider }}
    >
      <h2 className="text-sm font-bold" style={{ color: palette.textPrimary }}>Appearance</h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => onChangeTheme(themeMode === 'dark' ? 'light' : 'dark')}
          className="h-11 rounded-lg border text-xs font-semibold cursor-pointer"
          style={{ backgroundColor: palette.surfaceRecessed, borderColor: palette.divider, color: palette.textPrimary }}
        >
          Theme: {themeMode === 'dark' ? 'Dark' : 'Light'}
        </button>
        <button
          type="button"
          onClick={() => onChangePieceSet(pieceSet === 'neo' ? 'classic' : 'neo')}
          className="h-11 rounded-lg border text-xs font-semibold cursor-pointer"
          style={{ backgroundColor: palette.surfaceRecessed, borderColor: palette.divider, color: palette.textPrimary }}
        >
          Pieces: {pieceSet === 'neo' ? 'Neo' : 'Classic'}
        </button>
        <select
          value={boardPalette}
          onChange={(e) => onChangeBoardPalette(e.target.value as BoardPaletteId)}
          className="h-11 px-2.5 rounded-lg border text-xs"
          style={{ backgroundColor: palette.surfaceRecessed, borderColor: palette.divider, color: palette.textPrimary }}
          aria-label="Board palette"
        >
          {(Object.keys(BOARD_PALETTES) as BoardPaletteId[]).map((id) => (
            <option key={id} value={id}>{BOARD_PALETTES[id].name}</option>
          ))}
        </select>
        <select
          value={evalBarMode}
          onChange={(e) => onChangeEvalBarMode(e.target.value as 'vertical' | 'horizontal' | 'both' | 'off')}
          className="h-11 px-2.5 rounded-lg border text-xs"
          style={{ backgroundColor: palette.surfaceRecessed, borderColor: palette.divider, color: palette.textPrimary }}
          aria-label="Evaluation bar layout"
        >
          <option value="vertical">Eval: Vertical</option>
          <option value="horizontal">Eval: Horizontal</option>
          <option value="both">Eval: Both</option>
          <option value="off">Eval: Off</option>
        </select>
      </div>
    </section>

    {/* Procedural Audio & Haptics */}
    <section
      className="rounded-2xl border p-4 space-y-3"
      style={{ backgroundColor: palette.surfaceElevated, borderColor: palette.divider }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold inline-flex items-center gap-2" style={{ color: palette.textPrimary }}>
          <Volume2 className="w-4 h-4" style={{ color: palette.accentGreen }} />
          Procedural Audio & Haptics
        </h2>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onToggleSound}
            className="px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer"
            style={{
              borderColor: soundEnabled ? palette.accentGreen : palette.divider,
              color: palette.textPrimary,
            }}
          >
            Audio: {soundEnabled ? 'On' : 'Muted'}
          </button>
          <button
            type="button"
            onClick={onToggleHaptics}
            className="px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer"
            style={{
              borderColor: hapticsEnabled ? palette.accentGreen : palette.divider,
              color: palette.textPrimary,
            }}
          >
            Haptics: {hapticsEnabled ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="space-y-1 text-xs">
          <div className="flex justify-between" style={{ color: palette.textSecondary }}>
            <span>Board Foley Volume</span>
            <span className="font-mono tabular-nums">{Math.round(foleyVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(foleyVolume * 100)}
            disabled={!soundEnabled}
            onChange={(e) => onChangeFoley(Number(e.target.value) / 100)}
            className="w-full accent-[#81B64C] cursor-pointer"
          />
        </label>
        <label className="space-y-1 text-xs">
          <div className="flex justify-between" style={{ color: palette.textSecondary }}>
            <span>Event Alerts Volume</span>
            <span className="font-mono tabular-nums">{Math.round(alertVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(alertVolume * 100)}
            disabled={!soundEnabled}
            onChange={(e) => onChangeAlert(Number(e.target.value) / 100)}
            className="w-full accent-[#81B64C] cursor-pointer"
          />
        </label>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 pt-1">
        {(
          [
            ['move-self', 'Move Self', 'move'],
            ['move-opponent', 'Move Opp', 'move'],
            ['capture', 'Capture', 'capture'],
            ['castle', 'Castle', 'castle'],
            ['premove', 'Premove', 'premove'],
            ['check', 'Check', 'check'],
            ['promote', 'Promote', 'promote'],
            ['victory', 'Victory', 'checkmate'],
            ['defeat', 'Defeat', 'checkmate'],
            ['draw', 'Draw', 'move'],
            ['illegal', 'Illegal', 'illegal'],
            ['gamestart', 'Start', 'move'],
            ['lowtime', 'Low Time', 'move'],
          ] as const
        ).map(([ev, label, hap]: readonly [SoundEvent, string, 'move' | 'capture' | 'castle' | 'premove' | 'check' | 'promote' | 'checkmate' | 'illegal']) => (
          <button
            key={ev}
            type="button"
            onClick={() => {
              warmUpAudioEngine();
              playSound(ev, { force: true, fileIndex: Math.floor(Math.random() * 8) });
              triggerHapticEvent(hap, hapticsEnabled);
            }}
            className="h-9 rounded-md border text-[11px] font-medium cursor-pointer hover:brightness-110"
            style={{ backgroundColor: palette.surfaceRecessed, borderColor: palette.divider, color: palette.textPrimary }}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        className="mt-2 pt-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]"
        style={{ borderColor: palette.divider, color: palette.textSecondary }}
      >
        <span>
          Critical-only haptics: <strong style={{ color: palette.textPrimary }}>Capture (25ms)</strong> ·{' '}
          <strong style={{ color: palette.textPrimary }}>Check (30-40-30ms)</strong> ·{' '}
          <strong style={{ color: palette.textPrimary }}>Promote (20-30-40ms)</strong> ·{' '}
          <strong style={{ color: palette.textPrimary }}>Mate (40-50-80ms)</strong>. Off on moves &amp; castling.
        </span>
        <a
          href="/sound-audition.html"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center px-3 py-1.5 rounded-md font-bold text-white shrink-0 whitespace-nowrap"
          style={{ backgroundColor: palette.accentGreen }}
        >
          Open Audition Harness
        </a>
      </div>
    </section>
  </div>
);
