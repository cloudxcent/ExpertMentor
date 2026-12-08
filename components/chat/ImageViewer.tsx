import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Linking,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react-native';
import { ensureMediaUrl } from '../../utils/firebaseStorageUrl';
import { FONTS } from '../../constants/Typography';

export interface ViewerImage {
  url: string;
  caption?: string;
}

interface Props {
  images: ViewerImage[];
  /** Index to open at; null keeps the viewer closed. */
  startIndex: number | null;
  onClose: () => void;
}

/**
 * Full-screen photo viewer: swipe (or use the arrows) between photos, close
 * with the X, the back button, or by tapping anywhere outside the photo.
 */
export default function ImageViewer({ images, startIndex, onClose }: Props) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<ViewerImage>>(null);
  const [index, setIndex] = useState(0);
  const visible = startIndex !== null && images.length > 0;

  useEffect(() => {
    if (startIndex !== null) setIndex(startIndex);
  }, [startIndex]);

  const goTo = useCallback(
    (i: number) => {
      const next = Math.max(0, Math.min(images.length - 1, i));
      setIndex(next);
      listRef.current?.scrollToIndex({ index: next, animated: true });
    },
    [images.length]
  );

  // Arrow keys and Escape on web / desktop.
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goTo(index + 1);
      if (e.key === 'ArrowLeft') goTo(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, index, goTo, onClose]);

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setIndex(Math.round(e.nativeEvent.contentOffset.x / width));
  };

  const current = images[index];

  const download = () => {
    if (!current) return;
    const url = ensureMediaUrl(current.url);
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const a = document.createElement('a');
      a.href = url;
      a.download = `chat-photo-${Date.now()}.jpg`;
      a.target = '_blank';
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } else if (!url.startsWith('data:')) {
      Linking.openURL(url).catch(() => {});
    }
  };
  const canDownload = !!current && (Platform.OS === 'web' || !current.url.startsWith('data:'));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <FlatList
          ref={listRef}
          data={images}
          keyExtractor={(item, i) => `${i}-${item.url.slice(-24)}`}
          horizontal
          style={StyleSheet.absoluteFill}
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={startIndex ?? 0}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          onMomentumScrollEnd={onScrollEnd}
          onScrollToIndexFailed={() => {}}
          renderItem={({ item }) => (
            <ViewerPage
              url={item.url}
              width={width}
              pageHeight={height}
              height={height - insets.top - insets.bottom - 140}
              onClose={onClose}
            />
          )}
        />

        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
          <Text style={styles.counter}>{images.length > 1 ? `${index + 1} / ${images.length}` : ''}</Text>
          <View style={styles.topActions}>
            {canDownload && (
              <Pressable onPress={download} style={styles.roundButton} accessibilityRole="button" accessibilityLabel="Download photo" hitSlop={8}>
                <Download size={20} color="#FFFFFF" />
              </Pressable>
            )}
            <Pressable onPress={onClose} style={styles.roundButton} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8}>
              <X size={22} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>

        {images.length > 1 && index > 0 && (
          <Pressable onPress={() => goTo(index - 1)} style={[styles.arrow, styles.arrowLeft]} accessibilityLabel="Previous photo" hitSlop={8}>
            <ChevronLeft size={26} color="#FFFFFF" />
          </Pressable>
        )}
        {images.length > 1 && index < images.length - 1 && (
          <Pressable onPress={() => goTo(index + 1)} style={[styles.arrow, styles.arrowRight]} accessibilityLabel="Next photo" hitSlop={8}>
            <ChevronRight size={26} color="#FFFFFF" />
          </Pressable>
        )}

        {images.length > 1 && (
          <View style={[styles.dots, { bottom: insets.bottom + 24 }]} pointerEvents="none">
            {images.slice(0, 15).map((_, i) => (
              <View key={i} style={[styles.dot, i === index && styles.dotActive]} />
            ))}
          </View>
        )}
      </View>
    </Modal>
  );
}

/** One page. Tapping the dark area around the photo closes the viewer; tapping the photo does not. */
function ViewerPage({
  url,
  width,
  pageHeight,
  height,
  onClose,
}: {
  url: string;
  width: number;
  /** Full screen height: the page must fill it, or the photo sits at the top on web. */
  pageHeight: number;
  height: number;
  onClose: () => void;
}) {
  const uri = ensureMediaUrl(url);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    Image.getSize(
      uri,
      (w, h) => alive && setSize({ w, h }),
      () => alive && setSize({ w: 1, h: 1 })
    );
    return () => {
      alive = false;
    };
  }, [uri]);

  // Fit the photo inside the page, keeping its shape, so "outside the photo" is exact.
  const maxW = width - 24;
  const scale = size ? Math.min(maxW / size.w, height / size.h) : 1;
  const box = size ? { width: size.w * scale, height: size.h * scale } : null;

  return (
    <Pressable style={[styles.page, { width, height: pageHeight }]} onPress={onClose} accessibilityLabel="Close photo">
      {!box ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : failed ? (
        <Text style={styles.error}>This photo couldn’t be loaded.</Text>
      ) : (
        <Pressable onPress={() => {}} style={box}>
          <Image source={{ uri }} style={box} resizeMode="contain" onError={() => setFailed(true)} />
        </Pressable>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.94)' },
  page: { alignItems: 'center', justifyContent: 'center' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  counter: { color: '#FFFFFF', fontFamily: FONTS.semibold, fontSize: 15 },
  topActions: { flexDirection: 'row', gap: 10 },
  roundButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: {
    position: 'absolute',
    top: '50%',
    marginTop: -22,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowLeft: { left: 10 },
  arrowRight: { right: 10 },
  dots: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255, 255, 255, 0.35)' },
  dotActive: { backgroundColor: '#FFFFFF', width: 18 },
  error: { color: '#E2E8F0', fontFamily: FONTS.medium, fontSize: 14 },
});
