/**
 * App-wide font: Inter. These names are registered in app/_layout.tsx.
 * Use a weight-specific family instead of `fontWeight`: with custom fonts,
 * Android ignores fontWeight (or falls back to the system font).
 */
export const FONTS = {
  regular: 'Inter-Regular',
  medium: 'Inter-Medium',
  semibold: 'Inter-SemiBold',
  bold: 'Inter-Bold',
  extrabold: 'Inter-ExtraBold',
} as const;
