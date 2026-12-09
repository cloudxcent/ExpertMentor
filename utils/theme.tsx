/**
 * App-wide light / dark theme.
 *
 * Screens are written with their light-mode colours. In dark mode every colour
 * is converted by the job it does:
 *   - backgrounds: white and pale tints become dark slate surfaces (a pale red
 *     box stays recognisably red-tinted, just dark);
 *   - text and icons: dark text becomes light; brand colours are brightened a
 *     little so they stay readable on dark surfaces; white text stays white;
 *   - borders: light lines become subtle dark lines.
 * Saturated mid colours (brand blue buttons, the header gradient, status
 * colours) are kept, so the app still looks like itself.
 *
 * Usage:
 *   const styles = themedStyles({ ... })   instead of StyleSheet.create
 *   tc('#1F2937')  / tc('#FFFFFF', 'bg')    for colours used directly in JSX
 *   useThemeRefresh()                       in a component, so it re-renders
 *                                           when the theme changes
 * themedStyles also gives every text style the Inter font that matches its
 * fontWeight, so text never falls back to the system font.
 */
import React, { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Appearance, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import { FONTS } from '../constants/Typography';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ColorScheme = 'light' | 'dark';
export type ColorRole = 'fg' | 'bg' | 'border';

/** Old device-wide key: one choice for everyone who used the phone. No longer used. */
const LEGACY_STORAGE_KEY = 'app_theme_preference';
/** Per-account cache of the choice, so it applies instantly before the profile loads. */
const storageKey = (uid: string) => `app_theme_preference:${uid}`;
const isPreference = (v: unknown): v is ThemePreference => v === 'light' || v === 'dark' || v === 'system';

/** Dark-mode surfaces. */
export const DARK = {
  page: '#0B1220',
  surface: '#151E2E',
  raised: '#1E293B',
  border: '#273449',
  text: '#E2E8F0',
  textMuted: '#94A3B8',
} as const;

// --- Store ---------------------------------------------------------------------

let preference: ThemePreference = 'system';
let scheme: ColorScheme = Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
const listeners = new Set<() => void>();

const resolve = (pref: ThemePreference): ColorScheme =>
  pref === 'system' ? (Appearance.getColorScheme() === 'dark' ? 'dark' : 'light') : pref;

function update() {
  const next = resolve(preference);
  if (next === scheme) return;
  scheme = next;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const getColorScheme = () => scheme;
export const isDark = () => scheme === 'dark';

/** Re-renders the calling component whenever the theme changes. Returns the scheme. */
export function useThemeRefresh(): ColorScheme {
  return useSyncExternalStore(subscribe, getColorScheme, getColorScheme);
}

// --- Colour conversion -------------------------------------------------------------

interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

const NAMED: Record<string, string> = { white: '#ffffff', black: '#000000' };

function parse(input: string): RGBA | null {
  const c = (NAMED[input.toLowerCase()] ?? input).trim();
  let m = /^#([0-9a-f]{3,8})$/i.exec(c);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map((x) => x + x).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
    };
  }
  m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(c);
  if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
  return null;
}

function toHsl({ r, g, b }: RGBA) {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
    h /= 6;
  }
  return { h, s, l, chroma: max - min };
}

function fromHsl(h: number, s: number, l: number, a: number): string {
  const hue = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r = l, g = l, b = l;
  if (s > 0) {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue(p, q, h + 1 / 3);
    g = hue(p, q, h);
    b = hue(p, q, h - 1 / 3);
  }
  const to = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
  if (a < 1) return `rgba(${to(r)}, ${to(g)}, ${to(b)}, ${a})`;
  return '#' + [r, g, b].map((v) => to(v).toString(16).padStart(2, '0')).join('').toUpperCase();
}

