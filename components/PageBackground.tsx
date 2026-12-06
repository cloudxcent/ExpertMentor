import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { PAGE_BACKGROUND, PAGE_GRADIENT, PAGE_GRADIENT_HEIGHT, PAGE_GRADIENT_LOCATIONS } from '../constants/Colors';
import { tcList, themedStyles, useThemeRefresh } from '../utils/theme';

/**
 * Put this as the first child of a screen's root view. It paints the page
 * behind everything: dark navy at the top (under the header) fading through
 * blue into a light page body, so header and body read as one surface.
 */
export default function PageBackground() {
  useThemeRefresh();
  return (
    <View style={styles.fill} pointerEvents="none">
      <LinearGradient
        colors={tcList(PAGE_GRADIENT)}
        locations={PAGE_GRADIENT_LOCATIONS}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={styles.gradient}
      />
    </View>
  );
}

const styles = themedStyles({
  fill: { ...StyleSheet.absoluteFillObject, backgroundColor: PAGE_BACKGROUND },
  gradient: { position: 'absolute', top: 0, left: 0, right: 0, height: PAGE_GRADIENT_HEIGHT },
});
