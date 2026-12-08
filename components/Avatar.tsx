import React, { useEffect, useState } from 'react';
import { Image, ImageStyle, StyleProp, StyleSheet, Text, View } from 'react-native';
import { ensureMediaUrl } from '../utils/firebaseStorageUrl';
import { FONTS } from '../constants/Typography';

// Stock photos that older code used as a stand-in when someone had no photo.
const PLACEHOLDER_PHOTOS = ['pexels-photo-3778603'];

// Background / text pairs that read well in light and dark mode.
const PALETTE = [
  ['#DBEAFE', '#1D4ED8'],
  ['#DCFCE7', '#15803D'],
  ['#FEF3C7', '#B45309'],
  ['#FCE7F3', '#BE185D'],
  ['#EDE9FE', '#6D28D9'],
  ['#CFFAFE', '#0E7490'],
  ['#FFE4E6', '#BE123C'],
  ['#E0E7FF', '#4338CA'],
];

/** "Ravi Kumar Sharma" → "RS", "priya" → "P"; nothing useful → "". */
export function initialsOf(name?: string | null): string {
  const clean = (name || '').trim();
  if (!clean || /^unknown$/i.test(clean)) return '';
  const words = clean.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  if (!words.length) return '';
  const first = Array.from(words[0])[0] ?? '';
  const last = words.length > 1 ? Array.from(words[words.length - 1])[0] ?? '' : '';
  return (first + last).toUpperCase();
}

function colorsFor(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

export const hasRealPhoto = (uri?: string | null) =>
  !!uri && !uri.startsWith('blob:') && !PLACEHOLDER_PHOTOS.some((p) => uri.includes(p));

interface AvatarProps {
  uri?: string | null;
  name?: string | null;
  /** Diameter. Defaults to the width in `style`, else 48. */
  size?: number;
  style?: StyleProp<ImageStyle>;
}

/**
 * Profile photo, or the person's initials on a colour picked from their name
 * when there's no photo (or it fails to load).
 */
export default function Avatar({ uri, name, size, style }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);

  const flat = (StyleSheet.flatten(style) || {}) as ImageStyle;
  const diameter = size ?? (typeof flat.width === 'number' ? flat.width : 48);
  const radius = typeof flat.borderRadius === 'number' ? flat.borderRadius : diameter / 2;
  const box = { width: diameter, height: diameter, borderRadius: radius };

  if (hasRealPhoto(uri) && !failed) {
    return (
      <Image
        source={{ uri: ensureMediaUrl(uri) }}
        style={[style, box]}
        onError={() => setFailed(true)}
        accessibilityIgnoresInvertColors
      />
    );
  }

  const initials = initialsOf(name);
  const [bg, fg] = colorsFor((name || '?').toLowerCase());
  return (
    <View
      style={[style as any, box, styles.fallback, { backgroundColor: bg }]}
      accessibilityRole="image"
      accessibilityLabel={name ? `${name}'s profile picture` : 'Profile picture'}
    >
      <Text
        style={[styles.initials, { color: fg, fontSize: Math.max(11, Math.round(diameter * (initials.length > 1 ? 0.38 : 0.44))) }]}
        numberOfLines={1}
        allowFontScaling={false}
      >
        {initials || '?'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  initials: { fontFamily: FONTS.semibold, includeFontPadding: false, textAlign: 'center' },
});