// Common light neutrals get hand-picked dark equivalents.
const BG_TABLE: Record<string, string> = {
  '#ffffff': DARK.surface,
  '#fefefe': DARK.surface,
  '#fafafa': DARK.page,
  '#f8fafc': DARK.page,
  '#f9fafb': DARK.page,
  '#f1f5f9': DARK.raised,
  '#f3f4f6': DARK.raised,
  '#f5f5f5': DARK.raised,
  '#e2e8f0': DARK.border,
  '#e5e7eb': DARK.border,
};
const BORDER_TABLE: Record<string, string> = {
  '#e2e8f0': DARK.border,
  '#e5e7eb': DARK.border,
  '#f1f5f9': '#1F2A3C',
  '#f3f4f6': '#1F2A3C',
  '#cbd5e1': '#3B4A62',
  '#d1d5db': '#3B4A62',
};

function convert(color: string, role: ColorRole): string {
  const rgba = parse(color);
  if (!rgba) return color; // 'transparent', gradients, etc.
  const { r, g, b, a } = rgba;
  const isWhite = r > 245 && g > 245 && b > 245;
  const isBlack = r < 10 && g < 10 && b < 10;
  const key = '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

  // Translucent overlays (white glass on headers, black scrims) work in both themes.
  if (a < 0.6 && (isWhite || isBlack)) return color;
  if (role === 'bg' && isBlack) return color;

  const withAlpha = (hex: string) => {
    if (a >= 1) return hex;
    const p = parse(hex)!;
    return `rgba(${p.r}, ${p.g}, ${p.b}, ${a})`;
  };

  const { h, s, l, chroma } = toHsl(rgba);

  if (role === 'bg') {
    if (BG_TABLE[key]) return withAlpha(BG_TABLE[key]);
    if (l > 0.85) return fromHsl(h, s * 0.35, 0.09 + (1 - l) * 0.6, a); // pale tint → dark tint
    if (l > 0.6) return fromHsl(h, s * 0.5, 0.2 + (0.85 - l) * 0.4, a); // light accent → muted dark
    return color; // brand fills and dark colours stay
  }

  if (role === 'border') {
    if (BORDER_TABLE[key]) return withAlpha(BORDER_TABLE[key]);
    if (l > 0.7) return fromHsl(h, s * 0.4, 0.18 + (1 - l) * 0.3, a);
    return color;
  }

  // Foreground (text, icons).
  if (l >= 0.8) return color; // white / very light text stays
  if (chroma < 0.2) {
    // Greys: dark text → light text, mid greys stay mid.
    const nl = l < 0.5 ? Math.min(0.94, 1 - l * 0.8) : 0.6 - (l - 0.5) * 0.2;
    return fromHsl(h, s, nl, a);
  }
  if (l < 0.62) return fromHsl(h, s, Math.max(0.62, 1 - l * 0.75), a); // brighten brand / dark colours
  return color;
}

const cache: Record<string, string> = {};

/** The colour to use now for a light-mode colour, by role ('fg' text/icons, 'bg', 'border'). */
export function tc(color: string, role: ColorRole = 'fg'): string {
  if (scheme === 'light' || typeof color !== 'string') return color;
  const k = role + color;
  return (cache[k] ??= convert(color, role));
}

/** tc for a list of gradient colours (always backgrounds). */
export const tcList = <T extends readonly string[]>(colors: T): T =>
  (scheme === 'light' ? colors : colors.map((c) => tc(c, 'bg'))) as unknown as T;

// --- Styles --------------------------------------------------------------------

const FG_KEYS = new Set(['color', 'tintColor', 'textShadowColor', 'textDecorationColor', 'overlayColor']);
const BORDER_KEY = /^border(Top|Bottom|Left|Right|Start|End|Block|BlockStart|BlockEnd)?Color$/;

const WEIGHT_FONT: Record<string, string> = {
  normal: FONTS.regular,
  '100': FONTS.regular,
  '200': FONTS.regular,
  '300': FONTS.regular,
  '400': FONTS.regular,
  '500': FONTS.medium,
  '600': FONTS.semibold,
  bold: FONTS.bold,
  '700': FONTS.bold,
  '800': FONTS.extrabold,
  '900': FONTS.extrabold,
};

