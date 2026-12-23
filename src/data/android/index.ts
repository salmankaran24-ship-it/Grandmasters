import JSZip from 'jszip';
import { PROJECT_AND_UI_FILES } from './projectAndUi';
import { ENGINE_AND_AI_FILES } from './engineAndAi';
import { FEATURES_AND_TESTS_FILES } from './featuresAndTests';
import type { AndroidSourceFile } from './types';

export type { AndroidSourceFile };

export const ALL_ANDROID_FILES: AndroidSourceFile[] = [
  ...PROJECT_AND_UI_FILES,
  ...ENGINE_AND_AI_FILES,
  ...FEATURES_AND_TESTS_FILES,
];

export const DELIVERABLE_LABELS: Record<number, string> = {
  1: 'Project structure, version catalog & Manifest cutouts',
  2: 'MainActivity, ImmersiveSystemBars & ChessBoardScreen',
  3: 'Core chess engine, Zobrist hash & FEN/PGN codec',
  4: 'Stockfish WASM MultiPV bridge & Syzygy JNI CMake',
  5: '5 adaptive AI archetypes, Bot roster & dialogue',
  6: 'Gemini narrative commentator & offline fallback',
  7: 'FIDE monotonic clock & Room puzzle persistence',
  8: 'Chess.com / Lichess direct link loader',
  9: 'Unit tests & Compose UI test skeleton',
};

export async function downloadAndroidProjectZip(): Promise<void> {
  const zip = new JSZip();
  for (const file of ALL_ANDROID_FILES) {
    zip.file(file.path, file.code);
  }
  zip.file(
    'README.md',
    `# Grandmaster Studio (Android)\n\nMulti-module Kotlin + Jetpack Compose (Material 3) offline-first chess architecture.\n\n## Modules\n- :app — Edge-to-edge host activity & navigation\n- :core:chess-engine — Pure Kotlin rules, Zobrist hashing, FEN/PGN codec\n- :core:ai-engine — Stockfish WASM bridge, adaptive AI, Syzygy JNI CMake, Gemini commentator\n- :feature:board — Immersive Compose Canvas board, FIDE monotonic clock\n- :feature:analysis — MultiPV panel, WDL bar, direct Lichess/Chess.com link loader\n- :feature:puzzles — Daily puzzle ladder\n- :data:persistence — Room database & DataStore preferences\n\nGenerated via Grandmaster Studio.\n`
  );
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'GrandmasterStudio-Android.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
