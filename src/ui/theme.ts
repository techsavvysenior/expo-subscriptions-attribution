import { createContext, useContext } from 'react';
import { Platform, type TextStyle } from 'react-native';

/**
 * Cadence design tokens.
 *
 * A warm paper neutral with one deep green for action, and amber kept for
 * value callouts only. Every text and accent pair below meets WCAG AA (4.5:1)
 * on its own background in both schemes.
 */
const palette = {
  paper: '#F6F4EF',
  white: '#FFFFFF',
  sand100: '#EFECE5',
  sand200: '#E2DED4',
  ink900: '#15171A',
  ink700: '#4A4D54',
  ink500: '#5F626A',
  green700: '#0B5C4B',
  green600: '#0E6E5A',
  green50: '#E3F1EC',
  amber600: '#9A5B00',
  amber100: '#FCEBCB',
  red600: '#B3361F',
  red50: '#FBE7E2',
  night950: '#0D0E10',
  night900: '#16181B',
  night850: '#1D2024',
  night700: '#2B2F35',
  fog100: '#F1F0EC',
  fog400: '#A6A9B0',
  fog500: '#8B8E96',
  mint400: '#45C2A2',
  mint950: '#06231C',
  mintTint: '#123A31',
  amber300: '#F5BE5B',
  amberTint: '#3A2C10',
  red400: '#F07B64',
  redTint: '#3D1912',
} as const;

export interface Colors {
  background: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textMuted: string;
  textFaint: string;
  accent: string;
  accentPressed: string;
  onAccent: string;
  accentSoft: string;
  value: string;
  valueSoft: string;
  critical: string;
  criticalSoft: string;
  scrim: string;
}

export const light: Colors = {
  background: palette.paper,
  surface: palette.white,
  surfaceMuted: palette.sand100,
  border: palette.sand200,
  text: palette.ink900,
  textMuted: palette.ink700,
  textFaint: palette.ink500,
  accent: palette.green600,
  accentPressed: palette.green700,
  onAccent: palette.white,
  accentSoft: palette.green50,
  value: palette.amber600,
  valueSoft: palette.amber100,
  critical: palette.red600,
  criticalSoft: palette.red50,
  scrim: 'rgba(21, 23, 26, 0.4)',
};

export const dark: Colors = {
  background: palette.night950,
  surface: palette.night900,
  surfaceMuted: palette.night850,
  border: palette.night700,
  text: palette.fog100,
  textMuted: palette.fog400,
  textFaint: palette.fog500,
  accent: palette.mint400,
  accentPressed: '#38A88B',
  onAccent: palette.mint950,
  accentSoft: palette.mintTint,
  value: palette.amber300,
  valueSoft: palette.amberTint,
  critical: palette.red400,
  criticalSoft: palette.redTint,
  scrim: 'rgba(0, 0, 0, 0.6)',
};

export const space = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 20, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 } as const;

const family = Platform.select({ ios: 'System', android: 'sans-serif', default: undefined });
const mono = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'ui-monospace, SFMono-Regular, Menlo, monospace',
});

export const type = {
  display: { fontFamily: family, fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.7 },
  title: { fontFamily: family, fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.4 },
  headline: { fontFamily: family, fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.2 },
  body: { fontFamily: family, fontSize: 16, lineHeight: 23, fontWeight: '400' },
  callout: { fontFamily: family, fontSize: 15, lineHeight: 20, fontWeight: '400' },
  footnote: { fontFamily: family, fontSize: 13, lineHeight: 18, fontWeight: '400' },
  eyebrow: { fontFamily: family, fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0.8 },
  mono: { fontFamily: mono, fontSize: 12, lineHeight: 16, fontWeight: '400' },
} satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof type;

export interface Theme {
  scheme: 'light' | 'dark';
  colors: Colors;
}

export const ThemeContext = createContext<Theme>({ scheme: 'light', colors: light });

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
