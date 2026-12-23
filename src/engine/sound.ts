/**
 * Compatibility adapter forwarding legacy calls to ChessSoundEngine
 * and critical-events-only haptics.ts.
 */

import {
  chessSoundEngine,
  playSound,
  warmUpAudioEngine,
  applyAudioSettings,
  getAudioSettings,
  dispatchMoveSound,
  playMoveAudio,
  type SoundEvent,
  type AudioSettings,
  type PlaySoundOptions,
  type MoveAudioLike,
} from './soundEngine';
import { triggerHapticEvent, type HapticEvent } from './haptics';

export {
  chessSoundEngine,
  warmUpAudioEngine,
  applyAudioSettings,
  getAudioSettings,
  dispatchMoveSound,
  playMoveAudio,
};
export type { SoundEvent, AudioSettings, PlaySoundOptions, MoveAudioLike, HapticEvent };

export type SoundKind =
  | 'grab'
  | 'move'
  | 'move-self'
  | 'move-opponent'
  | 'capture'
  | 'castle'
  | 'premove'
  | 'check'
  | 'promote'
  | 'victory'
  | 'defeat'
  | 'draw'
  | 'illegal'
  | 'gameover'
  | 'checkmate'
  | 'gamestart'
  | 'lowtime'
  | 'correct'
  | 'wrong';

export function playChessSound(kind: SoundKind, enabled: boolean, fileIndex?: number): void {
  if (!enabled) return;
  const mapped: SoundEvent = kind === 'gameover' ? 'victory' : kind;
  playSound(mapped, { force: enabled, fileIndex });
}

export function triggerHaptic(pattern: number | number[], enabled: boolean): void {
  if (!enabled) return;
  // Critical events only: ignore single short regular-move vibrations (< 24ms)
  if (typeof pattern === 'number') {
    if (pattern >= 24) triggerHapticEvent('capture', enabled);
    return;
  }
  if (pattern.length >= 5) triggerHapticEvent('checkmate', enabled);
  else if (pattern.length === 3 && pattern[0] === 20) triggerHapticEvent('promote', enabled);
  else if (pattern.length >= 3) triggerHapticEvent('check', enabled);
}
