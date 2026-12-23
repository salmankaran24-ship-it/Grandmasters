export interface EndgameStudy {
  id: string;
  title: string;
  category: 'Rook & Pawn' | 'Theoretical Draw' | 'Opposition';
  fen: string;
  sideToMove: 'w' | 'b';
  wdlBadge: string;
  dtzBadge: string;
  bestMoveUci: string;
  lessonText: string;
  keyRule: string;
}

export const ENDGAME_STUDIES: EndgameStudy[] = [
  {
    id: 'eg-lucena',
    title: 'Lucena Position — Building the Bridge',
    category: 'Rook & Pawn',
    fen: '1K1k4/1P6/8/8/8/8/r7/4R3 w - - 0 1',
    sideToMove: 'w',
    wdlBadge: 'WIN',
    dtzBadge: 'DTZ 9',
    bestMoveUci: 'e1e4',
    lessonText: 'With your pawn on the 7th rank and king in front of it, lift the rook to the 4th rank so you can later block checks with the famous “bridge.”',
    keyRule: 'Always keep the defending king cut off and lift your rook to the 4th rank.',
  },
  {
    id: 'eg-philidor',
    title: 'Philidor Position — 3rd Rank Defense',
    category: 'Theoretical Draw',
    fen: '3k4/8/3PK3/8/8/8/r7/3R4 b - - 0 1',
    sideToMove: 'b',
    wdlBadge: 'DRAW',
    dtzBadge: 'DTZ 0',
    bestMoveUci: 'a2a6',
    lessonText: 'Keep the rook passive on the 6th (your 3rd) rank until White advances the pawn; then swing immediately behind the pawn to deliver endless checks.',
    keyRule: 'Hold the 3rd rank until the pawn pushes, then check from behind.',
  },
  {
    id: 'eg-opposition',
    title: 'Direct King Opposition',
    category: 'Opposition',
    fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
    sideToMove: 'w',
    wdlBadge: 'WIN',
    dtzBadge: 'DTZ 11',
    bestMoveUci: 'e6f6',
    lessonText: 'Control the promotion pathway with your king in front of the pawn. Stepping aside smartly forces the defending king away from the key square.',
    keyRule: 'King on the 6th rank in front of the pawn guarantees promotion.',
  },
  {
    id: 'eg-vancura',
    title: 'Vancura Cutoff Principle',
    category: 'Rook & Pawn',
    fen: '6k1/8/P7/6r1/8/8/8/1K4R1 b - - 0 1',
    sideToMove: 'b',
    wdlBadge: 'DRAW',
    dtzBadge: 'DTZ 0',
    bestMoveUci: 'g5a5',
    lessonText: 'When defending against a rook pawn, target the pawn from the side on the 6th rank rather than passively sitting behind it.',
    keyRule: 'Lateral rook checks freeze a rook-pawn march.',
  },
  {
    id: 'eg-triangulation',
    title: 'Triangulation — Losing a Tempo',
    category: 'Opposition',
    fen: '8/8/3k4/3p4/3K4/4P3/8/8 w - - 0 1',
    sideToMove: 'w',
    wdlBadge: 'WIN',
    dtzBadge: 'DTZ 14',
    bestMoveUci: 'd4c3',
    lessonText: 'When direct opposition fails because of pawn geometry, march the king around a three-square triangle to pass the move back to your opponent.',
    keyRule: 'Use triangulation to put the defending king in mutual zugzwang.',
  },
  {
    id: 'eg-zugzwang',
    title: 'Mutual Zugzwang Breakthrough',
    category: 'Theoretical Draw',
    fen: '8/8/8/4k3/4P3/4K3/8/8 w - - 0 1',
    sideToMove: 'w',
    wdlBadge: 'DRAW',
    dtzBadge: 'DTZ 0',
    bestMoveUci: 'e3d3',
    lessonText: 'Wait before pushing the pawn past the king. Whoever must step aside loses the key square battle.',
    keyRule: 'Only advance a central pawn once your king reaches the 6th rank.',
  },
  {
    id: 'eg-fortress',
    title: 'Wrong-Color Rook Pawn Fortress',
    category: 'Theoretical Draw',
    fen: '7k/8/8/8/8/5B2/7P/6K1 w - - 0 1',
    sideToMove: 'w',
    wdlBadge: 'DRAW',
    dtzBadge: 'DTZ 0',
    bestMoveUci: 'g1f2',
    lessonText: 'A bishop cannot force Black’s king out of the h8 corner when the rook pawn promotes on a square of the opposite color.',
    keyRule: 'Wrong-color bishop + rook pawn is an unbreakable corner fortress.',
  },
];

export interface MasterGameMoment {
  plyIndex: number;
  prompt: string;
  bestSan: string;
  evalSwing: string;
  explanation: string;
  rejectedAlternative: string;
}

export interface MasterGame {
  id: string;
  title: string;
  white: string;
  black: string;
  year: number;
  eco: string;
  theme: string;
  result: string;
  pgn: string;
  keyMoment: MasterGameMoment;
}

