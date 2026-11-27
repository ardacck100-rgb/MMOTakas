import { MD3DarkTheme, type MD3Theme } from 'react-native-paper';

/** Tasarım token'ları — tek kaynak. Koyu tema varsayılan, MMORPG hissi için mor/camgöbeği neon vurgular. */
export const colors = {
  bg: '#0B0D17',
  bg2: '#11142A',
  surface: '#161A33',
  surfaceHigh: '#1E2342',
  glass: 'rgba(255,255,255,0.06)',
  glassStrong: 'rgba(255,255,255,0.10)',
  glassBorder: 'rgba(255,255,255,0.10)',
  text: '#ECEEFF',
  textMuted: '#9AA0C3',
  textDim: '#6B7196',
  primary: '#7C4DFF',
  primaryLight: '#B388FF',
  accent: '#00E5FF',
  success: '#00E676',
  warning: '#FFC400',
  danger: '#FF5370',
  gold: '#FFD54F',
} as const;

export const rarityColors: Record<string, string> = {
  COMMON: '#B0BEC5',
  UNCOMMON: '#69F0AE',
  RARE: '#40C4FF',
  EPIC: '#B388FF',
  LEGENDARY: '#FFAB40',
  MYTHIC: '#FF5370',
};

export const gradients = {
  primary: ['#7C4DFF', '#536DFE'] as const,
  neon: ['#7C4DFF', '#00E5FF'] as const,
  gold: ['#FFD54F', '#FF8F00'] as const,
  danger: ['#FF5370', '#C51162'] as const,
  card: ['rgba(255,255,255,0.08)', 'rgba(255,255,255,0.02)'] as const,
  screen: ['#141833', '#0B0D17', '#0B0D17'] as const,
};

export const radius = { sm: 8, md: 14, lg: 20, xl: 28, pill: 999 } as const;
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const theme: MD3Theme = {
  ...MD3DarkTheme,
  roundness: 4,
  colors: {
    ...MD3DarkTheme.colors,
    primary: colors.primary,
    onPrimary: '#FFFFFF',
    primaryContainer: '#3A2A7A',
    onPrimaryContainer: '#E9DDFF',
    secondary: colors.accent,
    onSecondary: '#00363D',
    secondaryContainer: '#004F58',
    onSecondaryContainer: '#9EF1FF',
    tertiary: colors.gold,
    background: colors.bg,
    onBackground: colors.text,
    surface: colors.surface,
    onSurface: colors.text,
    surfaceVariant: colors.surfaceHigh,
    onSurfaceVariant: colors.textMuted,
    outline: 'rgba(255,255,255,0.18)',
    outlineVariant: colors.glassBorder,
    error: colors.danger,
    elevation: {
      level0: 'transparent',
      level1: '#151933',
      level2: '#191D3A',
      level3: '#1D2242',
      level4: '#20254A',
      level5: '#232952',
    },
  },
};
