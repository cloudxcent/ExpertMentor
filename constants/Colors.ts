export const Colors = {
  primary: {
    50: '#EBF4FF',
    100: '#DBEAFE',
    200: '#BFDBFE',
    300: '#93C5FD',
    400: '#60A5FA',
    500: '#2563EB', // Primary
    600: '#1D4ED8',
    700: '#1E40AF',
    800: '#1E3A8A',
    900: '#1E3A8A',
  },
  secondary: {
    50: '#ECFDF5',
    100: '#D1FAE5',
    200: '#A7F3D0',
    300: '#6EE7B7',
    400: '#34D399',
    500: '#059669', // Secondary
    600: '#047857',
    700: '#065F46',
    800: '#064E3B',
    900: '#022C22',
  },
  accent: {
    50: '#FEF3E2',
    100: '#FED7AA',
    200: '#FEB575',
    300: '#FD833F',
    400: '#FB923C',
    500: '#D97706', // Accent
    600: '#C2630C',
    700: '#A3510D',
    800: '#8B3E0E',
    900: '#78330F',
  },
  success: {
    50: '#F0FDF4',
    100: '#DCFCE7',
    500: '#10B981',
    600: '#059669',
  },
  warning: {
    50: '#FFFBEB',
    100: '#FEF3C7',
    500: '#F59E0B',
    600: '#D97706',
  },
  error: {
    50: '#FEF2F2',
    100: '#FEE2E2',
    500: '#EF4444',
    600: '#DC2626',
  },
  neutral: {
    50: '#F9FAFB',
    100: '#F3F4F6',
    200: '#E5E7EB',
    300: '#D1D5DB',
    400: '#9CA3AF',
    500: '#6B7280',
    600: '#4B5563',
    700: '#374151',
    800: '#1F2937',
    900: '#111827',
  },
  white: '#FFFFFF',
  black: '#000000',
};

export const Gradients = {
  primary: ['#2563EB', '#1D4ED8'],
  secondary: ['#059669', '#047857'],
  accent: ['#D97706', '#C2630C'],
  sunset: ['#F59E0B', '#D97706'],
  ocean: ['#0EA5E9', '#0284C7'],
};
/** Header gradient: deep navy at the top to bright blue at the bottom. White text stays readable on all of it. */
export const HEADER_GRADIENT = ['#1E3A8A', '#2563EB', '#3B82F6'] as const;
/** Short fade under each header that blends it into the page body. */
export const HEADER_FADE = ['#3B82F6', '#DBEAFE'] as const;
export const HEADER_FADE_HEIGHT = 18;

/**
 * Page body (Blinkit-style): continues the header colour as a pale blue tint
 * that fades to near-white, so dark body text is always readable.
 */
export const PAGE_BACKGROUND = '#F8FAFC';
export const PAGE_GRADIENT = ['#DBEAFE', '#EFF6FF', PAGE_BACKGROUND] as const;
export const PAGE_GRADIENT_LOCATIONS = [0, 0.45, 1] as const;
/** Height (px) over which the page tint fades out; below it the page is PAGE_BACKGROUND. */
export const PAGE_GRADIENT_HEIGHT = 560;
