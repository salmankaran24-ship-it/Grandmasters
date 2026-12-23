import React, { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import type { ThemePalette } from '../theme/designTokens';

interface BlueprintSpecsDrawerProps {
  open: boolean;
  palette: ThemePalette;
  onClose: () => void;
}

const SPECS = [
  {
    id: 'theme',
    label: 'Theme.kt',
    code: `// Material 3 Exact Color System (Dark Charcoal & Light)
object ChessPalette {
    // Dark Theme (Default)
    val DarkBg = Color(0xFF302E2B)
    val DarkSurfaceElevated = Color(0xFF262421)
    val DarkSurfaceRecessed = Color(0xFF21201D)
    val AccentGreen = Color(0xFF81B64C)
    val AccentGreenHover = Color(0xFF95BB4A)
    val AccentGreenBevel = Color(0xFF45753C)
    val Danger = Color(0xFFCA3431)
    val DangerAlt = Color(0xFFFA412D)
    val Warning = Color(0xFFF7C631)
    val Mistake = Color(0xFFFFA459)
    val Brilliant = Color(0xFF1BACA6)
    val Great = Color(0xFF5C8BB0)
    val Best = Color(0xFF96BC4B)
    val Book = Color(0xFFA88865)
    val DividerDark = Color(0xFF3D3B38)

    // Classic Green Board
    val SquareLight = Color(0xFFEBECD0)
    val SquareDark = Color(0xFF739552)
    val LastLight = Color(0x99F5F682) // alpha 0.60
    val LastDark = Color(0xB3B9CA43)  // alpha 0.70
    val PremoveLight = Color(0xA6EB7D6A)
    val PremoveDark = Color(0xA6D36C50)
}`,
  },
  {
    id: 'screen',
    label: 'ChessScreen.kt',
    code: `@Composable
fun ChessGameScreen(
    state: GameState,
    onMove: (Move) -> Unit,
    onScrubPly: (Int) -> Unit,
    onFlip: () -> Unit,
    onOpenOptions: () -> Unit,
) {
    Column(Modifier.fillMaxSize().background(ChessPalette.DarkBg)) {
        // 1. Top App Bar (56dp)
        TopAppBar(modifier = Modifier.height(56.dp), ...)
        // 2. Opponent Header (64dp, 40dp avatar r=6dp, clock pill min 76x38dp)
        PlayerHeader(player = state.opponent, clock = state.opponentClock, height = 64.dp)
        // 3. Interactive Board (1:1) + Vertical WDL Eval Bar (20dp wide, r=4dp)
        Row(Modifier.fillMaxWidth().weight(1f), verticalAlignment = Alignment.CenterVertically) {
            VerticalWdlEvalBar(state.eval, width = 20.dp, cornerRadius = 4.dp)
            ChessBoardCanvas(
                state = state,
                hitboxExpansion = 0.22f, // min 48.dp
                liftOffsetSquares = -1.15f,
                dragScale = 1.22f,
                snapBackSpring = spring(stiffness = 420f, dampingRatio = 28f / (2f * sqrt(420f))),
                onMove = onMove,
            )
        }
        // 4. Bottom User Header (64dp)
        PlayerHeader(player = state.user, clock = state.userClock, height = 64.dp)
        // 5. Move-Pair Ribbon & Scrubber (52dp)
        MoveRibbonScrubber(state.moves, state.currentPly, onScrubPly)
        // 6. Bottom In-Game Action Menu (60dp, min 48dp targets)
        BottomActionBar(onOpenOptions = onOpenOptions, ...)
    }
}`,
  },
  {
    id: 'sync',
    label: 'onMoveResolved.ts',
    code: `// Single frame-synced emitter committing state, visual settle,
// procedural Web Audio synthesis, and haptic feedback on the exact same rAF.
export function onMoveResolved(
  event: MoveResolvedEvent,
  commitStateAndVisual: (nextState: GameState, move: MoveRecord) => void
): void {
  requestAnimationFrame(() => {
    // 1. Atomic state commit + 110ms landing squash-and-settle / 90ms capture dissolve
    commitStateAndVisual(event.nextState, event.move);
    // 2. Zero-latency Web Audio procedural voice (120ms wooden room convolver @ 12% wet)
    playSound(event.soundEvent);
    // 3. Rate-limited non-blocking haptic pulse (Core Haptics / VibrationEffect / vibrate)
    triggerHapticEvent(event.hapticEvent, event.hapticsEnabled);
  });
}`,
  },
  {
    id: 'haptics',
    label: 'AudioHaptics.kt',
    code: `// Native Android VibrationEffect mapping mirrored by haptics.ts
fun triggerHaptic(context: Context, event: HapticEvent) {
    val vibrator = context.getSystemService(Vibrator::class.java) ?: return
    val effect = when (event) {
        HapticEvent.GRAB -> VibrationEffect.createOneShot(10L, 89)
        HapticEvent.HOVER_LEGAL -> VibrationEffect.createOneShot(6L, 46)
        HapticEvent.HOVER_CAPTURE -> VibrationEffect.createOneShot(10L, 77)
        HapticEvent.MOVE -> VibrationEffect.createOneShot(18L, 153)
        HapticEvent.CAPTURE -> VibrationEffect.createWaveform(longArrayOf(0, 15, 18, 10), intArrayOf(0, 230, 0, 180), -1)
        HapticEvent.CHECK -> VibrationEffect.createWaveform(longArrayOf(0, 20, 30, 32), intArrayOf(0, 217, 0, 217), -1)
        HapticEvent.CHECKMATE -> VibrationEffect.createWaveform(longArrayOf(0, 25, 35, 25, 35, 55), intArrayOf(0, 255, 0, 255, 0, 255), -1)
        HapticEvent.ILLEGAL -> VibrationEffect.createWaveform(longArrayOf(0, 12, 24, 12), intArrayOf(0, 72, 0, 72), -1)
    }
    vibrator.vibrate(effect)
}`,
  },
];

export const BlueprintSpecsDrawer: React.FC<BlueprintSpecsDrawerProps> = ({
  open,
  palette,
  onClose,
}) => {
  const [activeId, setActiveId] = useState(SPECS[0].id);
  const [copied, setCopied] = useState(false);

  if (!open) return null;
  const active = SPECS.find((s) => s.id === activeId) ?? SPECS[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(active.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: palette.surfaceElevated,
          borderColor: palette.divider,
          color: palette.textPrimary,
        }}
        className="w-full max-w-2xl rounded-t-2xl sm:rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-14 px-4 border-b flex items-center justify-between shrink-0"
          style={{ borderColor: palette.divider }}
        >
          <span className="text-sm font-bold">Compose & Architecture Contracts</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close specs drawer"
            className="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-black/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          className="flex items-center gap-1 px-3 py-2 border-b overflow-x-auto shrink-0"
          style={{ borderColor: palette.divider }}
        >
          {SPECS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveId(s.id)}
              style={{
                backgroundColor: s.id === activeId ? palette.activePlyBg : 'transparent',
                color: s.id === activeId ? palette.textPrimary : palette.textSecondary,
                borderBottomColor: s.id === activeId ? palette.accentGreen : 'transparent',
              }}
              className="px-3 py-1.5 rounded-md border-b-2 text-xs font-mono font-semibold whitespace-nowrap cursor-pointer"
            >
              {s.label}
            </button>
          ))}
          <button
            type="button"
            onClick={handleCopy}
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer shrink-0"
            style={{ backgroundColor: palette.accentGreen, color: '#FFFFFF' }}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        <pre
          style={{ backgroundColor: palette.surfaceRecessed, color: palette.textPrimary }}
          className="flex-1 overflow-auto p-4 text-[11px] leading-relaxed font-mono"
        >
          <code>{active.code}</code>
        </pre>
      </div>
    </div>
  );
};
