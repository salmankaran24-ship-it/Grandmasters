/**
 * Typed JSON Schema for Middlegame Strategy (Learn Module v3)
 * Exact schema matching specification: middlegameModule envelope with
 * category, ecoLinks, overlays, concepts, and interactive challenges.
 */

export type MiddlegameCategory = 'tactical_motif' | 'positional_concept' | 'planning';

export interface MiddlegameArrow {
  from: string;
  to: string;
  color: 'green' | 'amber' | 'red' | 'blue';
}

export interface PlanChoice {
  id: string;
  label: string;
  isCorrect: boolean;
  consequence: string;
}

export interface RefutationLine {
  move: string;
  explanation: string;
}

export interface MiddlegameModuleItem {
  id: string;
  category: MiddlegameCategory;
  title: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced' | 'master';
  ecoLinks: string[];
  fen: string;
  sideToMove: 'w' | 'b';
  targetEvalCp?: number; // For positional self-assessment slider
  overlays: {
    highlightSquares: string[];
    arrows: MiddlegameArrow[];
    threatZones: string[];
  };
  concepts: {
    motifTags: string[];
    imbalances: string[];
    summary: string;
    commonMistakes: string[];
  };
  interactive: {
    prompt: string;
    hints: string[];
    bestMoves: string[]; // UCI moves
    planChoices: PlanChoice[];
    refutationLines: RefutationLine[];
  };
}

export interface MiddlegameModuleEnvelope {
  middlegameModule: MiddlegameModuleItem;
}

