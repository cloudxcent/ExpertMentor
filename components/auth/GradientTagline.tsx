import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';
import { FONTS } from '../../constants/Typography';

// Logo colours: navy wordmark into the blue-to-violet of the X.
const LIGHT = ['#0B1A6E', '#1D4ED8', '#1FA2FF', '#5B3FE0'];
// Same journey, lifted for dark backgrounds.
const DARK = ['#C7D7FE', '#60A5FA', '#38BDF8', '#A78BFA'];

const VIEW_W = 350;
const VIEW_H = 34;
const SHINE_MS = 1600;

/**
 * One-line tagline drawn as SVG text with a gradient in the logo's colours.
 * A soft light sweeps across it once when the screen opens (skipped when the
 * user has "reduce motion" turned on). Scales down on narrow screens.
 */
export default function GradientTagline({ text, dark = false }: { text: string; dark?: boolean }) {
  const [shine, setShine] = useState<number | null>(null);

  useEffect(() => {
    let frame = 0;
    let cancelled = false;
    let start = 0;
    const tick = (now: number) => {
      if (cancelled) return;
      if (!start) start = now;
      const t = Math.min(1, (now - start) / SHINE_MS);
      const eased = 1 - Math.pow(1 - t, 3);
      setShine(t < 1 ? -0.25 + eased * 1.5 : null);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    const timer = setTimeout(() => {
      AccessibilityInfo.isReduceMotionEnabled()
        .catch(() => false)
        .then((reduce) => {
          if (!reduce && !cancelled) frame = requestAnimationFrame(tick);
        });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, []);

  const colors = dark ? DARK : LIGHT;
  const textProps = {
    x: VIEW_W / 2,
    y: 25,
    textAnchor: 'middle' as const,
    fontFamily: FONTS.bold,
    fontSize: 24,
    letterSpacing: -0.4,
  };

  return (
    <View
      style={{ width: '100%', maxWidth: VIEW_W, aspectRatio: VIEW_W / VIEW_H }}
      accessible
      accessibilityRole="header"
      accessibilityLabel={text}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}>
        <Defs>
          <LinearGradient id="tagline" x1="0" y1="0" x2="1" y2="0.3">
            <Stop offset="0" stopColor={colors[0]} />
            <Stop offset="0.42" stopColor={colors[1]} />
            <Stop offset="0.66" stopColor={colors[2]} />
            <Stop offset="1" stopColor={colors[3]} />
          </LinearGradient>
          {shine !== null && (
            <LinearGradient id="taglineShine" x1="0" y1="0" x2="1" y2="0">
              <Stop offset={Math.max(0, shine - 0.12)} stopColor="#FFFFFF" stopOpacity={0} />
              <Stop offset={Math.min(1, Math.max(0, shine))} stopColor="#FFFFFF" stopOpacity={dark ? 0.55 : 0.75} />
              <Stop offset={Math.min(1, shine + 0.12)} stopColor="#FFFFFF" stopOpacity={0} />
            </LinearGradient>
          )}
        </Defs>
        <SvgText {...textProps} fill="url(#tagline)">
          {text}
        </SvgText>
        {shine !== null && shine > -0.12 && shine < 1.12 && (
          <SvgText {...textProps} fill="url(#taglineShine)">
            {text}
          </SvgText>
        )}
      </Svg>
    </View>
  );
}
