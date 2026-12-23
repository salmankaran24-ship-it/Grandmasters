import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  Download,
  Flag,
  FlipVertical2,
  Handshake,
  ListOrdered,
  Menu,
  MessageSquare,
  RotateCcw,
  Settings2,
  Trophy,
  X,
} from 'lucide-react';
import {
  type ChessMove,
  type PieceType,
  type Position,
  STARTING_FEN,
  applyMove,
  computeZobristHash,
  exportPgn,
  findKing,
  findMoveByUci,
  generateLegalMovesWithSan,
  getCapturedMaterial,
  getGameStatus,
  isInCheck,
  parseFen,
  toFen,
} from '../../engine/chessEngine';
import { acplToAccuracy, formatEvalScore } from '../../engine/aiEngine';
import {
  FEEDBACK_COLORS,
  classifyBotMoveFeedback,
  computeHumanThinkingDelayMs,
  generateCoachTip,
  stockfishAdapter,
} from '../../engine/stockfishAdapter';
import { playMoveAudio, playSound, resolvePrioritySoundEvent } from '../../engine/soundEngine';
import { triggerHapticEvent } from '../../engine/haptics';
import { formatClockMs } from '../../engine/clock';
import {
  type AssistanceToggles,
  BOT_TIME_CONTROLS,
  type BotGameSettings,
  type BotMoveAnalysis,
  type BotProfile,
  MODE_PRESETS,
  type SavedBotGameRecord,
  calculateCrownPotential,
} from '../../types/botTypes';
import { pickBotChatLine } from '../../data/botRoster';
import { useBotModule } from '../../context/BotModuleContext';
import { ChessBoard, type BoardArrow } from '../ChessBoard';
import { type BoardPaletteId } from '../../theme/designTokens';
import { BotSelector } from './BotSelector';
import { GameSettingsModal } from './GameSettingsModal';
import { BotAvatarBadge } from './BotCard';
import { BotChatBubble } from './BotChatBubble';
import { BotEvalBar } from './BotEvalBar';
import { GameReviewModal } from '../GameReviewModal';
import { AssistanceToolbar } from './AssistanceToolbar';
import type { PvLineDto, ThreatArrowDto } from '../../engine/botEngineWorker';

interface PlayBotsModuleProps {
  boardTheme: BoardPaletteId;
  pieceSet: 'neo' | 'classic';
  showCoords: boolean;
  hapticsEnabled: boolean;
  initialBotId?: string;
  initialMode?: 'challenge' | 'friendly' | 'assisted' | 'custom';
  onExitToHome: () => void;
  onRegisterBackAction?: (handler: (() => void) | null) => void;
}

interface GameOutcome {
  winner: 'player' | 'bot' | 'draw';
  reason: string;
  crownsEarned: 0 | 1 | 2 | 3;
}

const PIECE_GLYPH: Record<PieceType, string> = {
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
  k: '♚',
};

const FIGURINE_MAP: Record<string, string> = {
  K: '♔',
  Q: '♕',
  R: '♖',
  B: '♗',
  N: '♘',
};

function formatFigurineSan(san: string): string {
  const first = san[0];
  if (first && FIGURINE_MAP[first]) {
    return FIGURINE_MAP[first] + san.slice(1);
  }
  return san;
}

