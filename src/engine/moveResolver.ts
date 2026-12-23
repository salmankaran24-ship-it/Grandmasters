/**
 * Synchronizes visual settle, stereo-panned procedural audio synthesis,
 * and critical-events-only haptic firing on the exact same animation frame.
 */

import {
  playSound,
  resolvePrioritySoundEvent,
} from './soundEngine';
import { triggerHapticEvent, type HapticEvent } from './haptics';

export interface MoveResolvedContext {
  isSelf?: boolean;
  isCapture: boolean;
  isCastle: boolean;
  isPromotion: boolean;
  isCheck: boolean;
  isCheckmate: boolean;
  isDraw: boolean;
  outcome?: 'victory' | 'defeat' | 'draw';
  fileIndex?: number;
  hapticsEnabled: boolean;
  onVisualSettle: () => void;
}

export function onMoveResolved(ctx: MoveResolvedContext): void {
  const soundEvent = resolvePrioritySoundEvent({
    isSelf: ctx.isSelf ?? true,
    isCapture: ctx.isCapture,
    isCastle: ctx.isCastle,
    isPromotion: ctx.isPromotion,
    isCheck: ctx.isCheck,
    isCheckmate: ctx.isCheckmate,
    isDraw: ctx.isDraw,
    outcome: ctx.outcome,
    fileIndex: ctx.fileIndex,
  });

  // Critical events only — move & castle remain strictly silent for haptics
  const hapticEvent: HapticEvent = ctx.isCheckmate
    ? 'checkmate'
    : ctx.isCheck
      ? 'check'
      : ctx.isPromotion
        ? 'promote'
        : ctx.isCapture
          ? 'capture'
          : ctx.isCastle
            ? 'castle'
            : 'move';

  requestAnimationFrame(() => {
    ctx.onVisualSettle();
    playSound(soundEvent, { fileIndex: ctx.fileIndex });
    triggerHapticEvent(hapticEvent, ctx.hapticsEnabled);
  });
}
