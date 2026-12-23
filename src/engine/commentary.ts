import {
  type ChessMove,
  applyMove,
  detectOpening,
  parseFen,
  STARTING_FEN,
} from './chessEngine';
import {
  acplToAccuracy,
  analyzeMultiPv,
  classifyMoveDelta,
  formatEvalScore,
  type MoveClassification,
} from './aiEngine';

export type CommentaryTone = 'Coach' | 'Grandmaster Analyst' | 'Play-by-Play Commentator';

export interface AnnotatedMove {
  ply: number;
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  classification: MoveClassification;
  symbol: string;
  cpLoss: number;
  evalAfter: string;
  bestAlternativeSan: string;
  note: string;
}

export interface MatchCommentaryReport {
  source: 'gemini' | 'offline';
  tone: CommentaryTone;
  openingEco: string;
  openingName: string;
  strategicTheme: string;
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteAcpl: number;
  blackAcpl: number;
  executiveSummary: string;
  turningPointNote: string;
  actionItems: [string, string, string];
  keyMoments: AnnotatedMove[];
}

export function buildMoveEvalTrace(moves: ChessMove[], startFen = STARTING_FEN): AnnotatedMove[] {
  const parsed = parseFen(startFen);
  if (!parsed.position) return [];

  let pos = parsed.position;
  const results: AnnotatedMove[] = [];

  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    const analysisBefore = analyzeMultiPv(pos, 1, 2, 'strategist');
    const bestLine = analysisBefore.lines[0];
    const bestCpWhite = bestLine?.scoreCp ?? 0;

    const after = applyMove(pos, m);
    const analysisAfter = analyzeMultiPv(after, 1, 1, 'strategist');
    const afterCpWhite = analysisAfter.lines[0]?.scoreCp ?? 0;

    const sign = pos.turn === 'w' ? 1 : -1;
    const rawLoss = (bestCpWhite - afterCpWhite) * sign;
    const cpLoss = Math.max(0, Math.round(rawLoss));
    const isBest = bestLine?.move.uci === m.uci;
    const isSacrifice = Boolean(m.captured === undefined && m.piece.type !== 'p' && m.piece.type !== 'k' && isBest);
    const cls = classifyMoveDelta(isBest ? 0 : cpLoss, isSacrifice && i >= 6);

    let note = 'Solid continuation maintaining balance.';
    if (cls.label === 'Brilliant') note = `Audacious resource matching top engine intuition.`;
    else if (cls.label === 'Great') note = `Accurate move keeping maximum control.`;
    else if (cls.label === 'Inaccuracy') note = `Slightly imprecise; ${bestLine?.move.san ?? 'a stronger move'} kept more tension.`;
    else if (cls.label === 'Mistake') note = `Loses measurable advantage. ${bestLine?.move.san ?? 'Another line'} was sharper.`;
    else if (cls.label === 'Blunder') note = `Decisive tactical oversight; ${bestLine?.move.san ?? 'the best move'} was strongly preferred.`;

    results.push({
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      color: pos.turn,
      san: m.san ?? m.uci,
      classification: cls.label,
      symbol: cls.symbol,
      cpLoss,
      evalAfter: formatEvalScore(
        afterCpWhite,
        analysisAfter.lines[0]?.mateIn ?? null
      ),
      bestAlternativeSan: bestLine?.move.san ?? m.san ?? m.uci,
      note,
    });
    pos = after;
  }

  return results;
}

export function generateOfflineCommentary(
  moves: ChessMove[],
  tone: CommentaryTone,
  startFen = STARTING_FEN
): MatchCommentaryReport {
  const opening = detectOpening(moves);
  const trace = buildMoveEvalTrace(moves, startFen);
  const wLosses = trace.filter((t) => t.color === 'w').map((t) => t.cpLoss);
  const bLosses = trace.filter((t) => t.color === 'b').map((t) => t.cpLoss);
  const whiteAcpl = wLosses.length ? Math.round(wLosses.reduce((a, b) => a + b, 0) / wLosses.length) : 0;
  const blackAcpl = bLosses.length ? Math.round(bLosses.reduce((a, b) => a + b, 0) / bLosses.length) : 0;

  const whiteAccuracy = acplToAccuracy(whiteAcpl);
  const blackAccuracy = acplToAccuracy(blackAcpl);

  const biggestSwing = [...trace].sort((a, b) => b.cpLoss - a.cpLoss)[0];
  const turningPointNote = biggestSwing && biggestSwing.cpLoss >= 80
    ? `Move ${biggestSwing.moveNumber}${biggestSwing.color === 'w' ? '.' : '...'} ${biggestSwing.san} (${biggestSwing.classification}) shifted the evaluation sharply (${biggestSwing.cpLoss} cp loss); ${biggestSwing.bestAlternativeSan} preserved the balance.`
    : 'Both sides maintained steady positional discipline with no catastrophic evaluation swings.';

  const summaryPrefix =
    tone === 'Coach'
      ? `In this ${opening.name} (${opening.eco}), White scored ${whiteAccuracy}% accuracy and Black scored ${blackAccuracy}%.`
      : tone === 'Grandmaster Analyst'
        ? `${opening.eco} — ${opening.name}: a contest decided by minor piece coordination and transition accuracy (White ACPL ${whiteAcpl}, Black ACPL ${blackAcpl}).`
        : `What a battle in the ${opening.name}! Momentum surged across ${moves.length} plies with White averaging ${whiteAccuracy}% accuracy against Black’s ${blackAccuracy}%.`;

  const actionItems: [string, string, string] = [
    biggestSwing && biggestSwing.cpLoss >= 100
      ? `Revisit move ${biggestSwing.moveNumber}${biggestSwing.color === 'w' ? '.' : '...'} ${biggestSwing.san} and calculate opponent forcing replies before committing.`
      : `Practice converting small central space edges during the early middlegame transition.`,
    `Complete 3 daily tactics puzzles focusing on undefended pieces and back-rank geometry.`,
    `Check the MultiPV candidate lines right after exiting theory in the ${opening.name}.`,
  ];

  const keyMoments = trace
    .filter((t) => t.classification === 'Blunder' || t.classification === 'Mistake' || t.classification === 'Inaccuracy' || t.classification === 'Brilliant' || t.ply === 1)
    .slice(0, 8);

  return {
    source: 'offline',
    tone,
    openingEco: opening.eco,
    openingName: opening.name,
    strategicTheme: moves.length < 10 ? 'Opening development and central fight' : 'Middlegame piece activity & tactical alertness',
    whiteAccuracy,
    blackAccuracy,
    whiteAcpl,
    blackAcpl,
    executiveSummary: `${summaryPrefix} ${turningPointNote}`,
    turningPointNote,
    actionItems,
    keyMoments: keyMoments.length > 0 ? keyMoments : trace.slice(0, 6),
  };
}