export const PlayBotsModule: React.FC<PlayBotsModuleProps> = ({
  boardTheme,
  pieceSet,
  showCoords,
  hapticsEnabled,
  initialBotId,
  initialMode,
  onExitToHome,
  onRegisterBackAction,
}) => {
  const {
    bots,
    settings,
    activeSavedGame,
    adaptiveEloDelta,
    coachElo,
    engineElo,
    getEffectiveBot,
    updateSettings,
    setMode,
    toggleAssistance,
    setCoachElo,
    setEngineElo,
    recordBotGame,
    saveActiveGame,
  } = useBotModule();

  const [view, setView] = useState<'lobby' | 'arena'>('lobby');
  const [selectedBotId, setSelectedBotId] = useState<string>(
    initialBotId ?? 'int-elena'
  );
  const [setupOpen, setSetupOpen] = useState(false);

  // Live Arena State
  const [matchBot, setMatchBot] = useState<BotProfile | null>(null);
  const [matchSettings, setMatchSettings] = useState<BotGameSettings>(settings);
  const [playerColor, setPlayerColor] = useState<'white' | 'black'>('white');
  const [flipped, setFlipped] = useState(false);
  const [initialFen, setInitialFen] = useState(STARTING_FEN);
  const [positions, setPositions] = useState<Position[]>([]);
  const [moves, setMoves] = useState<ChessMove[]>([]);
  const [analyses, setAnalyses] = useState<BotMoveAnalysis[]>([]);
  const [viewPly, setViewPly] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [undosUsed, setUndosUsed] = useState(0);
  const [hintArrow, setHintArrow] = useState<{ from: number; to: number } | null>(null);
  const [whiteMs, setWhiteMs] = useState(600_000);
  const [blackMs, setBlackMs] = useState(600_000);
  const [isUntimed, setIsUntimed] = useState(false);
  const [outcome, setOutcome] = useState<GameOutcome | null>(null);
  const [outcomeDismissed, setOutcomeDismissed] = useState(false);
  const [resignArmed, setResignArmed] = useState(false);
  const [botThinking, setBotThinking] = useState(false);
  const [botMessage, setBotMessage] = useState('');
  const [coachTip, setCoachTip] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [premove, setPremove] = useState<{ from: number; to: number; promotion?: PieceType } | null>(null);
  const [rightTab, setRightTab] = useState<'notation' | 'chat'>('notation');
  const [menuOpen, setMenuOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);

  // Worker analysis outputs
  const [evalScoreCp, setEvalScoreCp] = useState(15);
  const [evalMateIn, setEvalMateIn] = useState<number | null>(null);
  const [pvLines, setPvLines] = useState<PvLineDto[]>([]);
  const [threats, setThreats] = useState<ThreatArrowDto[]>([]);

  const clockAnchorRef = useRef<number>(performance.now());
  const botRequestSeqRef = useRef(0);
  const recordedRef = useRef(false);
  const lastEvalWhiteRef = useRef<number>(15);
  const lastBestSanRef = useRef<string | undefined>(undefined);
  const lastAnalyzedFenRef = useRef<string | null>(null);
  const premoveRef = useRef<{ from: number; to: number; promotion?: PieceType } | null>(null);
  const whiteMsRef = useRef(whiteMs);
  const blackMsRef = useRef(blackMs);
  const movesEndRef = useRef<HTMLDivElement>(null);

  whiteMsRef.current = whiteMs;
  blackMsRef.current = blackMs;
  premoveRef.current = premove;

  // Apply initialMode when routed from "Play Coach" button on Home
  useEffect(() => {
    if (initialMode) {
      setMode(initialMode);
    }
    if (initialBotId) {
      setSelectedBotId(initialBotId);
    }
  }, [initialBotId, initialMode, setMode]);

  const selectedBot = useMemo(
    () => bots.find((b) => b.id === selectedBotId) ?? bots[0],
    [bots, selectedBotId]
  );

  const activeTimeControl = useMemo(
    () =>
      BOT_TIME_CONTROLS.find((t) => t.id === matchSettings.timeControlId) ??
      BOT_TIME_CONTROLS.find((t) => t.id === 'rapid-10-0')!,
    [matchSettings.timeControlId]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2100);
  }, []);

  const currentPos = positions[viewPly] ?? positions[positions.length - 1];
  const livePos = positions[positions.length - 1];
  const isLiveTip = viewPly === moves.length;
  const legalMoves = useMemo(
    () => (currentPos ? generateLegalMovesWithSan(currentPos) : []),
    [currentPos]
  );

  const lastMove = useMemo(() => {
    if (viewPly <= 0) return null;
    const m = moves[viewPly - 1];
    return m ? { from: m.from, to: m.to } : null;
  }, [moves, viewPly]);

  const crownPotential = useMemo(
    () =>
      calculateCrownPotential(
        matchSettings.mode,
        hintsUsed,
        undosUsed,
        matchSettings.assistance
      ),
    [matchSettings.mode, hintsUsed, undosUsed, matchSettings.assistance]
  );

  const captured = useMemo(
    () => (currentPos ? getCapturedMaterial(currentPos) : { whiteCaptured: [], blackCaptured: [], materialDelta: 0 }),
    [currentPos]
  );

  const hashHistory = useMemo(
    () => positions.map((p) => computeZobristHash(p)),
    [positions]
  );

  const buildCurrentPgn = useCallback(
    (resToken: string) => {
      if (!matchBot) return '';
      const whiteName = playerColor === 'white' ? 'You' : matchBot.name;
      const blackName = playerColor === 'black' ? 'You' : matchBot.name;
      return exportPgn(moves, {
        Event: `Play vs. Bots (${MODE_PRESETS[matchSettings.mode].label})`,
        White: whiteName,
        Black: blackName,
        Result: resToken,
        TimeControl: isUntimed
          ? '-'
          : `${activeTimeControl.baseSeconds}+${activeTimeControl.incrementSeconds}`,
        ...(initialFen !== STARTING_FEN ? { FEN: initialFen, SetUp: '1' } : {}),
      });
    },
    [matchBot, playerColor, moves, matchSettings.mode, isUntimed, activeTimeControl, initialFen]
  );

  const finishGame = useCallback(
    (
      winner: 'player' | 'bot' | 'draw',
      reason: string,
      botOverride?: BotProfile,
      skipSound = false
    ) => {
      if (recordedRef.current) return;
      recordedRef.current = true;
      const activeBot = botOverride ?? matchBot;
      if (!activeBot) return;

      const crownsEarned: 0 | 1 | 2 | 3 =
        winner === 'player' ? crownPotential : 0;

      setOutcome({ winner, reason, crownsEarned });
      setOutcomeDismissed(false);
      setBotThinking(false);
      saveActiveGame(null);

      // Bot chat reaction (avoid double-triggering end audio when move resolver already played it)
      if (winner === 'player') {
        setBotMessage(pickBotChatLine(activeBot, 'checkmateLoss'));
        if (!skipSound) playSound('victory');
      } else if (winner === 'bot') {
        setBotMessage(pickBotChatLine(activeBot, 'checkmateWin'));
        if (!skipSound) playSound('defeat');
      } else {
        setBotMessage(pickBotChatLine(activeBot, 'draw'));
        if (!skipSound) playSound('draw');
      }

      // Compute player accuracy from recorded move evaluations
      const playerLosses = analyses
        .filter((_, idx) => {
          const moverWasWhite = idx % 2 === 0;
          return (playerColor === 'white') === moverWasWhite;
        })
        .map((a) => a.cpLoss);
      const avgAcpl =
        playerLosses.length > 0
          ? playerLosses.reduce((s, v) => s + v, 0) / playerLosses.length
          : 28;
      const accuracy = acplToAccuracy(avgAcpl);

      const resToken =
        winner === 'draw'
          ? '1/2-1/2'
          : (winner === 'player') === (playerColor === 'white')
            ? '1-0'
            : '0-1';

      const rec: SavedBotGameRecord = {
        id: `${Date.now()}`,
        botId: activeBot.id,
        botName: activeBot.name,
        botRating: activeBot.rating,
        botTitle: activeBot.title,
        botFlag: activeBot.flag,
        result: winner === 'player' ? 'win' : winner === 'bot' ? 'loss' : 'draw',
        reason,
        mode: matchSettings.mode,
        crownsEarned,
        hintsUsed,
        undosUsed,
        accuracy,
        movesCount: Math.ceil(moves.length / 2),
        timeControlLabel: activeTimeControl.label,
        pgn: buildCurrentPgn(resToken),
        playedAt: new Date().toISOString(),
      };
      recordBotGame(rec);
    },
    [
      matchBot,
      crownPotential,
      analyses,
      playerColor,
      matchSettings.mode,
      hintsUsed,
      undosUsed,
      moves.length,
      activeTimeControl.label,
      buildCurrentPgn,
      recordBotGame,
      saveActiveGame,
    ]
  );

  // Start a new bot match
  const launchBotGame = useCallback(
    (bot: BotProfile, overrideSettings?: BotGameSettings) => {
      const s = overrideSettings ?? settings;
      const effBot = getEffectiveBot(bot);
      const resolvedColor: 'white' | 'black' =
        s.colorChoice === 'random'
          ? Math.random() < 0.5
            ? 'white'
            : 'black'
          : s.colorChoice;
      const tc =
        BOT_TIME_CONTROLS.find((t) => t.id === s.timeControlId) ??
        BOT_TIME_CONTROLS.find((t) => t.id === 'rapid-10-0')!;
      const startFen = s.startFen || STARTING_FEN;
      const parsed = parseFen(startFen).position ?? parseFen(STARTING_FEN).position!;

      botRequestSeqRef.current++;
      recordedRef.current = false;
      setMatchBot(effBot);
      setMatchSettings(s);
      setPlayerColor(resolvedColor);
      setFlipped(resolvedColor === 'black');
      setInitialFen(startFen);
      setPositions([parsed]);
      setMoves([]);
      setAnalyses([]);
      setViewPly(0);
      setHintsUsed(0);
      setUndosUsed(0);
      setHintArrow(null);
      setIsUntimed(tc.baseSeconds === 0);
      setWhiteMs(tc.baseSeconds * 1000);
      setBlackMs(tc.baseSeconds * 1000);
      setOutcome(null);
      setOutcomeDismissed(false);
      setResignArmed(false);
      setBotThinking(false);
      setPvLines([]);
      setThreats([]);
      setEvalScoreCp(15);
      setEvalMateIn(null);
      lastEvalWhiteRef.current = 15;
      lastBestSanRef.current = undefined;
      lastAnalyzedFenRef.current = null;
      activeBotRef.current = effBot;
      setPremove(null);
      premoveRef.current = null;
      setMenuOpen(false);
      setRightTab('notation');
      setBotMessage(pickBotChatLine(effBot, 'gameStart'));
      setCoachTip(
        effBot.category === 'Coaches' || s.mode === 'assisted'
          ? 'Coach Mode ready! Toggle arrows, threats, or ask for hints anytime.'
          : null
      );
      clockAnchorRef.current = performance.now();
      setSetupOpen(false);
      setView('arena');
    },
    [settings, getEffectiveBot]
  );

  // Resume auto-saved game
  const resumeSavedGame = useCallback(() => {
    if (!activeSavedGame) return;
    const baseBot = bots.find((b) => b.id === activeSavedGame.botId);
    if (!baseBot) {
      saveActiveGame(null);
      return;
    }
    const parsed =
      parseFen(activeSavedGame.initialFen).position ??
      parseFen(STARTING_FEN).position!;
    const rebuiltPos: Position[] = [parsed];
    const rebuiltMoves: ChessMove[] = [];
    let cur = parsed;
    for (const uci of activeSavedGame.uciMoves) {
      const m = findMoveByUci(cur, uci);
      if (!m) break;
      const legalWithSan = generateLegalMovesWithSan(cur);
      const rich = legalWithSan.find((lm) => lm.uci === m.uci) ?? m;
      rebuiltMoves.push(rich);
      cur = applyMove(cur, rich);
      rebuiltPos.push(cur);
    }
    const tc =
      BOT_TIME_CONTROLS.find((t) => t.id === activeSavedGame.settings.timeControlId) ??
      BOT_TIME_CONTROLS.find((t) => t.id === 'rapid-10-0')!;

    botRequestSeqRef.current++;
    recordedRef.current = false;
    setMatchBot(getEffectiveBot(baseBot));
    setMatchSettings(activeSavedGame.settings);
    setPlayerColor(activeSavedGame.playerColor);
    setFlipped(activeSavedGame.playerColor === 'black');
    setInitialFen(activeSavedGame.initialFen);
    setPositions(rebuiltPos);
    setMoves(rebuiltMoves);
    setAnalyses([]);
    setViewPly(rebuiltMoves.length);
    setHintsUsed(activeSavedGame.hintsUsed);
    setUndosUsed(activeSavedGame.undosUsed);
    setIsUntimed(tc.baseSeconds === 0);
    setWhiteMs(activeSavedGame.whiteMs);
    setBlackMs(activeSavedGame.blackMs);
    setOutcome(null);
    setOutcomeDismissed(false);
    setHintArrow(null);
    setBotMessage(`Welcome back! Let us continue from move ${Math.floor(rebuiltMoves.length / 2) + 1}.`);
    setCoachTip(null);
    clockAnchorRef.current = performance.now();
    setView('arena');
  }, [activeSavedGame, bots, getEffectiveBot, saveActiveGame]);

  // Persist in-progress game on every move
  useEffect(() => {
    if (view !== 'arena' || !matchBot || outcome || moves.length === 0) return;
    saveActiveGame({
      botId: matchBot.id,
      settings: matchSettings,
      playerColor,
      initialFen,
      uciMoves: moves.map((m) => m.uci),
      hintsUsed,
      undosUsed,
      whiteMs: whiteMsRef.current,
      blackMs: blackMsRef.current,
      savedAt: new Date().toISOString(),
    });
  }, [view, matchBot, outcome, moves, matchSettings, playerColor, initialFen, hintsUsed, undosUsed, saveActiveGame]);

  // Live clock tick
  useEffect(() => {
    if (view !== 'arena' || outcome || isUntimed || moves.length === 0 || !livePos) return;
    clockAnchorRef.current = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const delta = Math.max(0, now - clockAnchorRef.current);
      clockAnchorRef.current = now;
      if (livePos.turn === 'w') {
        setWhiteMs((prev) => {
          const next = Math.max(0, prev - delta);
          if (next === 0 && !recordedRef.current) {
            finishGame(playerColor === 'white' ? 'bot' : 'player', 'Flagged on time');
          }
          return next;
        });
      } else {
        setBlackMs((prev) => {
          const next = Math.max(0, prev - delta);
          if (next === 0 && !recordedRef.current) {
            finishGame(playerColor === 'black' ? 'bot' : 'player', 'Flagged on time');
          }
          return next;
        });
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [view, outcome, isUntimed, moves.length, livePos, playerColor, finishGame]);

  // Commit a move (player or bot)
  const commitMove = useCallback(
    (move: ChessMove, moverIsPlayer: boolean, isPremove = false) => {
      if (!livePos || outcome || !matchBot) return;
      const legalWithSan = generateLegalMovesWithSan(livePos);
      const richMove = legalWithSan.find((m) => m.uci === move.uci) ?? move;
      const nextPos = applyMove(livePos, richMove);
      const nextPositions = [...positions, nextPos];
      const nextMoves = [...moves, richMove];
      const nextHashes = [...hashHistory, computeZobristHash(nextPos)];
      const status = getGameStatus(nextPos, nextHashes);
      const inCheckAfter = isInCheck(nextPos, nextPos.turn);
      const isMate = status.state === 'checkmate';
      const isDraw =
        status.state === 'stalemate' ||
        status.state === 'draw_repetition' ||
        status.state === 'draw_fifty_move' ||
        status.state === 'draw_insufficient';

      // Fischer increment
      if (!isUntimed && moves.length > 0) {
        const incMs = activeTimeControl.incrementSeconds * 1000;
        if (livePos.turn === 'w') setWhiteMs((v) => v + incMs);
        else setBlackMs((v) => v + incMs);
      }

      setPositions(nextPositions);
      setMoves(nextMoves);
      setViewPly(nextMoves.length);
      setHintArrow(null);
      clockAnchorRef.current = performance.now();

      // Exact video-extracted sound + critical-events-only haptics
      const outcomeKind: 'victory' | 'defeat' | 'draw' | undefined = isMate
        ? moverIsPlayer
          ? 'victory'
          : 'defeat'
        : isDraw
          ? 'draw'
          : undefined;
      const soundEv = resolvePrioritySoundEvent({
        isSelf: moverIsPlayer,
        isCapture: Boolean(richMove.captured),
        isCastle: Boolean(richMove.isCastling),
        isPromotion: Boolean(richMove.promotion),
        isCheck: inCheckAfter,
        isCheckmate: isMate,
        isDraw,
        isPremove,
        outcome: outcomeKind,
        fileIndex: richMove.to % 8,
      });
      playSound(soundEv, { fileIndex: richMove.to % 8 });
      triggerHapticEvent(
        isMate
          ? 'checkmate'
          : inCheckAfter
            ? 'check'
            : richMove.promotion
              ? 'promote'
              : richMove.captured
                ? 'capture'
                : richMove.isCastling
                  ? 'castle'
                  : 'move',
        hapticsEnabled
      );

      // Evaluate move delta asynchronously for Feedback badges & Coach tips
      const prevWhiteCp = lastEvalWhiteRef.current;
      const prevBestSan = lastBestSanRef.current;
      const moverSign = livePos.turn === 'w' ? 1 : -1;
      const nextPly = nextMoves.length;

      const nextFen = toFen(nextPos);
      lastAnalyzedFenRef.current = nextFen;

      void stockfishAdapter.analyzePosition(nextFen, 2, 3).then((res) => {
        const newWhiteCp = res.scoreCp;
        lastEvalWhiteRef.current = newWhiteCp;
        lastBestSanRef.current = res.lines[0]?.san;
        setEvalScoreCp(newWhiteCp);
        setEvalMateIn(res.mateIn);
        setPvLines(res.lines);
        setThreats(res.threats);

        const cpLoss = Math.max(0, (prevWhiteCp - newWhiteCp) * moverSign);
        const badge = classifyBotMoveFeedback(cpLoss);
        const tip =
          moverIsPlayer &&
          (matchBot.category === 'Coaches' ||
            matchSettings.mode === 'assisted' ||
            matchSettings.assistance.moveFeedback)
            ? generateCoachTip({
                badge,
                playedSan: richMove.san ?? richMove.uci,
                bestSan: prevBestSan,
                cpLoss,
                isCheck: inCheckAfter,
                isCapture: Boolean(richMove.captured),
                isCastle: Boolean(richMove.isCastling),
                ply: nextPly,
              })
            : undefined;

        setAnalyses((prev) => [
          ...prev,
          {
            ply: nextPly,
            san: richMove.san ?? richMove.uci,
            uci: richMove.uci,
            cpLoss,
            badge,
            bestSan: prevBestSan,
            coachTip: tip,
            evalAfterCp: newWhiteCp,
            mateIn: res.mateIn,
          },
        ]);

        if (moverIsPlayer && tip) {
          setCoachTip(tip);
        }

        if (moverIsPlayer && !isMate && !isDraw) {
          if (badge === 'Blunder') {
            setBotMessage(pickBotChatLine(matchBot, 'blunder'));
          } else if (badge === 'Best' && nextPly > 4) {
            setBotMessage(pickBotChatLine(matchBot, 'goodMove'));
          }
        }
      });

      // Immediate bot reaction on captures/checks
      if (!isMate && !isDraw) {
        if (inCheckAfter) {
          setBotMessage(pickBotChatLine(matchBot, 'check'));
        } else if (richMove.captured && Math.random() < 0.55) {
          setBotMessage(pickBotChatLine(matchBot, 'capture'));
        }
      }

      if (isMate) {
        setPremove(null);
        premoveRef.current = null;
        finishGame(moverIsPlayer ? 'player' : 'bot', 'Checkmate', matchBot, true);
      } else if (status.state === 'stalemate') {
        setPremove(null);
        premoveRef.current = null;
        finishGame('draw', 'Stalemate', matchBot, true);
      } else if (status.state === 'draw_repetition') {
        setPremove(null);
        premoveRef.current = null;
        finishGame('draw', 'Threefold Repetition', matchBot, true);
      } else if (status.state === 'draw_fifty_move') {
        setPremove(null);
        premoveRef.current = null;
        finishGame('draw', '50-Move Rule', matchBot, true);
      } else if (status.state === 'draw_insufficient') {
        setPremove(null);
        premoveRef.current = null;
        finishGame('draw', 'Insufficient Material', matchBot, true);
      } else if (!moverIsPlayer && premoveRef.current) {
        // Instant 0ms Chess.com premove execution when the bot finishes its turn!
        const pm = premoveRef.current;
        premoveRef.current = null;
        setPremove(null);
        const nextLegal = generateLegalMovesWithSan(nextPos);
        const match = nextLegal.find(
          (m) =>
            m.from === pm.from &&
            m.to === pm.to &&
            (!m.promotion || m.promotion === (pm.promotion ?? 'q'))
        );
        if (match) {
          window.setTimeout(() => {
            commitMoveRef.current(match, true, true);
          }, 0);
        }
      }
    },
    [
      livePos,
      outcome,
      matchBot,
      positions,
      moves,
      hashHistory,
      isUntimed,
      activeTimeControl.incrementSeconds,
      hapticsEnabled,
      matchSettings.mode,
      matchSettings.assistance.moveFeedback,
      finishGame,
    ]
  );

  const commitMoveRef = useRef(commitMove);
  commitMoveRef.current = commitMove;

  const activeBotRef = useRef(matchBot);
  activeBotRef.current = matchBot;

  const timeControlRef = useRef({
    isUntimed,
    incrementSeconds: activeTimeControl.incrementSeconds,
    category: activeTimeControl.category,
  });
  timeControlRef.current = {
    isUntimed,
    incrementSeconds: activeTimeControl.incrementSeconds,
    category: activeTimeControl.category,
  };

  // Trigger initial analysis when arena opens or scrubbing history (deduped against commitMove)
  useEffect(() => {
    if (view !== 'arena' || !currentPos) return;
    const fen = toFen(currentPos);
    if (lastAnalyzedFenRef.current === fen) return;
    lastAnalyzedFenRef.current = fen;
    let cancelled = false;
    void stockfishAdapter.analyzePosition(fen, 2, 3).then((res) => {
      if (cancelled) return;
      setEvalScoreCp(res.scoreCp);
      setEvalMateIn(res.mateIn);
      setPvLines(res.lines);
      setThreats(res.threats);
      if (isLiveTip) {
        lastEvalWhiteRef.current = res.scoreCp;
        lastBestSanRef.current = res.lines[0]?.san;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [view, currentPos, isLiveTip]);

  // Bot Turn via Non-Blocking Web Worker + Continuous Think-Time Pacing
  // NOTE: Uses refs for whiteMs/blackMs/commitMove so 100ms clock ticks NEVER cancel the bot move!
  useEffect(() => {
    const bot = activeBotRef.current;
    if (view !== 'arena' || !bot || !livePos || outcome || !isLiveTip) return;
    const turnSide = livePos.turn === 'w' ? 'white' : 'black';
    if (turnSide === playerColor) {
      setBotThinking(false);
      return;
    }

    const seq = ++botRequestSeqRef.current;
    setBotThinking(true);
    if (Math.random() < 0.25) {
      setBotMessage(pickBotChatLine(bot, 'idle'));
    }

    const startTs = performance.now();
    const botRemainingMs = livePos.turn === 'w' ? whiteMsRef.current : blackMsRef.current;
    const effectiveBotElo = bot.isAdaptive
      ? Math.max(0, Math.round(bot.rating + adaptiveEloDelta))
      : bot.rating;
    const tc = timeControlRef.current;

    let timerId: number | null = null;
    let watchdogId: number | null = null;
    let committed = false;

    const finishWithMove = (uci: string | null) => {
      if (committed || seq !== botRequestSeqRef.current) return;
      committed = true;
      if (watchdogId !== null) window.clearTimeout(watchdogId);
      setBotThinking(false);
      if (!uci) return;
      const m = findMoveByUci(livePos, uci);
      if (m) commitMoveRef.current(m, false);
    };

    // Safety watchdog: guarantees the bot never hangs in "Thinking..." even on slow/restricted browsers
    watchdogId = window.setTimeout(() => {
      if (committed || seq !== botRequestSeqRef.current) return;
      const fallbackLegal = generateLegalMovesWithSan(livePos);
      const fallback = fallbackLegal[0];
      finishWithMove(fallback ? fallback.uci : null);
    }, 5500);

    void stockfishAdapter
      .pickBotMove({
        fen: toFen(livePos),
        plyCount: moves.length,
        engineConfig: bot.engineConfig,
        playingStyle: bot.playingStyle,
        adaptiveEloDelta: bot.isAdaptive ? adaptiveEloDelta : 0,
      })
      .then((res) => {
        if (committed || seq !== botRequestSeqRef.current) return;
        const targetDelay = computeHumanThinkingDelayMs({
          elo: effectiveBotElo,
          remainingMs: botRemainingMs,
          incrementMs: tc.isUntimed ? 0 : tc.incrementSeconds * 1000,
          complexity: res.complexity,
          timeControlCategory: tc.category,
        });
        const elapsed = performance.now() - startTs;
        const waitMs = Math.max(0, targetDelay - elapsed);
        timerId = window.setTimeout(() => {
          finishWithMove(res.uci);
        }, waitMs);
      })
      .catch(() => {
        if (committed || seq !== botRequestSeqRef.current) return;
        const fallbackLegal = generateLegalMovesWithSan(livePos);
        finishWithMove(fallbackLegal[0]?.uci ?? null);
      });

    return () => {
      committed = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (watchdogId !== null) window.clearTimeout(watchdogId);
    };
  }, [
    view,
    matchBot?.id,
    livePos,
    outcome,
    isLiveTip,
    playerColor,
    moves.length,
    adaptiveEloDelta,
  ]);

  // Auto-scroll move list
  useEffect(() => {
    movesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [moves.length]);

  const handleHint = async () => {
    if (!livePos || outcome) return;
    const preset = MODE_PRESETS[matchSettings.mode];
    if (preset.hintLimit !== null && hintsUsed >= preset.hintLimit) return;

    setHintsUsed((h) => h + 1);
    const res = await stockfishAdapter.analyzePosition(toFen(livePos), 2, 2);
    const best = res.lines[0];
    if (best) {
      setHintArrow({ from: best.from, to: best.to });
      setCoachTip(`Suggested move: ${best.san} (${formatEvalScore(best.scoreCp, best.mateIn)})`);
      playSound('grab', { fileIndex: best.to % 8 });
    }
  };

  const handleUndo = () => {
    if (moves.length === 0 || outcome) return;
    const preset = MODE_PRESETS[matchSettings.mode];
    if (preset.undoLimit !== null && undosUsed >= preset.undoLimit) return;

    // Undo bot reply + player move when possible so it lands back on player's turn
    const turnSide = livePos.turn === 'w' ? 'white' : 'black';
    const pliesToPop = turnSide === playerColor && moves.length >= 2 ? 2 : 1;
    const newLen = Math.max(0, moves.length - pliesToPop);

    botRequestSeqRef.current++;
    setBotThinking(false);
    setMoves((prev) => prev.slice(0, newLen));
    setPositions((prev) => prev.slice(0, newLen + 1));
    setAnalyses((prev) => prev.slice(0, newLen));
    setViewPly(newLen);
    setUndosUsed((u) => u + 1);
    setHintArrow(null);
    setCoachTip('Takeback applied — try another candidate move!');
    playSound('move-opponent');
  };

  const handleToggleAid = (key: keyof AssistanceToggles) => {
    toggleAssistance(key);
    setMatchSettings((prev) => ({
      ...prev,
      mode: 'custom',
      assistance: {
        ...prev.assistance,
        [key]: !prev.assistance[key],
      },
    }));
  };

  const handleCopyPgn = async () => {
    const resToken = outcome
      ? outcome.winner === 'draw'
        ? '1/2-1/2'
        : (outcome.winner === 'player') === (playerColor === 'white')
          ? '1-0'
          : '0-1'
      : '*';
    const pgn = buildCurrentPgn(resToken);
    try {
      await navigator.clipboard.writeText(pgn);
      showToast('PGN copied to clipboard');
    } catch {
      showToast('PGN ready to download');
    }
  };

  const handleDownloadPgn = () => {
    const resToken = outcome
      ? outcome.winner === 'draw'
        ? '1/2-1/2'
        : (outcome.winner === 'player') === (playerColor === 'white')
          ? '1-0'
          : '0-1'
      : '*';
    const pgn = buildCurrentPgn(resToken);
    const blob = new Blob([pgn], { type: 'application/x-chess-pgn' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bot-${matchBot?.id ?? 'match'}.pgn`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const boardArrows = useMemo<BoardArrow[]>(() => {
    const list: BoardArrow[] = [];
    if (matchSettings.assistance.threatArrows) {
      for (const t of threats) {
        list.push({
          from: t.from,
          to: t.to,
          color: '#CA3431',
          opacity: 0.78,
        });
      }
    }
    if (matchSettings.assistance.suggestionArrows && pvLines[0]) {
      list.push({
        from: pvLines[0].from,
        to: pvLines[0].to,
        color: '#81B64C',
        opacity: 0.85,
        evalBadge: formatEvalScore(pvLines[0].scoreCp, pvLines[0].mateIn),
      });
    }
    if (hintArrow) {
      list.push({
        from: hintArrow.from,
        to: hintArrow.to,
        color: '#81B64C',
        opacity: 0.94,
      });
    }
    return list;
  }, [matchSettings.assistance.threatArrows, matchSettings.assistance.suggestionArrows, threats, pvLines, hintArrow]);

  const boardBadges = useMemo(() => {
    if (!outcome || !currentPos) return [];
    const playerCol = playerColor === 'white' ? 'w' : 'b';
    const botCol = playerCol === 'w' ? 'b' : 'w';
    const pKing = findKing(currentPos, playerCol);
    const bKing = findKing(currentPos, botCol);
    const list: Array<{ sq: number; kind: 'winner' | 'resign' | 'checkmate' | 'draw' }> = [];
    if (outcome.winner === 'player') {
      if (pKing >= 0) list.push({ sq: pKing, kind: 'winner' });
      if (bKing >= 0) list.push({ sq: bKing, kind: outcome.reason === 'Resigned' ? 'resign' : 'checkmate' });
    } else if (outcome.winner === 'bot') {
      if (bKing >= 0) list.push({ sq: bKing, kind: 'winner' });
      if (pKing >= 0) list.push({ sq: pKing, kind: outcome.reason === 'Resigned' ? 'resign' : 'checkmate' });
    } else {
      if (pKing >= 0) list.push({ sq: pKing, kind: 'draw' });
      if (bKing >= 0) list.push({ sq: bKing, kind: 'draw' });
    }
    return list;
  }, [outcome, currentPos, playerColor]);

  useEffect(() => {
    if (!onRegisterBackAction) return;
    if (view === 'arena' && matchBot) {
      onRegisterBackAction(() => {
        if (!outcome) {
          setLeaveConfirmOpen(true);
        } else {
          setView('lobby');
        }
      });
    } else {
      onRegisterBackAction(() => {
        onExitToHome();
      });
    }
    return () => {
      onRegisterBackAction(null);
    };
  }, [onRegisterBackAction, view, matchBot, outcome, onExitToHome]);

  // === LOBBY VIEW ===
  if (view === 'lobby' || !matchBot) {
    return (
      <div className="min-h-[calc(100dvh-58px)] w-full">

        <BotSelector
          selectedBot={selectedBot}
          onSelectBot={(bot) => setSelectedBotId(bot.id)}
          onPlayNow={(bot) => launchBotGame(bot)}
          onOpenSettings={(bot) => {
            setSelectedBotId(bot.id);
            setSetupOpen(true);
          }}
          onResumeSaved={resumeSavedGame}
          onDiscardSaved={() => saveActiveGame(null)}
        />

        <GameSettingsModal
          open={setupOpen}
          bot={selectedBot}
          settings={settings}
          coachElo={coachElo}
          engineElo={engineElo}
          onCoachEloChange={setCoachElo}
          onEngineEloChange={setEngineElo}
          onUpdateSettings={updateSettings}
          onSetMode={setMode}
          onToggleAssistance={toggleAssistance}
          onStartGame={() => launchBotGame(selectedBot)}
          onClose={() => setSetupOpen(false)}
        />
      </div>
    );
  }

  // === SPLIT-SCREEN ARENA VIEW (matches Chess.com iPad landscape video 1:1) ===
  const topSide: 'white' | 'black' = flipped ? 'white' : 'black';
  const bottomSide: 'white' | 'black' = flipped ? 'black' : 'white';

  const renderPlayerBar = (side: 'white' | 'black', compact = false) => {
    const isPlayer = side === playerColor;
    const ms = side === 'white' ? whiteMs : blackMs;
    const isActive = !outcome && livePos?.turn === (side === 'white' ? 'w' : 'b');
    const pieces = side === 'white' ? captured.whiteCaptured : captured.blackCaptured;
    const lead = side === 'white' ? captured.materialDelta : -captured.materialDelta;

    return (
      <div className={`flex items-center justify-between gap-2 ${compact ? 'px-1 py-1.5' : 'px-3.5 py-2.5 bg-[#1C1A1A]'}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          {isPlayer ? (
            <div className="w-9 h-9 rounded-[5px] bg-[#2D2B28] border border-white/10 flex items-center justify-center text-base font-bold text-white shrink-0">
              {side === 'white' ? '♔' : '♚'}
            </div>
          ) : (
            <BotAvatarBadge bot={matchBot} size="sm" />
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 truncate">
              {!isPlayer && matchBot.title !== 'none' && (
                <span className="px-1 py-0.2 rounded-[3px] bg-[#CA3431] text-white text-[9px] font-extrabold leading-tight">
                  {matchBot.title === 'World Champion' ? 'WC' : matchBot.title}
                </span>
              )}
              <span className="text-[13px] font-bold text-white truncate">
                {isPlayer ? 'You' : matchBot.name}
              </span>
              <span className="text-[12px] font-medium text-[#9E9B95] tabular-nums">
                {isPlayer ? '' : `(${matchBot.rating})`}
              </span>
              {!isPlayer && matchBot.flag && (
                <span className="text-[12px] leading-none" aria-hidden="true">
                  {matchBot.flag}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 h-4 overflow-hidden">
              {pieces.length > 0 && (
                <span className="text-[11px] leading-none tracking-[-0.18em] pr-1.5 text-[#BABABA]">
                  {pieces.slice(0, 11).map((p) => PIECE_GLYPH[p]).join('')}
                </span>
              )}
              {lead > 0 && (
                <span className="text-[11px] font-semibold text-[#BABABA] tabular-nums">
                  +{lead}
                </span>
              )}
            </div>
          </div>
        </div>

        <div
          className={`min-w-[74px] h-[34px] px-2.5 rounded-[5px] flex items-center justify-end font-mono text-[15px] font-extrabold tabular-nums shrink-0 transition-colors ${
            !isUntimed && ms < 20_000 && isActive
              ? 'bg-[#CA3431] text-white'
              : isActive
                ? 'bg-[#F6F6F6] text-[#1E1C1A]'
                : 'bg-[#2B2926] text-[#8B8987]'
          }`}
        >
          {isUntimed ? '∞' : formatClockMs(ms)}
        </div>
      </div>
    );
  };

  // Group moves into pairs for Chess.com-style zebra Notation table
  const moveRows: Array<{
    num: number;
    white?: { move: ChessMove; ply: number; analysis?: BotMoveAnalysis };
    black?: { move: ChessMove; ply: number; analysis?: BotMoveAnalysis };
  }> = [];
  for (let i = 0; i < moves.length; i += 2) {
    moveRows.push({
      num: Math.floor(i / 2) + 1,
      white: moves[i]
        ? { move: moves[i], ply: i + 1, analysis: analyses[i] }
        : undefined,
      black: moves[i + 1]
        ? { move: moves[i + 1], ply: i + 2, analysis: analyses[i + 1] }
        : undefined,
    });
  }

  return (
    <div className="w-full min-h-[calc(100dvh-56px)] landscape:h-[calc(100dvh-56px)] lg:h-[calc(100dvh-56px)] bg-[#1C1A1A] flex items-center justify-center p-1.5 sm:p-2.5 relative overflow-x-hidden landscape:overflow-hidden lg:overflow-hidden">
      {/* Main Responsive Split-Screen Layout: stacks on portrait phone, side-by-side on ANY horizontal/landscape screen */}
      <div className="w-full max-w-[1320px] h-full grid grid-cols-1 landscape:grid-cols-[minmax(0,1fr)_minmax(240px,36vw)] lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px] gap-2 landscape:gap-2.5 lg:gap-3 items-stretch">
        {/* LEFT: Pure Flush Square Chessboard (with portrait-only player bars) */}
        <div className="flex flex-col justify-center items-center min-h-0 min-w-0">
          <div className="w-full max-w-[660px] landscape:hidden lg:hidden">
            {renderPlayerBar(topSide, true)}
          </div>

          <div className="flex items-stretch justify-center gap-1.5 w-full max-w-[min(100%,calc(100dvh-74px))] landscape:max-w-[calc(100dvh-68px)] lg:max-w-[calc(100dvh-76px)] aspect-square min-h-0">
            {Boolean(outcome) && (
              <BotEvalBar
                scoreCp={evalScoreCp}
                mateIn={evalMateIn}
                flipped={flipped}
              />
            )}

            <div className="flex-1 min-w-0 aspect-square">
              {currentPos && (
                <ChessBoard
                  position={currentPos}
                  flipped={flipped}
                  theme={boardTheme}
                  pieceSet={pieceSet}
                  showCoords={showCoords}
                  interactive={!outcome && isLiveTip}
                  allowColor={playerColor === 'white' ? 'w' : 'b'}
                  legalMoves={legalMoves}
                  lastMove={lastMove}
                  premove={premove}
                  boardBadges={boardBadges}
                  arrows={boardArrows}
                  hapticsEnabled={hapticsEnabled}
                  onMove={(move) => {
                    setPremove(null);
                    premoveRef.current = null;
                    commitMove(move, true);
                  }}
                  onPremove={(from, to, promotion) => {
                    const next = { from, to, promotion };
                    setPremove(next);
                    premoveRef.current = next;
                  }}
                  onCancelPremove={() => {
                    setPremove(null);
                    premoveRef.current = null;
                  }}
                />
              )}
            </div>
          </div>

          <div className="w-full max-w-[660px] landscape:hidden lg:hidden">
            {renderPlayerBar(bottomSide, true)}
          </div>
        </div>

        {/* RIGHT: Exact Chess.com Panel — Top Player Strip | Notation / Chat | ≡ < > | Bottom Player Strip */}
        <aside className="rounded-[6px] bg-[#1E1C1A] border border-white/[0.06] flex flex-col overflow-hidden min-h-[300px] landscape:min-h-0 lg:min-h-0 h-full relative">
          {/* Top Opponent Player Strip (Horizontal / Landscape / Desktop) */}
          <div className="hidden landscape:block lg:block shrink-0 border-b border-white/[0.06]">
            {renderPlayerBar(topSide)}
          </div>

          {/* Exact Notation | Chat Tab Header */}
          <div className="grid grid-cols-2 shrink-0 bg-[#1A1818] border-b border-white/[0.07]">
            <button
              type="button"
              onClick={() => setRightTab('notation')}
              className={`h-10 text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors border-b-2 ${
                rightTab === 'notation'
                  ? 'text-white border-[#BABABA] bg-[#22201E]'
                  : 'text-[#8B8987] border-transparent hover:text-[#DFDDD9]'
              }`}
            >
              <ListOrdered className="w-3.5 h-3.5" />
              <span>Notation</span>
            </button>
            <button
              type="button"
              onClick={() => setRightTab('chat')}
              className={`h-10 text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors border-b-2 relative ${
                rightTab === 'chat'
                  ? 'text-white border-[#BABABA] bg-[#22201E]'
                  : 'text-[#8B8987] border-transparent hover:text-[#DFDDD9]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Chat</span>
              {botThinking && rightTab === 'notation' && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#81B64C] animate-pulse" />
              )}
            </button>
          </div>

          {/* Tab Content Body */}
          <div className="flex-1 min-h-0 overflow-y-auto bg-[#1E1C1A]">
            {rightTab === 'notation' ? (
              <div className="text-[12px]">
                {moveRows.length === 0 && (
                  <div className="py-12 px-4 text-center text-[11px] text-[#7F7C77]">
                    {playerColor === 'white'
                      ? 'Make your opening move on the board.'
                      : `${matchBot.name} is preparing move 1...`}
                  </div>
                )}
                {moveRows.map((row, idx) => (
                  <div
                    key={row.num}
                    className={`grid grid-cols-[44px_1fr_1fr] items-center px-2 py-1 ${
                      idx % 2 === 1 ? 'bg-[#252320]' : 'bg-[#1E1C1A]'
                    }`}
                  >
                    <span className="text-[#8B8987] text-[11px] font-mono tabular-nums pl-1">
                      {row.num}.
                    </span>
                    {(['white', 'black'] as const).map((col) => {
                      const cell = row[col];
                      if (!cell) return <span key={col} />;
                      const active = viewPly === cell.ply;
                      const badgeMeta =
                        matchSettings.assistance.moveFeedback && cell.analysis
                          ? FEEDBACK_COLORS[cell.analysis.badge]
                          : null;
                      return (
                        <button
                          key={col}
                          type="button"
                          onClick={() => {
                            setViewPly(cell.ply);
                            playMoveAudio(moves[cell.ply - 1], { playerColor });
                          }}
                          className={`px-2 py-1 rounded-[4px] text-left flex items-center justify-between gap-1 cursor-pointer transition-colors font-semibold tracking-tight ${
                            active
                              ? 'bg-[#454340] text-white border-b-2 border-[#BABABA]'
                              : 'text-[#E5E3DF] hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="truncate">
                            {formatFigurineSan(cell.move.san ?? cell.move.uci)}
                          </span>
                          {badgeMeta && cell.analysis && (
                            <span
                              className="px-1 py-0.2 rounded-[3px] text-[9px] font-sans font-extrabold leading-tight shrink-0"
                              style={{
                                backgroundColor: badgeMeta.bg,
                                color: badgeMeta.text,
                              }}
                              title={`${cell.analysis.badge} (${Math.round(cell.analysis.cpLoss)} cp loss)`}
                            >
                              {badgeMeta.symbol}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
                <div ref={movesEndRef} />
              </div>
            ) : (
              <div className="p-3 space-y-3">
                <BotChatBubble
                  bot={matchBot}
                  message={botMessage}
                  isThinking={botThinking}
                  coachTip={coachTip}
                  chatEnabled={matchSettings.assistance.botChat}
                />

                {matchSettings.assistance.engineLines && (
                  <div className="rounded-lg bg-[#252320] border border-white/[0.06] p-2.5 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#4EC5F1]">
                      Engine Lines (Top PV)
                    </div>
                    {pvLines.length > 0 ? (
                      pvLines.slice(0, 3).map((line) => (
                        <div
                          key={line.rank}
                          className="flex items-center gap-2 text-[11px] font-mono"
                        >
                          <span className="px-1.5 py-0.5 rounded-[4px] bg-[#1A1818] text-white font-bold tabular-nums w-12 text-center shrink-0">
                            {formatEvalScore(line.scoreCp, line.mateIn)}
                          </span>
                          <span className="text-[#DFDDD9] truncate">
                            {line.pvSan.join(' ')}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="text-[11px] text-[#9E9B95]">Calculating...</div>
                    )}
                  </div>
                )}

                <AssistanceToolbar
                  mode={matchSettings.mode}
                  assistance={matchSettings.assistance}
                  hintsUsed={hintsUsed}
                  undosUsed={undosUsed}
                  crownPotential={crownPotential}
                  canHint={!outcome && isLiveTip && !botThinking}
                  canUndo={!outcome && moves.length > 0}
                  onToggleAid={handleToggleAid}
                  onHint={handleHint}
                  onUndo={handleUndo}
                />
              </div>
            )}
          </div>

          {/* Slide-up Options Menu Popover (keeps Notation clean while preserving all features) */}
          {menuOpen && (
            <div className="absolute left-2.5 right-2.5 bottom-[114px] lg:bottom-[114px] z-30 rounded-xl bg-[#262421] border border-white/12 shadow-2xl p-2.5 space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                {!outcome ? (
                  <>
                    <button
                      type="button"
                      disabled={moves.length === 0}
                      onClick={() => {
                        setMenuOpen(false);
                        finishGame('draw', 'Draw agreed');
                      }}
                      className="h-9 rounded-lg bg-[#35332F] hover:bg-[#45423E] disabled:opacity-40 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Handshake className="w-3.5 h-3.5" /> Draw
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!resignArmed) {
                          setResignArmed(true);
                          window.setTimeout(() => setResignArmed(false), 3200);
                          return;
                        }
                        setMenuOpen(false);
                        finishGame('bot', 'Resigned');
                      }}
                      className={`h-9 rounded-lg text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer ${
                        resignArmed ? 'bg-[#FA412D]' : 'bg-[#CA3431]/90 hover:bg-[#CA3431]'
                      }`}
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>{resignArmed ? 'Confirm?' : 'Resign'}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setOutcomeDismissed(false);
                      }}
                      className="col-span-2 h-9 rounded-lg bg-[#81B64C] hover:bg-[#95BB4A] text-xs font-extrabold text-white cursor-pointer"
                    >
                      Open Game Review
                    </button>
                    <button
                      type="button"
                      onClick={() => launchBotGame(matchBot, matchSettings)}
                      className="h-9 rounded-lg bg-[#35332F] hover:bg-[#45423E] text-xs font-extrabold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Rematch
                    </button>
                    <button
                      type="button"
                      onClick={() => setView('lobby')}
                      className="h-9 rounded-lg bg-[#35332F] hover:bg-[#45423E] text-xs font-bold text-white cursor-pointer"
                    >
                      All Bots
                    </button>
                  </>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setFlipped((f) => !f);
                    setMenuOpen(false);
                  }}
                  className="h-8 rounded-lg bg-[#1E1C1A] hover:bg-[#35332F] text-[#DFDDD9] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <FlipVertical2 className="w-3.5 h-3.5" /> Flip
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSetupOpen(true);
                    setMenuOpen(false);
                  }}
                  className="h-8 rounded-lg bg-[#1E1C1A] hover:bg-[#35332F] text-[#DFDDD9] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5" /> Setup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setView('lobby');
                    setMenuOpen(false);
                  }}
                  className="h-8 rounded-lg bg-[#1E1C1A] hover:bg-[#35332F] text-[#DFDDD9] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Bots
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[11px] font-bold">
                <button
                  type="button"
                  disabled={moves.length === 0}
                  onClick={() => {
                    handleCopyPgn();
                    setMenuOpen(false);
                  }}
                  className="h-8 rounded-lg bg-[#1E1C1A] hover:bg-[#35332F] disabled:opacity-35 text-[#BABABA] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> Copy PGN
                </button>
                <button
                  type="button"
                  disabled={moves.length === 0}
                  onClick={() => {
                    handleDownloadPgn();
                    setMenuOpen(false);
                  }}
                  className="h-8 rounded-lg bg-[#1E1C1A] hover:bg-[#35332F] disabled:opacity-35 text-[#BABABA] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" /> Export PGN
                </button>
              </div>
            </div>
          )}

          {/* Bottom Control Strip matching video: ≡ | < | > */}
          <div className="shrink-0 px-2.5 py-2 bg-[#1A1818] border-t border-white/[0.06] flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Game menu"
              className={`w-11 h-9 rounded-[6px] flex items-center justify-center cursor-pointer transition-colors ${
                menuOpen
                  ? 'bg-[#454340] text-white'
                  : 'bg-[#2B2926] hover:bg-[#3A3733] text-[#BABABA] hover:text-white'
              }`}
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={viewPly <= 0}
              onClick={() => {
                const next = Math.max(0, viewPly - 1);
                setViewPly(next);
                if (next > 0) playMoveAudio(moves[next - 1], { playerColor });
                else playSound('move-opponent');
              }}
              aria-label="Previous move"
              className="flex-1 h-9 rounded-[6px] bg-[#2B2926] hover:bg-[#3A3733] disabled:opacity-30 text-[#BABABA] hover:text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={viewPly >= moves.length}
              onClick={() => {
                const next = Math.min(moves.length, viewPly + 1);
                setViewPly(next);
                if (next > viewPly) playMoveAudio(moves[next - 1], { playerColor });
              }}
              aria-label="Next move"
              className="flex-1 h-9 rounded-[6px] bg-[#2B2926] hover:bg-[#3A3733] disabled:opacity-30 text-[#BABABA] hover:text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Bottom Player Strip (Horizontal / Landscape / Desktop) */}
          <div className="hidden landscape:block lg:block shrink-0 border-t border-white/[0.06]">
            {renderPlayerBar(bottomSide)}
          </div>
        </aside>
      </div>

      {/* Automatic Post-Game Review Screen (exact Chess.com Game Review layout) */}
      {outcome && !outcomeDismissed && (
        <GameReviewModal
          open={Boolean(outcome && !outcomeDismissed)}
          moves={moves}
          baseFen={initialFen}
          playerColor={playerColor}
          whiteName={playerColor === 'white' ? 'You' : matchBot.name}
          blackName={playerColor === 'black' ? 'You' : matchBot.name}
          whiteRating={playerColor === 'white' ? 1050 : matchBot.rating}
          blackRating={playerColor === 'black' ? 1050 : matchBot.rating}
          whiteAvatar={
            playerColor === 'black' ? <BotAvatarBadge bot={matchBot} size="md" /> : undefined
          }
          blackAvatar={
            playerColor === 'white' ? <BotAvatarBadge bot={matchBot} size="md" /> : undefined
          }
          winner={
            outcome.winner === 'draw'
              ? 'draw'
              : outcome.winner === 'player'
                ? playerColor
                : playerColor === 'white'
                  ? 'black'
                  : 'white'
          }
          resultReason={outcome.reason}
          boardTheme={boardTheme}
          pieceSet={pieceSet}
          showCoords={showCoords}
          onClose={() => setOutcomeDismissed(true)}
          onNewGame={() => launchBotGame(matchBot, matchSettings)}
        />
      )}

      {/* Setup Modal while inside Arena */}
      <GameSettingsModal
        open={setupOpen}
        bot={matchBot}
        settings={matchSettings}
        coachElo={coachElo}
        engineElo={engineElo}
        onCoachEloChange={setCoachElo}
        onEngineEloChange={setEngineElo}
        onUpdateSettings={(patch) => {
          updateSettings(patch);
          setMatchSettings((prev) => ({ ...prev, ...patch }));
        }}
        onSetMode={(m) => {
          setMode(m);
          setMatchSettings((prev) => ({
            ...prev,
            mode: m,
            assistance: { ...MODE_PRESETS[m].assistance },
          }));
        }}
        onToggleAssistance={handleToggleAid}
        onStartGame={() => launchBotGame(matchBot, matchSettings)}
        onClose={() => setSetupOpen(false)}
      />

      {leaveConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setLeaveConfirmOpen(false)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-[#262421] border border-[#3D3B38] p-5 space-y-4 shadow-2xl text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-bold">Leave current match?</h2>
            <p className="text-xs leading-relaxed text-[#BABABA]">
              You are still in a match against {matchBot.name}. Do you want to forfeit the match or open game options?
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setLeaveConfirmOpen(false);
                  if (moves.length > 0 && !outcome) {
                    finishGame('bot', 'Resigned');
                  } else {
                    setView('lobby');
                  }
                }}
                className="h-11 rounded-lg bg-[#CA3431] hover:bg-[#DF3F3C] text-xs font-extrabold text-white cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <Flag className="w-4 h-4" />
                {moves.length > 0 ? 'Forfeit Match' : 'Leave Match'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLeaveConfirmOpen(false);
                  setMenuOpen(true);
                }}
                className="h-11 rounded-lg border border-white/15 hover:bg-white/10 text-xs font-bold text-white cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <Settings2 className="w-4 h-4" />
                Game Options
              </button>
              <button
                type="button"
                onClick={() => setLeaveConfirmOpen(false)}
                className="h-10 rounded-lg hover:bg-white/5 text-xs font-semibold text-[#BABABA] cursor-pointer"
              >
                Keep Playing
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-[#262421] border border-white/15 text-xs font-bold text-white shadow-xl pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
};
