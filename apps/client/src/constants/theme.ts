import '@/global.css';

import { Platform } from 'react-native';

export const BrandPalette = {
  burgundy: '#A71930',
  burgundyDark: '#881326',
  coral: '#D64550',
  blush: '#FCEBED',
  blushBorder: '#F3D0D5',
  white: '#FFFFFF',
  canvas: '#FFF5F5',
  cardSoft: '#FAF6F6',
  border: '#EADDDD',
  borderSoft: '#F0E6E6',
  charcoal: '#242424',
  muted: '#5C5454',
} as const;

export const Colors = {
  light: {
    text: BrandPalette.charcoal,
    background: BrandPalette.canvas,
    backgroundElement: BrandPalette.white,
    backgroundSelected: BrandPalette.blush,
    textSecondary: BrandPalette.muted,
  },
  dark: {
    text: BrandPalette.charcoal,
    background: BrandPalette.canvas,
    backgroundElement: BrandPalette.white,
    backgroundSelected: BrandPalette.blush,
    textSecondary: BrandPalette.muted,
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