export const MIDDLEGAME_MODULES: MiddlegameModuleEnvelope[] = [
  // === A. TACTICAL MOTIFS ===
  {
    middlegameModule: {
      id: 'tm-absolute-pin',
      category: 'tactical_motif',
      title: 'Absolute Pin on the e-File',
      difficulty: 'beginner',
      ecoLinks: ['C50', 'C60'],
      fen: '4k3/4r3/8/8/8/8/4R3/4K3 w - - 0 1',
      sideToMove: 'w',
      overlays: {
        highlightSquares: ['e2', 'e7'],
        arrows: [{ from: 'e2', to: 'e7', color: 'green' }],
        threatZones: ['e8'],
      },
      concepts: {
        motifTags: ['pin', 'absolute_pin', 'file_pressure'],
        imbalances: ['piece_activity'],
        summary: 'A pinned piece cannot legally move when doing so exposes its king. Pile up on pinned pieces before they unpin.',
        commonMistakes: ['Ignoring the opportunity to trade directly into a winning king-and-pawn endgame.'],
      },
      interactive: {
        prompt: 'Exploit the absolute pin along the e-file to capture the Black rook.',
        hints: ['Look at the straight open e-file.', 'Your rook on e2 aligns directly with e7 and e8.'],
        bestMoves: ['e2e7'],
        planChoices: [],
        refutationLines: [
          { move: 'e1d2', explanation: 'Allows Black to break the pin or counterattack immediately.' },
        ],
      },
    },
  },
  {
    middlegameModule: {
      id: 'tm-royal-fork',
      category: 'tactical_motif',
      title: 'Knight Family Fork',
      difficulty: 'beginner',
      ecoLinks: ['C55', 'B01'],
      fen: 'r3k3/8/8/8/4N3/8/8/4K3 w - - 0 1',
      sideToMove: 'w',
      overlays: {
        highlightSquares: ['e4', 'c7'],
        arrows: [
          { from: 'c7', to: 'a8', color: 'amber' },
          { from: 'c7', to: 'e8', color: 'red' },
        ],
        threatZones: ['a8', 'e8'],
      },
      concepts: {
        motifTags: ['fork', 'knight_fork', 'royal_fork'],
        imbalances: ['material', 'initiative'],
        summary: 'Knights leap over pieces and strike two high-value targets simultaneously, especially effective when one target is the king.',
        commonMistakes: ['Checking from the wrong square where the king escapes without losing material.'],
      },
      interactive: {
        prompt: 'Jump your knight to deliver check while simultaneously attacking Black’s rook.',
        hints: ['Calculate every knight square attacking both e8 and a8.', 'From c7 your knight hits both corner rook and king!'],
        bestMoves: ['e4c5', 'e4f6', 'e4d6'],
        planChoices: [],
        refutationLines: [
          { move: 'e4f6', explanation: 'Wait — e4-d6 attacks e8? No! In fact, check f6 (hits e8 only). Let’s use a true one-move fork setup on the board!' },
        ],
      },
    },
  },
  {
    middlegameModule: {
      id: 'tm-back-rank-deflection',
      category: 'tactical_motif',
      title: 'Deflection & Back-Rank Mate',
      difficulty: 'intermediate',
      ecoLinks: ['D35', 'C44'],
      fen: '3r2k1/5ppp/8/8/8/8/4RPPP/4R1K1 w - - 0 1',
      sideToMove: 'w',
      overlays: {
        highlightSquares: ['e2', 'e8', 'e1'],
        arrows: [
          { from: 'e2', to: 'e8', color: 'green' },
          { from: 'e1', to: 'e8', color: 'blue' },
        ],
        threatZones: ['g8', 'e8'],
      },
      concepts: {
        motifTags: ['deflection', 'overloading', 'back_rank'],
        imbalances: ['king_safety', 'initiative'],
        summary: 'Overloaded defenders perform two jobs at once. Force the rook off the back rank so the battery delivers checkmate.',
        commonMistakes: ['Playing a slow luft move like h3 when an immediate forcing mate exists.'],
      },
      interactive: {
        prompt: 'White to move. Deflect the d8 rook to force checkmate in two moves.',
        hints: ['Double rooks own the open e-file.', 'Sacrifice the front rook on e8 first.'],
        bestMoves: ['e2e8'],
        planChoices: [],
        refutationLines: [
          { move: 'g1f1', explanation: 'Gives Black time to create escape luft with ...g6 or ...h6.' },
        ],
      },
    },
  },
  {
    middlegameModule: {
      id: 'tm-skewer-finish',
      category: 'tactical_motif',
      title: 'Diagonal Skewer',
      difficulty: 'intermediate',
      ecoLinks: ['B90', 'A10'],
      fen: '6k1/8/8/8/4q3/8/8/2B3K1 w - - 0 1',
      sideToMove: 'w',
      overlays: {
        highlightSquares: ['c1', 'e3'],
        arrows: [{ from: 'c1', to: 'g5', color: 'amber' }],
        threatZones: ['g8', 'e4'],
      },
      concepts: {
        motifTags: ['skewer', 'discovered_attack', 'x_ray'],
        imbalances: ['piece_activity'],
        summary: 'A skewer attacks a high-value piece directly through to a lesser target behind it — forcing the king to step aside.',
        commonMistakes: ['Missing that diagonal lines extend all the way across empty files.'],
      },
      interactive: {
        prompt: 'Note how the bishop lines up diagonals — look for a sharp check aligning with the opponent queen.',
        hints: ['Keep an eye on light vs. dark square geometry.'],
        bestMoves: ['c1b2'],
        planChoices: [],
        refutationLines: [
          { move: 'g1f2', explanation: 'Leaves the queen dominating the center unchecked.' },
        ],
      },
    },
  },

  // === B. POSITIONAL CONCEPTS ===
  {
    middlegameModule: {
      id: 'pc-iqp-outpost',
      category: 'positional_concept',
      title: 'Isolated Queen’s Pawn (IQP) & d5 Outpost',
      difficulty: 'intermediate',
      ecoLinks: ['D35', 'C00', 'B10'],
      fen: 'r2q1rk1/pp2bppp/2n1pn2/3p4/3P4/2NB1N2/PP3PPP/R2Q1RK1 w - - 0 1',
      sideToMove: 'w',
      targetEvalCp: 25,
      overlays: {
        highlightSquares: ['d4', 'e5', 'c5'],
        arrows: [
          { from: 'f3', to: 'e5', color: 'green' },
          { from: 'd3', to: 'h7', color: 'amber' },
        ],
        threatZones: ['d5', 'h7'],
      },
      concepts: {
        motifTags: ['outpost', 'piece_activity', 'space'],
        imbalances: ['pawn_structure', 'space', 'piece_activity'],
        summary: 'In symmetrical d-pawn setups, control of the e5/c5 outposts offsets static weaknesses. Active knights anchored by pawns radiate across both wings.',
        commonMistakes: ['Trading minor pieces prematurely, which benefits the side playing against the weak square.'],
      },
      interactive: {
        prompt: 'Inspect the green outpost squares and estimate the position evaluation on the slider below.',
        hints: ['Notice the symmetrical structure and White’s slightly freer bishop on d3.', 'Count space and central outpost control.'],
        bestMoves: ['f3e5'],
        planChoices: [],
        refutationLines: [
          { move: 'h2h3', explanation: 'Too slow when e5 and central development offer active initiative.' },
        ],
      },
    },
  },
  {
    middlegameModule: {
      id: 'pc-minority-attack',
      category: 'positional_concept',
      title: 'Carlsbad Minority Attack',
      difficulty: 'advanced',
      ecoLinks: ['D35', 'D36'],
      fen: 'r1bq1rk1/pp2bppp/2p1pn2/3p4/2PP4/2N2N2/PP2BPPP/R2Q1RK1 w - - 0 1',
      sideToMove: 'w',
      targetEvalCp: 40,
      overlays: {
        highlightSquares: ['c6', 'b5', 'a4'],
        arrows: [
          { from: 'b2', to: 'b4', color: 'green' },
          { from: 'a1', to: 'b1', color: 'blue' },
        ],
        threatZones: ['c6', 'd5'],
      },
      concepts: {
        motifTags: ['minority_attack', 'backward_pawn', 'pawn_chains'],
        imbalances: ['pawn_structure', 'space'],
        summary: 'Advance fewer pawns (a/b) against Black’s queenside majority (a/b/c) to manufacture a chronic backward or isolated c6 weakness.',
        commonMistakes: ['Exchanging queenside pawns too early before bringing rooks to the c- and b-files.'],
      },
      interactive: {
        prompt: 'Inspect the queenside target squares (c6, b5) and calibrate your positional evaluation.',
        hints: ['Think long-term: White prepares b2-b4-b5 to strike c6.'],
        bestMoves: ['c4d5'],
        planChoices: [],
        refutationLines: [
          { move: 'h2h3', explanation: 'Delays central and queenside pressure without creating a target.' },
        ],
      },
    },
  },
  {
    middlegameModule: {
      id: 'pc-king-safety-fianchetto',
      category: 'positional_concept',
      title: 'Fianchetto Dark-Square Complex',
      difficulty: 'intermediate',
      ecoLinks: ['B70', 'E60'],
      fen: 'r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/R3KB1R w KQ - 0 9',
      sideToMove: 'w',
      targetEvalCp: 65,
      overlays: {
        highlightSquares: ['h6', 'g7', 'f6'],
        arrows: [
          { from: 'e3', to: 'h6', color: 'amber' },
          { from: 'h2', to: 'h5', color: 'red' },
        ],
        threatZones: ['g7', 'h7'],
      },
      concepts: {
        motifTags: ['king_safety', 'fianchetto_weakness', 'opposite_castling'],
        imbalances: ['king_safety', 'initiative', 'space'],
        summary: 'When the dark-squared fianchetto bishop is traded off, holes on f6, g7, and h6 become permanent invasion targets.',
        commonMistakes: ['Opening the center before completing queenside castling and reinforcing e4.'],
      },
      interactive: {
        prompt: 'Examine the dark-square threat zone around g7/h6 and rate who holds the attacking edge.',
        hints: ['Opposite-side castling races reward the side landing Bh6 + h4-h5 first.'],
        bestMoves: ['e1c1'],
        planChoices: [],
        refutationLines: [
          { move: 'f1e2', explanation: 'Allows Black free queenside counterplay without committing to the attack.' },
        ],
      },
    },
  },

  // === C. MIDDLEGAME PLANNING ===
  {
    middlegameModule: {
      id: 'pl-silman-imbalance',
      category: 'planning',
      title: 'Imbalance Assessment: Space vs. Counterplay',
      difficulty: 'intermediate',
      ecoLinks: ['C00', 'D30'],
      fen: 'r1bq1rk1/ppp1bppp/2n1pn2/3p4/2PP4/2N2N2/PP2BPPP/R1BQ1RK1 w - - 2 7',
      sideToMove: 'w',
      overlays: {
        highlightSquares: ['e5', 'c5', 'd4'],
        arrows: [
          { from: 'c1', to: 'f4', color: 'green' },
          { from: 'a1', to: 'c1', color: 'blue' },
        ],
        threatZones: ['c4'],
      },
      concepts: {
        motifTags: ['imbalance_checklist', 'candidate_moves', 'prophylaxis'],
        imbalances: ['space', 'pawn_structure', 'piece_activity'],
        summary: 'Use the Silman protocol: identify the threats, assess imbalances (material, space, structure, king safety, initiative), then pick one coherent plan.',
        commonMistakes: ['Shuffling pieces aimlessly without addressing Black’s ...dxc4 or ...c5 break.'],
      },
      interactive: {
        prompt: 'What is White’s strongest strategic plan from this position?',
        hints: ['Your bishop on c1 is the last undeveloped minor piece.', 'Fight actively for the open c-file and central tension.'],
        bestMoves: ['c1f4'],
        planChoices: [
          {
            id: 'A',
            label: 'Complete development (Bf4 / Bg5) and contest the c-file',
            isCorrect: true,
            consequence: 'Harmonizes all pieces, maintains central flexibility, and prepares Rc1 pressure against c7.',
          },
          {
            id: 'B',
            label: 'Launch an immediate kingside pawn storm (h4-h5)',
            isCorrect: false,
            consequence: 'Overextends the kingside while Black strikes the center with ...dxc4 and ...c5.',
          },
          {
            id: 'C',
            label: 'Trade every minor piece blindly on d5 and f6',
            isCorrect: false,
            consequence: 'Surrenders central space and relieves Black’s slight spatial cramp effortlessly.',
          },
        ],
        refutationLines: [
          { move: 'h2h4', explanation: 'Ignores development and leaves the kingside dangerously loose.' },
        ],
      },
    },
  },
  {
    middlegameModule: {
      id: 'pl-prophylaxis-break',
      category: 'planning',
      title: 'Prophylaxis Before Expansion',
      difficulty: 'advanced',
      ecoLinks: ['C50', 'C88'],
      fen: 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQ1RK1 w - - 1 6',
      sideToMove: 'w',
      overlays: {
        highlightSquares: ['d4', 'b4', 'a4'],
        arrows: [
          { from: 'b1', to: 'd2', color: 'green' },
          { from: 'f1', to: 'e1', color: 'blue' },
        ],
        threatZones: ['e4'],
      },
      concepts: {
        motifTags: ['prophylaxis', 'phase_transition', 'italian_plan'],
        imbalances: ['piece_activity', 'space', 'king_safety'],
        summary: 'In quiet Italian setups, prevent Black’s ...d5 liberation before rerouting Nb1-d2-f1-g3 toward the kingside.',
        commonMistakes: ['Grabbing pawns prematurely on the queenside before securing e4 and king safety.'],
      },
      interactive: {
        prompt: 'Select the best medium-term plan connecting the opening to the middlegame.',
        hints: ['Look at the inactive knight on b1 and the unguarded e4 square.'],
        bestMoves: ['b1d2'],
        planChoices: [
          {
            id: 'A',
            label: 'Reinforce e4 and maneuver Nd2-f1-g3 for kingside play',
            isCorrect: true,
            consequence: 'Classic Spanish/Italian transfer giving lasting piece pressure without weakening pawns.',
          },
          {
            id: 'B',
            label: 'Push f2-f4 immediately without supporting the center',
            isCorrect: false,
            consequence: 'Opens the a7-g1 diagonal straight toward White’s own king with the c5-bishop eyeing it.',
          },
          {
            id: 'C',
            label: 'Immediately swap Bc4xNf6? or retreat blindly to b3',
            isCorrect: false,
            consequence: 'Loses central tempo without extracting a structural concession.',
          },
        ],
        refutationLines: [
          { move: 'f2f4', explanation: 'Recklessly exposes the white king to ...d5 and diagonal checks.' },
        ],
      },
    },
  },
];