export const MASTER_GAMES: MasterGame[] = [
  {
    id: 'mg-opera-1858',
    title: 'The Opera Game',
    white: 'Paul Morphy',
    black: 'Duke Karl & Count Isouard',
    year: 1858,
    eco: 'C41',
    theme: 'Development & Back-Rank Sacrifice',
    result: '1-0',
    pgn: '[Event "Paris Opera"]\n[Year "1858"]\n[ECO "C41"]\n[White "Paul Morphy"]\n[Black "Duke Karl"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0',
    keyMoment: {
      plyIndex: 30,
      prompt: 'Morphy sacrificed his queen on b8 next! What forced checkmate motif ended the game?',
      bestSan: 'Qb8+',
      evalSwing: 'M2',
      explanation: '16.Qb8+! deflects the knight off d7 so 17.Rd8# delivers an unforgettable back-rank mate.',
      rejectedAlternative: '16.Bxf6? lets Black escape with ...Be7.',
    },
  },
  {
    id: 'mg-immortal-1851',
    title: 'The Evergreen Attack',
    white: 'Adolf Anderssen',
    black: 'Lionel Kieseritzky',
    year: 1851,
    eco: 'C33',
    theme: 'King Hunt & Piece Activity',
    result: '1-0',
    pgn: '[Event "London Casual"]\n[Year "1851"]\n[ECO "C33"]\n[White "Adolf Anderssen"]\n[Black "Lionel Kieseritzky"]\n[Result "1-0"]\n\n1. e4 e5 2. f4 exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5 8. Nh4 Qg5 9. Nf5 c6 10. g4 Nf6 11. Rg1 cxb5 12. h4 Qg6 13. h5 Qg5 14. Qf3 Ng8 15. Bxf4 Qf6 16. Nc3 Bc5 17. Nd5 Qxb2 18. Bd6 Bxg1 19. e5 Qxa1+ 20. Ke2 Na6 21. Nxg7+ Kd8 22. Qf6+ Nxf6 23. Be7# 1-0',
    keyMoment: {
      plyIndex: 42,
      prompt: 'Down two rooks and a bishop, White finishes with a queen sacrifice. Find the move!',
      bestSan: 'Qf6+',
      evalSwing: 'M2',
      explanation: '22.Qf6+! forces 22...Nxf6 clearing e7 so 23.Be7# is pure checkmate harmony.',
      rejectedAlternative: '22.Be7+? Nxe7 loses the mating attack.',
    },
  },
  {
    id: 'mg-scholars-lesson',
    title: 'Fool’s Counter-Strike Mini-Study',
    white: 'Club Study',
    black: 'Tactical Response',
    year: 2024,
    eco: 'C50',
    theme: 'Early f7 Punishment',
    result: '1-0',
    pgn: '[Event "Study"]\n[Year "2024"]\n[ECO "C50"]\n[White "Study"]\n[Black "Opponent"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0',
    keyMoment: {
      plyIndex: 6,
      prompt: 'Black carelessly played 3...Nf6?? ignoring f7. How does White win immediately?',
      bestSan: 'Qxf7#',
      evalSwing: 'M1',
      explanation: 'The queen and c4 bishop form an unstoppable battery against f7.',
      rejectedAlternative: '4.Nf3 ignores the immediate mate in one.',
    },
  },
];

// === SM-2 SPACED-REPETITION TACTICAL TRAINER ===
export interface Sm2CardState {
  puzzleId: string;
  intervalDays: number;
  repetitions: number;
  easeFactor: number;
  dueTimestamp: number;
}

export interface Sm2PuzzleCard {
  id: string;
  title: string;
  motif: string;
  fen: string;
  solutionUci: string;
  hint: string;
  rating: number;
}

export const SM2_PUZZLE_DECK: Sm2PuzzleCard[] = [
  {
    id: 'sm2-1',
    title: 'Back-Rank Corridor',
    motif: 'Back-Rank Mate',
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    solutionUci: 'd1d8',
    hint: 'Black’s king is sealed behind its f/g/h pawns.',
    rating: 720,
  },
  {
    id: 'sm2-2',
    title: 'Smothered Corner Jump',
    motif: 'Smothered Mate',
    fen: '6rk/6pp/7N/8/8/8/8/6K1 w - - 0 1',
    solutionUci: 'h6f7',
    hint: 'Use the knight to strike h8 while the rook smothers the escape square.',
    rating: 1080,
  },
  {
    id: 'sm2-3',
    title: 'Royal Fork Strike',
    motif: 'Knight Fork',
    fen: 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1',
    solutionUci: 'd5c7',
    hint: 'Target both e8 and a8 in a single knight leap.',
    rating: 960,
  },
  {
    id: 'sm2-4',
    title: 'Pin Harvest',
    motif: 'Absolute Pin',
    fen: '4k3/4r3/8/8/8/8/4R3/4K3 w - - 0 1',
    solutionUci: 'e2e7',
    hint: 'The rook on e7 is pinned to the king.',
    rating: 650,
  },
];

/** Standard SM-2 algorithm updating interval, repetitions, and ease factor */
export function sm2Update(prev: Sm2CardState, quality: 1 | 3 | 4 | 5): Sm2CardState {
  let { intervalDays, repetitions, easeFactor } = prev;
  if (quality < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) intervalDays = 1;
    else if (repetitions === 1) intervalDays = 6;
    else intervalDays = Math.round(intervalDays * easeFactor);
    repetitions += 1;
  }
  easeFactor = Math.max(
    1.3,
    easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
  );
  return {
    puzzleId: prev.puzzleId,
    intervalDays,
    repetitions,
    easeFactor: Math.round(easeFactor * 100) / 100,
    dueTimestamp: Date.now() + intervalDays * 86_400_000,
  };
}
