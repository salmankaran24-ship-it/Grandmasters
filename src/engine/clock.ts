/**
 * FIDE drift-free monotonic chess clock presets and formatting utilities.
 * Uses performance.now() for drift-free elapsed tracking (mirroring SystemClock.elapsedRealtime()).
 */

export type ClockMode = 'fischer' | 'bronstein';

export interface TimeControlPreset {
  id: string;
  category: 'Bullet' | 'Blitz' | 'Rapid' | 'Classical' | 'Custom';
  label: string;
  baseSeconds: number;
  incrementSeconds: number;
  mode: ClockMode;
  bonusAfter40Minutes?: number;
}

export const TIME_CONTROL_PRESETS: TimeControlPreset[] = [
  { id: 'bullet-1-0', category: 'Bullet', label: '1+0', baseSeconds: 60, incrementSeconds: 0, mode: 'fischer' },
  { id: 'bullet-1-1', category: 'Bullet', label: '1+1', baseSeconds: 60, incrementSeconds: 1, mode: 'fischer' },
  { id: 'bullet-2-1', category: 'Bullet', label: '2+1', baseSeconds: 120, incrementSeconds: 1, mode: 'fischer' },
  { id: 'blitz-3-0', category: 'Blitz', label: '3+0', baseSeconds: 180, incrementSeconds: 0, mode: 'fischer' },
  { id: 'blitz-3-2', category: 'Blitz', label: '3+2', baseSeconds: 180, incrementSeconds: 2, mode: 'fischer' },
  { id: 'blitz-5-0', category: 'Blitz', label: '5+0', baseSeconds: 300, incrementSeconds: 0, mode: 'fischer' },
  { id: 'blitz-5-3', category: 'Blitz', label: '5+3', baseSeconds: 300, incrementSeconds: 3, mode: 'fischer' },
  { id: 'rapid-10-0', category: 'Rapid', label: '10+0', baseSeconds: 600, incrementSeconds: 0, mode: 'fischer' },
  { id: 'rapid-10-5', category: 'Rapid', label: '10+5', baseSeconds: 600, incrementSeconds: 5, mode: 'fischer' },
  { id: 'rapid-15-10', category: 'Rapid', label: '15+10', baseSeconds: 900, incrementSeconds: 10, mode: 'fischer' },
  { id: 'classical-30-0', category: 'Classical', label: '30+0', baseSeconds: 1800, incrementSeconds: 0, mode: 'fischer' },
  { id: 'classical-60-30', category: 'Classical', label: '60+30', baseSeconds: 3600, incrementSeconds: 30, mode: 'fischer' },
  {
    id: 'classical-90-30',
    category: 'Classical',
    label: '90+30 (+30m@40)',
    baseSeconds: 5400,
    incrementSeconds: 30,
    mode: 'fischer',
    bonusAfter40Minutes: 30,
  },
];

export function formatClockMs(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSeconds = Math.floor(clamped / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const tenths = Math.floor((clamped % 1000) / 100);

  if (clamped < 10_000) {
    return `${minutes}:${seconds.toString().padStart(2, '0')}.${tenths}`;
  }
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}
