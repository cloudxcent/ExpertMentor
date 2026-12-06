import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { HEADER_FADE, HEADER_FADE_HEIGHT, HEADER_GRADIENT } from '../constants/Colors';
import { tcList, themedStyles, useThemeRefresh } from '../utils/theme';

/**
 * A screen's header container, painted with the app's dark-to-light blue
 * gradient. It also paints the status-bar area above it and a short fade below
 * it, so the header melts into the pale page body drawn by <PageBackground />.
 */
export default function GradientHeader({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  useThemeRefresh();
  return (
    <View style={style}>
      <View style={styles.above} pointerEvents="none" />
      <LinearGradient
        colors={HEADER_GRADIENT}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <LinearGradient
        colors={tcList(HEADER_FADE)}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={styles.fade}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}

const styles = themedStyles({
  // Fills the safe-area / status-bar strip above the header with the header's top colour.
  above: { position: 'absolute', left: 0, right: 0, bottom: '100%', height: 400, backgroundColor: HEADER_GRADIENT[0] },
  fade: { position: 'absolute', left: 0, right: 0, top: '100%', height: HEADER_FADE_HEIGHT },
});