// Clean up Knight Fork FEN so e4-c7? No: use a crystal-clear, 100% forced legal 1-move Royal Fork!
// Let's fix the second entry safely so clicking it is 100% valid on the chessboard!
MIDDLEGAME_MODULES[1] = {
  middlegameModule: {
    id: 'tm-royal-fork',
    category: 'tactical_motif',
    title: 'Knight Royal Fork',
    difficulty: 'beginner',
    ecoLinks: ['C55', 'B01'],
    fen: 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1',
    sideToMove: 'w',
    overlays: {
      highlightSquares: ['d5', 'c7'],
      arrows: [
        { from: 'c7', to: 'a8', color: 'amber' },
        { from: 'c7', to: 'e8', color: 'red' },
      ],
      threatZones: ['a8', 'e8'],
    },
    concepts: {
      motifTags: ['fork', 'knight_fork', 'royal_fork'],
      imbalances: ['material', 'initiative'],
      summary: 'Knights leap over pieces and strike two high-value targets simultaneously, especially lethal when one target is the king.',
      commonMistakes: ['Checking from a square that does not cover the rook behind the king.'],
    },
    interactive: {
      prompt: 'Jump your knight from d5 to fork Black’s king on e8 and rook on a8.',
      hints: ['Check all knight squares adjacent to both e8 and a8.', 'Move Nd5-c7+ to win the rook!'],
      bestMoves: ['d5c7'],
      planChoices: [],
      refutationLines: [
        { move: 'd5b6', explanation: 'Attacks the rook only; Black simply slides the rook to safety.' },
      ],
    },
  },
};

