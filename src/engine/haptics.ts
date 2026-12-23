/**
 * Critical-Events-Only Low-Latency Haptic Feedback Dispatcher.
 *
 * Policy:
 * - Regular moves, castling, grabs, hovers, and illegal bounces: DISABLED (no vibration)
 * - Piece Captures: 25ms short crisp impact pulse
 * - Check Alerts: [30, 40, 30] double warning pulse (30ms, pause 40ms, 30ms)
 * - Pawn Promotion: [20, 25, 30, 25, 40] rising celebratory tap pattern (20ms, 30ms, 40ms)
 * - Checkmate / Game Over: [40, 35, 50, 40, 80] distinct triple-pulse finale (40ms, 50ms, 80ms)
 *
 * Strictly guarded by navigator.vibrate feature detection, prefers-reduced-motion,
 * and the user's mute/haptics toggle.
 */

export type HapticEvent =
  | 'grab'
  | 'hover_legal'
  | 'hover_capture'
  | 'move'
  | 'castle'
  | 'premove'
  | 'capture'
  | 'check'
  | 'promote'
  | 'checkmate'
  | 'illegal';

interface CriticalHapticSpec {
  pattern: number | number[];
  intensity: number; // 0..1 for optional native bridge amplitudes
  label: string;
}

const CRITICAL_HAPTIC_SPECS: Partial<Record<HapticEvent, CriticalHapticSpec>> = {
  capture: { pattern: 25, intensity: 0.78, label: '25ms impact' },
  check: { pattern: [30, 40, 30], intensity: 0.85, label: '30ms · 40ms gap · 30ms' },
  promote: { pattern: [20, 25, 30, 25, 40], intensity: 0.88, label: '20ms · 30ms · 40ms rising' },
  checkmate: { pattern: [40, 35, 50, 40, 80], intensity: 1.0, label: '40ms · 50ms · 80ms finale' },
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function isCriticalHapticEvent(event: HapticEvent): boolean {
  return event in CRITICAL_HAPTIC_SPECS;
}

export function getHapticPatternLabel(event: HapticEvent): string {
  return CRITICAL_HAPTIC_SPECS[event]?.label ?? 'Disabled';
}

interface NativeBridgeWindow {
  AndroidHaptics?: { trigger?: (event: string, intensity: number) => void };
  webkit?: {
    messageHandlers?: {
      coreHaptics?: { postMessage?: (msg: { event: string; intensity: number }) => void };
    };
  };
}

export function triggerHapticEvent(event: HapticEvent, enabled = true): boolean {
  if (!enabled || prefersReducedMotion()) return false;

  const spec = CRITICAL_HAPTIC_SPECS[event];
  // Strictly silent on regular moves, castling, premoves, grabs, hovers, and illegal bounces
  if (!spec) return false;

  if (typeof window !== 'undefined') {
    const w = window as unknown as NativeBridgeWindow;
    try {
      if (w.AndroidHaptics?.trigger) {
        w.AndroidHaptics.trigger(event, spec.intensity);
        return true;
      }
      if (w.webkit?.messageHandlers?.coreHaptics?.postMessage) {
        w.webkit.messageHandlers.coreHaptics.postMessage({ event, intensity: spec.intensity });
        return true;
      }
    } catch {
      // fall through safely to navigator.vibrate
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      return navigator.vibrate(spec.pattern);
    } catch {
      return false;
    }
  }
  return false;
}
