import { createContext, useContext } from 'react';

// Design tokens taken from the SafeRide screen HTML (Tailwind config).
export const colors = {
  background: '#f9f9ff',
  surfaceLowest: '#ffffff',
  surfaceLow: '#f1f3ff',
  surfaceContainer: '#e8edff',
  surfaceContainerHigh: '#e0e8ff',
  primary: '#002541',
  primaryContainer: '#123b5d',
  onPrimary: '#ffffff',
  onPrimaryContainer: '#82a5cd',
  onPrimaryFixedVariant: '#24496c',
  primaryFixed: '#d0e4ff',
  onPrimaryFixed: '#001d34',
  secondary: '#006c45',
  secondaryContainer: '#86f9bc',
  onSecondaryContainer: '#00734a',
  onSurface: '#041b3c',
  onSurfaceVariant: '#42474e',
  outline: '#73777f',
  outlineVariant: '#c2c7cf',
  error: '#ba1a1a',
  onError: '#ffffff',
  errorContainer: '#ffdad6',
  // SOS card / tertiary danger palette
  tertiaryContainer: '#790007',
  onTertiaryContainer: '#ff7a6e',
  // Accident History screen
  danger: '#dc2626',
  dangerSurface: '#fef2f2',
  success: '#22a06b',
  successSurface: 'rgba(34,160,107,0.1)',
  border: '#f1f5f9',
  chevron: '#94a3b8',
};

export const fonts = {
  manropeSemi: 'Manrope_600SemiBold',
  manropeBold: 'Manrope_700Bold',
  manropeExtra: 'Manrope_800ExtraBold',
  body: 'HankenGrotesk_400Regular',
  bodyMedium: 'HankenGrotesk_500Medium',
};

export const spacing = { xs: 8, sm: 12, md: 16, lg: 24, xl: 32 };
export const radius = { default: 4, lg: 8, xl: 12, full: 999 };

export const shadow = {
  shadowColor: '#000',
  shadowOpacity: 0.06,
  shadowRadius: 6,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
};

const extendedColors = {
  ...colors,
  action: colors.primary,
  actionContainer: colors.primaryContainer,
  alertAction: colors.error,
  alertTitle: colors.tertiaryContainer,
  errorTint: 'rgba(255, 218, 214, 0.4)',
  tabBar: 'rgba(249,249,255,0.96)',
  successTint: 'rgba(134,249,188,0.4)',
  warningSurface: '#FEF3C7',
  warningText: '#854D0E',
  surface: colors.background,
  surfaceDim: '#cadaff',
  surfaceBright: '#f9f9ff',
  surfaceVariant: '#d7e2ff',
  surfaceContainerLowest: colors.surfaceLowest,
  surfaceContainerLow: colors.surfaceLow,
  surfaceContainer: colors.surfaceContainer,
  surfaceContainerHigh: colors.surfaceContainerHigh,
  surfaceContainerHighest: '#d7e2ff',
  onBackground: colors.onSurface,
  onError: '#ffffff',
  onSecondary: '#ffffff',
  onSecondaryFixed: '#002112',
  onSecondaryFixedVariant: colors.onSecondaryContainer,
  errorContainer: '#ffdad6',
  onErrorContainer: '#93000a',
  secondaryFixed: colors.secondaryContainer,
  secondaryFixedDim: '#69dca1',
  inverseSurface: '#1d3052',
  inverseOnSurface: '#edf0ff',
  inversePrimary: '#a6caf3',
  surfaceTint: '#3d6185',
};

const typography = {
  headlineSm: { fontFamily: 'Manrope_600SemiBold', fontSize: 20, lineHeight: 28, fontWeight: '600', letterSpacing: -0.2 },
  headlineLg: { fontFamily: 'Manrope_700Bold', fontSize: 28, lineHeight: 36, fontWeight: '700', letterSpacing: -0.56 },
  labelSm: { fontFamily: 'Manrope_600SemiBold', fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0.48 },
  labelLg: { fontFamily: 'Manrope_700Bold', fontSize: 14, lineHeight: 20, fontWeight: '700', letterSpacing: 0.7 },
  bodySm: { fontFamily: 'HankenGrotesk_400Regular', fontSize: 14, lineHeight: 20, fontWeight: '400', letterSpacing: 0.14 },
  bodyMd: { fontFamily: 'HankenGrotesk_400Regular', fontSize: 16, lineHeight: 24, fontWeight: '400' },
  bodyLg: { fontFamily: 'HankenGrotesk_500Medium', fontSize: 18, lineHeight: 28, fontWeight: '500' },
  displayLg: { fontFamily: 'Manrope_800ExtraBold', fontSize: 56, lineHeight: 60, fontWeight: '800', letterSpacing: -1.68 },
  displayMd: { fontFamily: 'Manrope_700Bold', fontSize: 40, lineHeight: 44, fontWeight: '700', letterSpacing: -0.8 },
};

const night = {
  ...extendedColors,
  background: '#091625', surface: '#091625', tabBar: '#102237',
  surfaceLowest: '#13273D', surfaceContainerLowest: '#13273D',
  surfaceLow: '#192F48', surfaceContainerLow: '#192F48',
  surfaceContainer: '#203B58', surfaceContainerHigh: '#294561',
  surfaceContainerHighest: '#335372', surfaceVariant: '#243D59',
  surfaceDim: '#081320', surfaceBright: '#274461',
  primary: '#E2EFFF', primaryContainer: '#A7D4FF',
  action: '#245582', actionContainer: '#20527E',
  onPrimaryContainer: '#C2DFFF', primaryFixed: '#25496C',
  onPrimaryFixed: '#E1F1FF', onPrimaryFixedVariant: '#B3D7FC',
  onSurface: '#F0F6FF', onBackground: '#F0F6FF', onSurfaceVariant: '#B7C8DC',
  outline: '#9AB1C9', outlineVariant: '#425B77', border: '#29415A', chevron: '#A5BDD6',
  secondary: '#65E5AD', secondaryContainer: '#144B42', onSecondaryContainer: '#98F5C8',
  secondaryFixed: '#144B42', onSecondaryFixed: '#BCFFDB', onSecondaryFixedVariant: '#99F7C8',
  success: '#65E5AD', successSurface: '#103D36', successTint: '#16453F',
  error: '#FF9696', alertAction: '#BA2937', errorContainer: '#492331', errorTint: '#492331',
  onSecondary: '#07291D',
  onErrorContainer: '#FFB8B6', alertTitle: '#FFB7B7', onTertiaryContainer: '#FF938D',
  danger: '#FF9191', dangerSurface: '#472431',
  warningSurface: '#493923', warningText: '#FFDA8C',
};

export const theme = { dark: false, colors: extendedColors, typography, fonts, spacing, radius, shadow };
export const darkTheme = { ...theme, dark: true, colors: night };
export const ThemeContext = createContext(theme);
export const useAppTheme = () => useContext(ThemeContext);

// Build each stylesheet once per palette. Switching does not remount screens.
export function createThemedStyles(build) {
  const light = build(theme);
  const dark = build(darkTheme);
  return function useThemedStyles() {
    return useAppTheme().dark ? dark : light;
  };
}