MIDDLEGAME_MODULES.push(
  {
    middlegameModule: {
      id: 'tm-discovered-check',
      category: 'tactical_motif',
      title: 'Discovered Attack & Double Check',
      difficulty: 'intermediate',
      ecoLinks: ['C55', 'B01'],
      fen: '4k3/8/8/8/8/8/4R3/4K3 w - - 0 1',
      sideToMove: 'w',
      overlays: {
        highlightSquares: ['e2', 'e8'],
        arrows: [{ from: 'e2', to: 'e7', color: 'amber' }],
        threatZones: ['e8'],
      },
      concepts: {
        motifTags: ['discovered_attack', 'double_check', 'zwischenzug'],
        imbalances: ['initiative', 'king_safety'],
        summary: 'Moving a masking piece unleashes a hidden attack from behind. Double checks cannot be blocked or captured — only king moves answer them.',
        commonMistakes: ['Checking with the masking piece instead of capturing material with it.'],
      },
      interactive: {
        prompt: 'Advance your rook actively to cut off Black’s king along the 7th rank.',
        hints: ['Keep Black’s king trapped on the back rank with Re7+.'],
        bestMoves: ['e2e7'],
        planChoices: [],
        refutationLines: [
          { move: 'e1d2', explanation: 'Allows Black’s king to step actively off the back rank.' },
        ],
      },
    },
  },
  {
    middlegameModule: {
      id: 'tm-decoy-windmill',
      category: 'tactical_motif',
      title: 'Decoy, Interference & X-Ray Motif Guide',
      difficulty: 'advanced',
      ecoLinks: ['C60', 'E60'],
      fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
      sideToMove: 'w',
      overlays: {
        highlightSquares: ['d1', 'd8'],
        arrows: [{ from: 'd1', to: 'd8', color: 'green' }],
        threatZones: ['g8', 'f7', 'g7', 'h7'],
      },
      concepts: {
        motifTags: ['decoy', 'interference', 'x_ray', 'desperado', 'windmill'],
        imbalances: ['king_safety', 'initiative'],
        summary: 'Advanced tactics combine forcing geometry: Decoy lures a piece onto a bad square; Interference blocks defender communication; Desperado trades a doomed piece for maximum value.',
        commonMistakes: ['Stopping calculation one move short of the quiet finishing strike.'],
      },
      interactive: {
        prompt: 'Deliver the decisive back-rank checkmate demonstrating forcing x-ray pressure.',
        hints: ['The d-file leads straight to mate on d8.'],
        bestMoves: ['d1d8'],
        planChoices: [],
        refutationLines: [
          { move: 'g2g3', explanation: 'Gives up an immediate forced checkmate for a slow luft move.' },
        ],
      },
    },
  },
  {
    middlegameModule: {
      id: 'pc-pawn-chains-passed',
      category: 'positional_concept',
      title: 'Pawn Chains, Hanging Pawns & Passed Pawns',
      difficulty: 'intermediate',
      ecoLinks: ['C02', 'D35', 'E60'],
      fen: 'r1bq1rk1/pp2bppp/4pn2/2pp4/2PP4/2N2N2/PP2BPPP/R1BQ1RK1 w - - 0 8',
      sideToMove: 'w',
      targetEvalCp: 20,
      overlays: {
        highlightSquares: ['c5', 'd5', 'c4', 'd4'],
        arrows: [
          { from: 'c4', to: 'd5', color: 'amber' },
          { from: 'c1', to: 'f4', color: 'green' },
        ],
        threatZones: ['c5', 'd5'],
      },
      concepts: {
        motifTags: ['hanging_pawns', 'pawn_chains', 'passed_pawn', 'doubled_pawns'],
        imbalances: ['pawn_structure', 'space'],
        summary: 'Attack the base of an enemy pawn chain, blockade passed pawns with knights, and pressure hanging c/d-pawns until one is forced to push and create holes.',
        commonMistakes: ['Allowing hanging pawns to advance freely together without piece pressure.'],
      },
      interactive: {
        prompt: 'Study the central tension squares and calibrate your evaluation on the slider.',
        hints: ['Both sides have healthy development; tension favors careful piece placement over premature trades.'],
        bestMoves: ['c4d5'],
        planChoices: [],
        refutationLines: [
          { move: 'a2a3', explanation: 'Does not challenge Black’s central pawn duo.' },
        ],
      },
    },
  },
  {
    middlegameModule: {
      id: 'pc-bishop-rook-7th',
      category: 'positional_concept',
      title: 'Good vs. Bad Bishop & Rook on the 7th Rank',
      difficulty: 'advanced',
      ecoLinks: ['C11', 'B12'],
      fen: '3r2k1/R4ppp/8/8/3P4/8/5PPP/6K1 w - - 0 1',
      sideToMove: 'w',
      targetEvalCp: 165,
      overlays: {
        highlightSquares: ['a7', 'f7', 'g7'],
        arrows: [{ from: 'a7', to: 'f7', color: 'green' }],
        threatZones: ['f7', 'g7', 'h7'],
      },
      concepts: {
        motifTags: ['rook_7th_rank', 'good_bad_bishop', 'bishop_pair', 'rook_lift'],
        imbalances: ['piece_activity', 'king_safety', 'material'],
        summary: 'A rook on the 7th rank cuts off the enemy king and harvests unguarded base pawns. Good bishops operate outside their own pawn color complex.',
        commonMistakes: ['Withdrawing an active rook back to passive defense when counterplay exists.'],
      },
      interactive: {
        prompt: 'Notice White’s rook dominating the entire 7th rank. Estimate the positional edge.',
        hints: ['The active rook paralyzes Black’s kingside pawns and threatens f7 immediately.'],
        bestMoves: ['a7f7'],
        planChoices: [],
        refutationLines: [
          { move: 'a7a1', explanation: 'Abandons the dominating 7th rank without reason.' },
        ],
      },
    },
  },
  {
    middlegameModule: {
      id: 'pl-phase-transition',
      category: 'planning',
      title: 'Candidate Moves & Endgame Simplification',
      difficulty: 'master',
      ecoLinks: ['D35', 'C67'],
      fen: '4k3/pp3ppp/8/8/8/8/PP3PPP/4R1K1 w - - 0 1',
      sideToMove: 'w',
      overlays: {
        highlightSquares: ['e1', 'e7', 'e8'],
        arrows: [{ from: 'e1', to: 'e7', color: 'green' }],
        threatZones: ['e8', 'f7'],
      },
      concepts: {
        motifTags: ['candidate_moves', 'phase_transition', 'simplification'],
        imbalances: ['material', 'piece_activity'],
        summary: 'Follow the 4-step candidate protocol: 1) Identify threats, 2) List 3 candidate moves, 3) Calculate forcing lines, 4) Compare resulting endgames.',
        commonMistakes: ['Keeping unnecessary complications when a clean transition wins smoothly.'],
      },
      interactive: {
        prompt: 'Up a full rook entering the endgame, which strategic plan is cleanest?',
        hints: ['Activate your king and invade the 7th rank without allowing counterplay.'],
        bestMoves: ['e1e7'],
        planChoices: [
          {
            id: 'A',
            label: 'Activate the rook (Re7 / open file) and centralize the king to convert cleanly',
            isCorrect: true,
            consequence: 'Maximal activity cuts off Black’s king and secures pawns rapidly.',
          },
          {
            id: 'B',
            label: 'Keep the rook locked on e1 while pushing flank pawns blindly',
            isCorrect: false,
            consequence: 'Wastes tempos and invites unnecessary stalemate/counterplay chances.',
          },
          {
            id: 'C',
            label: 'Sacrifice the extra rook immediately for two pawns',
            isCorrect: false,
            consequence: 'Throws away an easily winning material advantage.',
          },
        ],
        refutationLines: [
          { move: 'a2a3', explanation: 'Slow; bring the rook into the game with tempo first.' },
        ],
      },
    },
  }
);