function prepareStyle(style: Record<string, any>, dark: boolean) {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(style)) {
    if (typeof v !== 'string' || !dark) {
      out[k] = v;
    } else if (FG_KEYS.has(k)) {
      out[k] = convert(v, 'fg');
    } else if (k === 'backgroundColor') {
      out[k] = convert(v, 'bg');
    } else if (BORDER_KEY.test(k)) {
      out[k] = convert(v, 'border');
    } else {
      out[k] = v;
    }
  }
  // Text styles: always Inter, in the weight asked for. (A custom font plus
  // fontWeight makes Android fall back to the system font, so drop the weight.)
  if ('fontSize' in out || 'fontWeight' in out) {
    if (!out.fontFamily || !String(out.fontFamily).startsWith('Inter')) {
      out.fontFamily = WEIGHT_FONT[String(out.fontWeight ?? 'normal')] ?? FONTS.regular;
    }
    delete out.fontWeight;
    // RN's default text colour is black, which is invisible on dark surfaces.
    if (dark && !('color' in out)) out.color = DARK.text;
  }
  return out;
}

/**
 * Drop-in replacement for StyleSheet.create that follows the theme. Styles are
 * read at render time, so components must re-render on theme changes
 * (useThemeRefresh).
 */
export function themedStyles<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(styles: T): T {
  const built: Partial<Record<ColorScheme, any>> = {};
  const get = () => {
    const s = scheme;
    if (!built[s]) {
      const prepared: Record<string, any> = {};
      for (const [name, style] of Object.entries(styles as Record<string, any>)) {
        prepared[name] = style && typeof style === 'object' ? prepareStyle(style, s === 'dark') : style;
      }
      built[s] = StyleSheet.create(prepared);
    }
    return built[s];
  };
  return new Proxy({} as T, {
    get: (_t, prop) => get()[prop as string],
    has: (_t, prop) => prop in get(),
    ownKeys: () => Reflect.ownKeys(get()),
    getOwnPropertyDescriptor: (_t, prop) => ({
      enumerable: true,
      configurable: true,
      value: get()[prop as string],
    }),
  });
}

// --- Provider --------------------------------------------------------------------

interface ThemeContextValue {
  scheme: ColorScheme;
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  scheme: 'light',
  preference: 'system',
  setPreference: () => {},
});

export const useTheme = () => useContext(ThemeContext);

/**
 * The theme is a per-account setting: saved on the user's profile (so it follows
 * them to other devices) and cached per account on this device. Signed out, or
 * for an account that never chose, the app follows the phone's setting.
 * Waits for the saved choice before showing the app (no light flash).
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [pref, setPref] = useState<ThemePreference>(preference);
  const current = useThemeRefresh();

  const apply = (p: ThemePreference) => {
    preference = p;
    setPref(p);
    update();
  };

  useEffect(() => {
    AsyncStorage.removeItem(LEGACY_STORAGE_KEY).catch(() => {});
    let latest = 0;
    const stopAuth = onAuthStateChanged(auth, async (user) => {
      const mine = ++latest;
      if (!user) {
        apply('system');
        setReady(true);
        return;
      }
      // 1) Instant: this account's cached choice on this device.
      const cached = await AsyncStorage.getItem(storageKey(user.uid)).catch(() => null);
      if (mine !== latest) return;
      apply(isPreference(cached) ? cached : 'system');
      setReady(true);
      // 2) Authoritative: the choice saved on the profile (may come from another device).
      try {
        const saved = (await getDoc(doc(db, 'profiles', user.uid))).data()?.themePreference;
        if (mine !== latest || !isPreference(saved)) return;
        apply(saved);
        AsyncStorage.setItem(storageKey(user.uid), saved).catch(() => {});
      } catch {
        // Offline: keep the cached choice.
      }
    });
    const sub = Appearance.addChangeListener(update);
    return () => {
      stopAuth();
      sub.remove();
    };
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      scheme: current,
      preference: pref,
      setPreference: (p) => {
        apply(p);
        const uid = auth.currentUser?.uid;
        if (!uid) return; // signed out: applies for now, saved for no one
        AsyncStorage.setItem(storageKey(uid), p).catch(() => {});
        updateDoc(doc(db, 'profiles', uid), { themePreference: p }).catch((e) =>
          console.warn('[Theme] Could not save preference to profile:', e)
        );
      },
    }),
    [current, pref]
  );

  if (!ready) return null;
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
