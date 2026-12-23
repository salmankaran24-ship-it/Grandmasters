/**
 * Material 3 / Chess.com-Inspired Design System & Exact Color Palettes.
 * Mirror source for both the TypeScript/React web app and Jetpack Compose Theme.kt.
 */

export type AppThemeMode = 'dark' | 'light';
export type BoardPaletteId = 'green' | 'wood' | 'emerald' | 'slate';

export interface ThemePalette {
  bgPrimary: string;
  surfaceElevated: string;
  surfaceRecessed: string;
  accentGreen: string;
  accentGreenHover: string;
  accentGreenBevel: string;
  accentSecondary: string;
  danger: string;
  dangerAlt: string;
  warning: string;
  mistake: string;
  brilliant: string;
  great: string;
  best: string;
  book: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  divider: string;
  activePlyBg: string;
  clockInactiveBg: string;
  clockInactiveText: string;
}

export const THEME_PALETTES: Record<AppThemeMode, ThemePalette> = {
  dark: {
    bgPrimary: '#1C1A1A',
    surfaceElevated: '#22201E',
    surfaceRecessed: '#1A1818',
    accentGreen: '#81B64C',
    accentGreenHover: '#95BB4A',
    accentGreenBevel: '#45753C',
    accentSecondary: '#75726D',
    danger: '#CA3431',
    dangerAlt: '#FA412D',
    warning: '#F7C631',
    mistake: '#FFA459',
    brilliant: '#1BACA6',
    great: '#5C8BB0',
    best: '#96BC4B',
    book: '#A88865',
    textPrimary: '#FFFFFF',
    textSecondary: '#BABABA',
    textTertiary: '#8B8987',
    divider: '#3D3B38',
    activePlyBg: '#454340',
    clockInactiveBg: '#262421',
    clockInactiveText: '#8B8987',
  },
  light: {
    bgPrimary: '#F0F0EC',
    surfaceElevated: '#FFFFFF',
    surfaceRecessed: '#E6E6E1',
    accentGreen: '#7FA650',
    accentGreenHover: '#8FB561',
    accentGreenBevel: '#537133',
    accentSecondary: '#75726D',
    danger: '#CA3431',
    dangerAlt: '#FA412D',
    warning: '#F7C631',
    mistake: '#FFA459',
    brilliant: '#1BACA6',
    great: '#5C8BB0',
    best: '#96BC4B',
    book: '#A88865',
    textPrimary: '#262421',
    textSecondary: '#666563',
    textTertiary: '#8B8987',
    divider: '#D4D3CE',
    activePlyBg: '#D8D7D2',
    clockInactiveBg: '#E6E6E1',
    clockInactiveText: '#666563',
  },
};

export interface BoardPaletteColors {
  name: string;
  light: string;
  dark: string;
  lastLight: string;
  lastDark: string;
  premoveLight: string;
  premoveDark: string;
  coordOnLight: string;
  coordOnDark: string;
}

export const BOARD_PALETTES: Record<BoardPaletteId, BoardPaletteColors> = {
  green: {
    name: 'Classic Green',
    light: '#EEEED2',
    dark: '#769656',
    lastLight: 'rgba(245, 246, 130, 0.88)',
    lastDark: 'rgba(186, 202, 68, 0.88)',
    premoveLight: 'rgba(244, 104, 92, 0.85)',
    premoveDark: 'rgba(176, 64, 36, 0.82)',
    coordOnLight: 'rgba(118, 150, 86, 0.92)',
    coordOnDark: 'rgba(238, 238, 210, 0.92)',
  },
  wood: {
    name: 'Tournament Wood',
    light: '#F0D9B5',
    dark: '#B58863',
    lastLight: 'rgba(247, 236, 116, 0.62)',
    lastDark: 'rgba(218, 195, 75, 0.72)',
    premoveLight: 'rgba(235, 125, 106, 0.65)',
    premoveDark: 'rgba(211, 108, 80, 0.65)',
    coordOnLight: 'rgba(142, 103, 71, 0.85)',
    coordOnDark: 'rgba(240, 217, 181, 0.85)',
  },
  emerald: {
    name: 'Emerald Studio',
    light: '#E8ECE3',
    dark: '#527962',
    lastLight: 'rgba(207, 227, 139, 0.62)',
    lastDark: 'rgba(135, 169, 107, 0.72)',
    premoveLight: 'rgba(235, 125, 106, 0.65)',
    premoveDark: 'rgba(211, 108, 80, 0.65)',
    coordOnLight: 'rgba(69, 102, 83, 0.85)',
    coordOnDark: 'rgba(232, 236, 227, 0.85)',
  },
  slate: {
    name: 'Slate Modern',
    light: '#DEE3E6',
    dark: '#8CA2AD',
    lastLight: 'rgba(180, 214, 242, 0.65)',
    lastDark: 'rgba(105, 153, 191, 0.7)',
    premoveLight: 'rgba(235, 125, 106, 0.65)',
    premoveDark: 'rgba(211, 108, 80, 0.65)',
    coordOnLight: 'rgba(92, 114, 125, 0.85)',
    coordOnDark: 'rgba(222, 227, 230, 0.85)',
  },
};

export const ARROW_COLORS = {
  green: 'rgba(21, 120, 27, 0.8)',
  best: '#81B64C',
  altLine: 'rgba(92, 139, 176, 0.82)',
  blunder: '#CA3431',
  red: '#882020',
  orange: '#E6912C',
  blue: '#003088',
} as const;

export const LAYOUT_METRICS = {
  minTouchTargetDp: 48,
  topAppBarHeightDp: 56,
  playerHeaderHeightDp: 64,
  avatarSizeDp: 40,
  avatarRadiusDp: 6,
  clockMinWidthDp: 76,
  clockHeightDp: 38,
  clockRadiusDp: 6,
  evalVerticalWidthDp: 20,
  evalVerticalRadiusDp: 4,
  evalHorizontalHeightDp: 18,
  moveRibbonHeightDp: 52,
  bottomBarHeightDp: 60,
  lowTimeThresholdMs: 20_000,
  legalDotDiameterPct: 28,
  captureRingDiameterPct: 90,
  captureRingStrokePct: 10,
  arrowShaftWidthPct: 8,
  arrowHeadWidthPct: 28,
} as const;
