import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Flag,
  FlipVertical2,
  Handshake,
  List,
  MessageSquare,
  Send,
  Share2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  type ChessMove,
  applyMove,
  computeZobristHash,
  findKing,
  generateLegalMovesWithSan,
  getGameStatus,
  isInCheck,
  parseFen,
  toFen,
} from '../engine/chessEngine';
import { analyzeMultiPv } from '../engine/aiEngine';
import { playMoveAudio, playSound } from '../engine/soundEngine';
import { ChessBoard, type BoardArrow, type BoardTheme } from './ChessBoard';
import { type OnlineRoomInfo } from './PlayFriendView';
import { type InPersonConfig } from './PlayInPersonView';
import { type PlayerProfile } from '../engine/statsEngine';

interface LiveMatchViewProps {
  mode: 'online' | 'in-person';
  profile: PlayerProfile;
  boardTheme: BoardTheme;
  pieceSet: 'staunton' | 'classic' | 'neo';
  showCoords: boolean;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  onToggleSound: () => void;
  onToast: (msg: string) => void;
  onExit: () => void;
  // Online friend room props
  initialRoom?: OnlineRoomInfo;
  myColor?: 'white' | 'black';
  // Play In Person props
  inPersonConfig?: InPersonConfig;
}

function fmtClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export const LiveMatchView: React.FC<LiveMatchViewProps> = ({
  mode,
  profile,
  boardTheme,
  pieceSet,
  showCoords,
  soundEnabled,
  hapticsEnabled,
  onToggleSound,
  onToast,
  onExit,
  initialRoom,
  myColor = 'white',
  inPersonConfig,
}) => {
  const [room, setRoom] = useState<OnlineRoomInfo | null>(initialRoom ?? null);
  const [manualFlip, setManualFlip] = useState(false);
  const [rightTab, setRightTab] = useState<'notation' | 'chat'>('notation');
  const [menuOpen, setMenuOpen] = useState(false);
  const [resignArmed, setResignArmed] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [chatText, setChatText] = useState('');

  // Local history for both modes
  const initialFen =
    mode === 'online'
      ? (initialRoom?.initialFen ?? initialRoom?.fen ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')
      : (inPersonConfig?.initialFen ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');

  const [fenList, setFenList] = useState<string[]>([initialFen]);
  const [moveSans, setMoveSans] = useState<string[]>([]);
  const [lastMovePair, setLastMovePair] = useState<{ from: number; to: number } | null>(null);
  const [viewPly, setViewPly] = useState<number>(0);

  // In-person outcome + clock
  const [localWhiteMs, setLocalWhiteMs] = useState(inPersonConfig?.initialMs ?? 0);
  const [localBlackMs, setLocalBlackMs] = useState(inPersonConfig?.initialMs ?? 0);
  const [localOutcome, setLocalOutcome] = useState<{
    status: 'playing' | 'checkmate' | 'draw' | 'resigned' | 'timeout';
    winner: 'white' | 'black' | 'draw' | null;
    reason: string;
  }>({ status: 'playing', winner: null, reason: '' });

  // Optional engine line / hints for Play In Person
  const [engineArrows, setEngineArrows] = useState<BoardArrow[]>([]);
  const [engineLineText, setEngineLineText] = useState<string>('');
  const prevMoveCountRef = useRef<number>(initialRoom?.moves.length ?? 0);

  const liveFen =
    mode === 'online' && room ? room.fen : fenList[fenList.length - 1] ?? initialFen;
  const displayFen =
    mode === 'online'
      ? viewPly < fenList.length - 1
        ? fenList[viewPly]
        : liveFen
      : fenList[viewPly] ?? liveFen;

  const livePos = useMemo(() => parseFen(liveFen).position!, [liveFen]);
  const displayPos = useMemo(() => parseFen(displayFen).position!, [displayFen]);
  const legalMoves = useMemo(() => generateLegalMovesWithSan(livePos), [livePos]);
  const isWhiteTurn = livePos.turn === 'w';
  const currentSide: 'white' | 'black' = isWhiteTurn ? 'white' : 'black';

  // Sync online room state from server (real live multiplayer!)
  useEffect(() => {
    if (mode !== 'online' || !room?.roomId) return;
    let alive = true;
    const poll = async () => {
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(room.roomId)}`);
        if (!res.ok) return;
        const data = await res.json();
        const next = data.room as OnlineRoomInfo;
        if (!alive || !next) return;
        setRoom(next);
        setLocalWhiteMs(next.whiteMs);
        setLocalBlackMs(next.blackMs);

        if (next.moves.length !== prevMoveCountRef.current) {
          const rebuiltFens = [next.initialFen];
          const rebuiltSans: string[] = [];
          for (const mv of next.moves) {
            rebuiltFens.push(mv.fenAfter);
            rebuiltSans.push(mv.san);
          }
          setFenList(rebuiltFens);
          setMoveSans(rebuiltSans);
          setViewPly(rebuiltFens.length - 1);
          const last = next.moves[next.moves.length - 1];
          if (last) {
            setLastMovePair({ from: last.from, to: last.to });
            if (next.moves.length > prevMoveCountRef.current && last.by !== myColor) {
              playSound('move', { fileIndex: last.to % 8 });
            }
          }
          prevMoveCountRef.current = next.moves.length;
        }
      } catch {
        // ignore transient network glitches
      }
    };
    const iv = window.setInterval(poll, 1000);
    return () => {
      alive = false;
      window.clearInterval(iv);
    };
  }, [mode, room?.roomId, myColor]);

  // Smooth local 1s clock tick
  useEffect(() => {
    const activeTimer =
      mode === 'online'
        ? room && room.status === 'playing' && room.initialMs > 0 && room.moves.length > 0
        : (inPersonConfig?.initialMs ?? 0) > 0 && localOutcome.status === 'playing' && moveSans.length > 0;
    if (!activeTimer) return;

    const iv = window.setInterval(() => {
      if (isWhiteTurn) {
        setLocalWhiteMs((ms) => {
          const next = Math.max(0, ms - 250);
          if (next === 0 && mode === 'in-person' && localOutcome.status === 'playing') {
            setLocalOutcome({ status: 'timeout', winner: 'black', reason: 'Timeout' });
            playSound('defeat');
          }
          return next;
        });
      } else {
        setLocalBlackMs((ms) => {
          const next = Math.max(0, ms - 250);
          if (next === 0 && mode === 'in-person' && localOutcome.status === 'playing') {
            setLocalOutcome({ status: 'timeout', winner: 'white', reason: 'Timeout' });
            playSound('defeat');
          }
          return next;
        });
      }
    }, 250);
    return () => window.clearInterval(iv);
  }, [mode, room, inPersonConfig?.initialMs, localOutcome.status, isWhiteTurn, moveSans.length]);

  // Hints / Threats / Engine Line computation for Play In Person
  useEffect(() => {
    if (mode !== 'in-person' || !inPersonConfig || localOutcome.status !== 'playing') {
      setEngineArrows([]);
      setEngineLineText('');
      return;
    }
    const wantHints = currentSide === 'white' ? inPersonConfig.whiteHints : inPersonConfig.blackHints;
    const wantThreats = currentSide === 'white' ? inPersonConfig.whiteThreats : inPersonConfig.blackThreats;
    const wantLine = inPersonConfig.showEngineLine;
    if (!wantHints && !wantThreats && !wantLine) {
      setEngineArrows([]);
      setEngineLineText('');
      return;
    }
    const t = window.setTimeout(() => {
      const res = analyzeMultiPv(livePos, 2, 2);
      const arrows: BoardArrow[] = [];
      if (wantHints && res.lines[0]?.move) {
        const m = res.lines[0].move;
        arrows.push({ from: m.from, to: m.to, color: '#81B64C', opacity: 0.85 });
      }
      if (wantThreats && res.lines[1]?.move) {
        const m = res.lines[1].move;
        arrows.push({ from: m.from, to: m.to, color: '#E05249', opacity: 0.72 });
      }
      setEngineArrows(arrows);
      if (wantLine && res.lines[0]) {
        setEngineLineText(res.lines[0].pvSan.slice(0, 4).join(' '));
      } else {
        setEngineLineText('');
      }
    }, 80);
    return () => window.clearTimeout(t);
  }, [mode, inPersonConfig, livePos, currentSide, localOutcome.status]);

  const gameFinished =
    mode === 'online'
      ? room?.status === 'finished' || room?.status === 'aborted'
      : localOutcome.status !== 'playing';
  const isWaiting = mode === 'online' && room?.status === 'waiting';
  const isLiveTip = viewPly === fenList.length - 1;

  // Board orientation
  const flipped =
    mode === 'online'
      ? (myColor === 'black') !== manualFlip
      : inPersonConfig?.flipMode === 'animated' || inPersonConfig?.flipMode === 'instant'
        ? (currentSide === 'black') !== manualFlip
        : manualFlip;

  const rotateTopPieces = mode === 'in-person' && inPersonConfig?.flipMode === 'rotate-top';

  const commitMove = useCallback(
    async (move: ChessMove) => {
      if (gameFinished || isWaiting || !isLiveTip) return;
      if (mode === 'online' && currentSide !== myColor) return;

      const nextPos = applyMove(livePos, move);
      const nextFen = toFen(nextPos);
      const nextFens = [...fenList, nextFen];
      const hashHistory = nextFens.map((f) => {
        const p = parseFen(f).position;
        return p ? computeZobristHash(p) : f;
      });
      const status = getGameStatus(nextPos, hashHistory);
      const sanLabel = move.san ?? move.uci;

      playMoveAudio(move, {
        enabled: soundEnabled,
        isSelf: true,
        isCheck: status.state === 'playing' && isInCheck(nextPos, nextPos.turn),
        isCheckmate: status.state === 'checkmate',
      });

      const nextSans = [...moveSans, sanLabel];
      setFenList(nextFens);
      setMoveSans(nextSans);
      setLastMovePair({ from: move.from, to: move.to });
      setViewPly(nextFens.length - 1);

      if (mode === 'in-person') {
        if ((inPersonConfig?.incrementMs ?? 0) > 0) {
          if (currentSide === 'white') setLocalWhiteMs((m) => m + (inPersonConfig?.incrementMs ?? 0));
          else setLocalBlackMs((m) => m + (inPersonConfig?.incrementMs ?? 0));
        }
        if (status.state === 'checkmate') {
          setLocalOutcome({
            status: 'checkmate',
            winner: currentSide,
            reason: 'Checkmate',
          });
          playSound('victory');
        } else if (status.state === 'stalemate' || status.state === 'draw_insufficient' || status.state === 'draw_repetition') {
          setLocalOutcome({
            status: 'draw',
            winner: 'draw',
            reason: status.state === 'stalemate' ? 'Stalemate' : 'Draw',
          });
          playSound('draw');
        }
        return;
      }

      // Online real multiplayer move submission
      if (!room) return;
      prevMoveCountRef.current = nextSans.length;
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(room.roomId)}/move`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            playerId: profile.playerId,
            from: move.from,
            to: move.to,
            promotion: move.promotion,
            san: move.san,
            uci: move.uci,
            fenAfter: nextFen,
            gameOverStatus: status.state !== 'playing' ? status.state : undefined,
            winner:
              status.state === 'checkmate'
                ? currentSide
                : status.state !== 'playing'
                  ? 'draw'
                  : undefined,
            reason:
              status.state === 'checkmate'
                ? 'Checkmate'
                : status.state === 'stalemate'
                  ? 'Stalemate'
                  : undefined,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.room) setRoom(data.room);
        }
      } catch {
        onToast('Connection interrupted — syncing...');
      }
    },
    [
      mode,
      room,
      myColor,
      currentSide,
      livePos,
      fenList,
      moveSans,
      gameFinished,
      isWaiting,
      isLiveTip,
      profile.playerId,
      soundEnabled,
      inPersonConfig?.incrementMs,
      onToast,
    ]
  );

  const sendRoomAction = async (action: string, text?: string) => {
    if (!room) return;
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(room.roomId)}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: profile.playerId, action, text }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.room) setRoom(data.room);
      }
    } catch {
      onToast('Network error');
    }
  };

  // King corner outcome badges
  const boardBadges = useMemo(() => {
    if (!gameFinished) return [];
    const winner = mode === 'online' ? room?.winner : localOutcome.winner;
    const reason = (mode === 'online' ? room?.reason : localOutcome.reason) || '';
    const isFlag = /resign|forfeit|timeout/i.test(reason);
    const wK = findKing(displayPos, 'w');
    const bK = findKing(displayPos, 'b');
    const list: Array<{ sq: number; kind: 'winner' | 'resign' | 'checkmate' | 'draw' }> = [];
    if (winner === 'white') {
      if (wK >= 0) list.push({ sq: wK, kind: 'winner' });
      if (bK >= 0) list.push({ sq: bK, kind: isFlag ? 'resign' : 'checkmate' });
    } else if (winner === 'black') {
      if (bK >= 0) list.push({ sq: bK, kind: 'winner' });
      if (wK >= 0) list.push({ sq: wK, kind: isFlag ? 'resign' : 'checkmate' });
    } else if (winner === 'draw') {
      if (wK >= 0) list.push({ sq: wK, kind: 'draw' });
      if (bK >= 0) list.push({ sq: bK, kind: 'draw' });
    }
    return list;
  }, [gameFinished, mode, room?.winner, room?.reason, localOutcome, displayPos]);

  const topSide: 'white' | 'black' = flipped ? 'white' : 'black';
  const bottomSide: 'white' | 'black' = flipped ? 'black' : 'white';
  const showClocks =
    mode === 'online'
      ? (room?.initialMs ?? 0) > 0
      : (inPersonConfig?.initialMs ?? 0) > 0;

  const sideName = (s: 'white' | 'black') => {
    if (mode === 'in-person') return s === 'white' ? 'White' : 'Black';
    if (!room) return s === 'white' ? 'White' : 'Black';
    return s === 'white' ? room.whiteName : room.blackName;
  };

  const renderBar = (s: 'white' | 'black') => {
    const active = !gameFinished && !isWaiting && currentSide === s;
    const ms = s === 'white' ? localWhiteMs : localBlackMs;
    return (
      <div className="h-[52px] px-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-[6px] bg-[#D6D4CF] flex items-center justify-center shrink-0">
            <span className={`text-xl leading-none ${s === 'white' ? 'text-[#5C5852]' : 'text-[#1E1C1A]'}`}>
              ♟
            </span>
          </div>
          <div className="min-w-0">
            <div className="text-[13.5px] font-extrabold text-white truncate">
              {sideName(s)}
              {mode === 'online' && room && (
                <span className="ml-1.5 text-[11.5px] font-mono text-[#9E9B95]">
                  ({s === 'white' ? room.whiteRating : room.blackRating})
                </span>
              )}
            </div>
            {mode === 'in-person' && inPersonConfig?.variant === 'chess960' && s === topSide && (
              <div className="text-[10.5px] text-[#81B64C] font-mono">
                Chess960 #{inPersonConfig.chess960Index}
              </div>
            )}
          </div>
        </div>
        {showClocks && (
          <div
            className="min-w-[80px] h-[36px] px-2.5 rounded-[6px] flex items-center justify-end gap-1.5 font-mono text-[16px] font-extrabold tabular-nums shrink-0"
            style={{
              backgroundColor: active ? '#FFFFFF' : '#161413',
              color: active ? '#262421' : '#8B8987',
            }}
          >
            {active && <Clock className="w-3.5 h-3.5 opacity-75 shrink-0" />}
            <span>{fmtClock(ms)}</span>
          </div>
        )}
      </div>
    );
  };

  const pairCount = Math.ceil(moveSans.length / 2);

  return (
    <div className="fixed inset-0 z-50 bg-[#2B2825] text-white flex flex-col overflow-x-hidden landscape:overflow-hidden lg:overflow-hidden">
      {/* Slim Top Bar — icon-only Back button separate from board */}
      <header className="h-11 bg-[#262421] border-b border-white/[0.06] px-2 flex items-center justify-between shrink-0 z-30">
        <button
          type="button"
          onClick={() => {
            setMenuOpen(false);
            if (!gameFinished && !isWaiting) setLeaveOpen(true);
            else onExit();
          }}
          aria-label="Back"
          className="w-9 h-9 rounded-lg hover:bg-white/10 text-[#DAD7D2] hover:text-white flex items-center justify-center cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="text-[13.5px] font-extrabold text-white truncate">
          {mode === 'online'
            ? `${room?.timeLabel ?? ''} · ${room?.variant === 'chess960' ? `Chess960 #${room.chess960Index}` : 'Friend Match'}`
            : `Play In Person · ${inPersonConfig?.timeLabel ?? 'No Timer'}`}
        </div>

        <div className="w-9 h-9 shrink-0" />
      </header>

      {/* Waiting Lobby Overlay Banner for Online Invite Link */}
      {isWaiting && room && (
        <div className="bg-[#33302C] border-b border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Users className="w-5 h-5 text-[#81B64C] shrink-0" />
            <div className="min-w-0">
              <div className="text-[13px] font-extrabold text-white">
                Waiting for your friend to join…
              </div>
              <div className="text-[11.5px] font-mono text-[#9E9B95]">
                Room Code: <span className="text-white font-bold">{room.inviteCode}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                const url = `${window.location.origin}/?challenge=${encodeURIComponent(room.roomId)}`;
                try {
                  await navigator.clipboard.writeText(url);
                  onToast('Invite link copied');
                } catch {
                  onToast(`Code: ${room.inviteCode}`);
                }
              }}
              className="h-9 px-3 rounded-lg bg-[#81B64C] hover:bg-[#95BB4A] text-white text-[12px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Link
            </button>
          </div>
        </div>
      )}

      {/* Draw offer banner */}
      {mode === 'online' && room?.drawOfferBy && room.drawOfferBy !== myColor && !gameFinished && (
        <div className="bg-[#383531] border-b border-[#81B64C]/40 px-4 py-2 flex items-center justify-between gap-3 shrink-0">
          <span className="text-[12.5px] font-bold text-white">Your opponent offered a draw.</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void sendRoomAction('draw_accept')}
              className="h-8 px-3 rounded-md bg-[#81B64C] text-white text-xs font-extrabold cursor-pointer"
            >
              Accept
            </button>
            <button
              type="button"
              onClick={() => void sendRoomAction('draw_decline')}
              className="h-8 px-3 rounded-md bg-[#4E4A45] text-white text-xs font-bold cursor-pointer"
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {/* Responsive Split Arena (matches IMG_0432/IMG_0433/IMG_0434) */}
      <div className="w-full max-w-[540px] landscape:max-w-[1440px] lg:max-w-[1440px] mx-auto flex-1 min-h-0 flex flex-col landscape:grid landscape:grid-cols-[minmax(0,1fr)_minmax(290px,35vw)] lg:grid lg:grid-cols-[minmax(0,1fr)_390px] relative">
        {/* LEFT: Board */}
        <main className="flex-1 flex flex-col justify-center items-center min-h-0 min-w-0 landscape:p-2 lg:p-3">
          <div className="w-full landscape:hidden lg:hidden">{renderBar(topSide)}</div>

          {engineLineText && mode === 'in-person' && (
            <div className="w-full max-w-[calc(100dvh-76px)] px-2 pb-1 text-[11.5px] font-mono text-[#81B64C] truncate">
              Engine: {engineLineText}
            </div>
          )}

          <div
            className={`w-full landscape:max-w-[calc(100dvh-64px)] lg:max-w-[calc(100dvh-72px)] aspect-square ${
              rotateTopPieces ? 'inperson-rotate-top' : ''
            }`}
          >
            <ChessBoard
              position={displayPos}
              flipped={flipped}
              theme={boardTheme}
              pieceSet={pieceSet}
              showCoords={showCoords}
              interactive={!gameFinished && !isWaiting && isLiveTip}
              allowColor={mode === 'online' ? (myColor === 'white' ? 'w' : 'b') : undefined}
              legalMoves={legalMoves}
              lastMove={lastMovePair}
              arrows={engineArrows}
              boardBadges={boardBadges}
              hapticsEnabled={hapticsEnabled}
              onMove={commitMove}
            />
          </div>

          <div className="w-full landscape:hidden lg:hidden">{renderBar(bottomSide)}</div>
        </main>

        {/* RIGHT: Panel & Popover (z-40 with NO overflow-hidden clipping) */}
        <footer className="sticky bottom-0 z-40 shrink-0 bg-[#23211E] landscape:relative landscape:z-40 landscape:h-full landscape:bg-[#1E1C1A] landscape:border-l landscape:border-white/[0.06] landscape:flex landscape:flex-col lg:relative lg:z-40 lg:h-full lg:bg-[#1E1C1A] lg:border-l lg:border-white/[0.06] lg:flex lg:flex-col">
          <div className="hidden landscape:block lg:block shrink-0 bg-[#22201D] border-b border-white/[0.06]">
            {renderBar(topSide)}
          </div>

          <div className="hidden landscape:grid lg:grid grid-cols-2 shrink-0 bg-[#22201D] border-b border-white/[0.08]">
            <button
              type="button"
              onClick={() => setRightTab('notation')}
              className={`h-11 flex items-center justify-center gap-2 text-[13px] font-bold border-b-2 cursor-pointer ${
                rightTab === 'notation' ? 'text-white border-white' : 'text-[#8B8987] border-transparent'
              }`}
            >
              <List className="w-4 h-4" /> Notation
            </button>
            <button
              type="button"
              onClick={() => setRightTab('chat')}
              className={`h-11 flex items-center justify-center gap-2 text-[13px] font-bold border-b-2 cursor-pointer ${
                rightTab === 'chat' ? 'text-white border-white' : 'text-[#8B8987] border-transparent'
              }`}
            >
              <MessageSquare className="w-4 h-4" /> Chat
            </button>
          </div>

          <div className="hidden landscape:flex lg:flex flex-col flex-1 min-h-0 overflow-hidden">
            {rightTab === 'notation' ? (
              <div className="flex-1 overflow-y-auto text-[13px]">
                {pairCount === 0 && (
                  <div className="py-12 px-4 text-center text-[12px] text-[#7F7C77]">
                    {isWaiting ? 'Share the invite link to begin.' : 'Make the first move on the board.'}
                  </div>
                )}
                {Array.from({ length: pairCount }).map((_, idx) => (
                  <div
                    key={idx}
                    className={`grid grid-cols-[44px_1fr_1fr] items-center px-3 py-1.5 ${
                      idx % 2 === 1 ? 'bg-[#262421]' : 'bg-[#1E1C1A]'
                    }`}
                  >
                    <span className="text-[#8B8987] text-[12px] font-mono tabular-nums">{idx + 1}.</span>
                    {[idx * 2, idx * 2 + 1].map((mi) =>
                      moveSans[mi] ? (
                        <button
                          key={mi}
                          type="button"
                          onClick={() => setViewPly(mi + 1)}
                          className="text-left cursor-pointer"
                        >
                          <span
                            className={`inline-block px-2 py-0.5 rounded-[4px] font-extrabold ${
                              viewPly === mi + 1 ? 'bg-[#3D3A35] border border-[#6E6B66] text-white' : 'text-[#E5E3DF]'
                            }`}
                          >
                            {moveSans[mi]}
                          </span>
                        </button>
                      ) : (
                        <span key={mi} />
                      )
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col">
                <div className="flex-1 overflow-y-auto p-3 space-y-2">
                  {(room?.chat ?? []).map((msg) => (
                    <div key={msg.id} className={`flex flex-col ${msg.senderId === profile.playerId ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[82%] px-3 py-1.5 rounded-xl text-[12.5px] ${
                          msg.senderId === profile.playerId ? 'bg-[#6AA043] text-white' : 'bg-[#2F2D29] text-[#EAE8E4]'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  ))}
                  {mode === 'in-person' && (
                    <div className="py-8 text-center text-[12px] text-[#7F7C77]">
                      Playing in person on the same device.
                    </div>
                  )}
                </div>
                {mode === 'online' && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const t = chatText.trim();
                      if (!t) return;
                      void sendRoomAction('chat', t);
                      setChatText('');
                    }}
                    className="p-2 border-t border-white/[0.06] flex gap-2"
                  >
                    <input
                      type="text"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="Send message..."
                      className="flex-1 h-9 px-3 rounded-lg bg-[#1A1816] border border-white/10 text-[12px] text-white outline-none"
                    />
                    <button
                      type="submit"
                      className="w-9 h-9 rounded-lg bg-[#6AA043] text-white flex items-center justify-center cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>

          {/* 3-Button Bar + Floating Popover */}
          <div className="relative px-2.5 py-2.5 bg-[#1E1C1A] border-t border-white/[0.06]">
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => { setMenuOpen(false); setResignArmed(false); }} />
                <div
                  role="menu"
                  className="absolute bottom-[calc(100%+6px)] left-2 landscape:left-[-110px] lg:left-[-110px] z-50 w-[232px] rounded-[18px] bg-[#3C3936]/95 backdrop-blur-md border border-white/15 shadow-[0_14px_42px_rgba(0,0,0,0.68)] p-1.5 flex flex-col"
                >
                  <button
                    type="button"
                    disabled={gameFinished || isWaiting}
                    onClick={() => {
                      if (mode === 'online') {
                        void sendRoomAction('draw_offer');
                        onToast('Draw offer sent');
                      } else {
                        setLocalOutcome({ status: 'draw', winner: 'draw', reason: 'Draw Agreed' });
                        playSound('draw');
                      }
                      setMenuOpen(false);
                    }}
                    className="h-11 px-3.5 rounded-[12px] flex items-center gap-3 text-[14px] font-bold text-white hover:bg-white/10 disabled:opacity-40 cursor-pointer text-left"
                  >
                    <Handshake className="w-5 h-5" /> Draw
                  </button>
                  <button
                    type="button"
                    disabled={gameFinished}
                    onClick={() => {
                      if (!resignArmed) {
                        setResignArmed(true);
                        window.setTimeout(() => setResignArmed(false), 3200);
                        return;
                      }
                      if (mode === 'online') {
                        void sendRoomAction(isWaiting || moveSans.length === 0 ? 'abort' : 'resign');
                      } else {
                        setLocalOutcome({
                          status: 'resigned',
                          winner: currentSide === 'white' ? 'black' : 'white',
                          reason: 'Resignation',
                        });
                      }
                      playSound('defeat');
                      setResignArmed(false);
                      setMenuOpen(false);
                    }}
                    className="h-11 px-3.5 rounded-[12px] flex items-center gap-3 text-[14px] font-bold text-[#E05249] hover:bg-[#E05249]/15 disabled:opacity-40 cursor-pointer text-left"
                  >
                    <Flag className="w-5 h-5" />
                    {isWaiting || moveSans.length === 0 ? 'Abort' : resignArmed ? 'Tap to Confirm' : 'Resign'}
                  </button>
                  {mode === 'online' && room && (
                    <button
                      type="button"
                      onClick={async () => {
                        const url = `${window.location.origin}/?challenge=${encodeURIComponent(room.roomId)}`;
                        try {
                          await navigator.clipboard.writeText(url);
                          onToast('Challenge link copied');
                        } catch {
                          onToast(room.inviteCode);
                        }
                        setMenuOpen(false);
                      }}
                      className="h-11 px-3.5 rounded-[12px] flex items-center gap-3 text-[14px] font-bold text-white hover:bg-white/10 cursor-pointer text-left"
                    >
                      <Share2 className="w-5 h-5" /> Share Game
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setManualFlip((f) => !f);
                      setMenuOpen(false);
                    }}
                    className="h-11 px-3.5 rounded-[12px] flex items-center gap-3 text-[14px] font-bold text-white hover:bg-white/10 cursor-pointer text-left"
                  >
                    <FlipVertical2 className="w-5 h-5" /> Flip Board
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleSound();
                      setMenuOpen(false);
                    }}
                    className="h-11 px-3.5 rounded-[12px] flex items-center gap-3 text-[14px] font-bold text-white hover:bg-white/10 cursor-pointer text-left"
                  >
                    {soundEnabled ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                    {soundEnabled ? 'Disable Sounds' : 'Enable Sounds'}
                  </button>
                </div>
              </>
            )}

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="Options"
                className="h-[44px] rounded-[8px] bg-[#383532] hover:bg-[#46423E] text-[#EAE8E4] flex items-center justify-center cursor-pointer"
              >
                <List className="w-5 h-5" />
              </button>
              <button
                type="button"
                disabled={viewPly <= 0}
                onClick={() => setViewPly((p) => Math.max(0, p - 1))}
                aria-label="Previous move"
                className="h-[44px] rounded-[8px] bg-[#383532] hover:bg-[#46423E] disabled:opacity-35 text-[#EAE8E4] flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                disabled={viewPly >= fenList.length - 1}
                onClick={() => setViewPly((p) => Math.min(fenList.length - 1, p + 1))}
                aria-label="Next move"
                className="h-[44px] rounded-[8px] bg-[#383532] hover:bg-[#46423E] disabled:opacity-35 text-[#EAE8E4] flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="hidden landscape:block lg:block shrink-0 bg-[#22201D] border-t border-white/[0.06]">
            {renderBar(bottomSide)}
          </div>
        </footer>
      </div>

      {/* Forfeit confirmation modal when pressing top-left Back during active match */}
      {leaveOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4" onClick={() => setLeaveOpen(false)}>
          <div className="w-full max-w-xs rounded-2xl bg-[#33302C] border border-white/10 p-5 space-y-3.5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-extrabold">Leave current match?</h2>
            <p className="text-xs text-[#B8B4AE]">Do you want to forfeit this match or keep playing?</p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  if (mode === 'online') void sendRoomAction(moveSans.length > 0 ? 'resign' : 'abort');
                  setLeaveOpen(false);
                  onExit();
                }}
                className="h-11 rounded-lg bg-[#CA3431] text-white text-xs font-extrabold cursor-pointer"
              >
                Forfeit Match
              </button>
              <button
                type="button"
                onClick={() => setLeaveOpen(false)}
                className="h-10 rounded-lg bg-[#46433E] text-white text-xs font-bold cursor-pointer"
              >
                Keep Playing
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
