import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MONO_FONT, useThemeColors } from '../theme/colors';

export interface ImagePreviewItem {
  filename: string;
  sizeBytes: number;
  previewUrl: string;
  downloadUrl: string;
}

interface ImagePreviewModalProps {
  item: ImagePreviewItem | null;
  onClose: () => void;
}

export function ImagePreviewModal({ item, onClose }: ImagePreviewModalProps) {
  const colors = useThemeColors();
  const [imageLoading, setImageLoading] = useState(true);
  const [imageError, setImageError] = useState<string | null>(null);

  useEffect(() => {
    setImageLoading(true);
    setImageError(null);
  }, [item?.previewUrl]);

  async function handleDownload() {
    if (!item) return;
    try {
      await Linking.openURL(item.downloadUrl);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Failed to open download link.');
    }
  }

  return (
    <Modal
      visible={Boolean(item)}
      animationType="fade"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.backdrop}>
        <View style={styles.header}>
          <View style={styles.metaWrap}>
            <Text style={styles.filename} numberOfLines={1}>
              {item?.filename ?? ''}
            </Text>
            {item ? (
              <Text style={styles.sizeMono}>
                {Math.max(1, Math.round(item.sizeBytes / 1024))} KB
              </Text>
            ) : null}
          </View>
          <Pressable
            onPress={onClose}
            accessibilityLabel="Close image preview"
            style={styles.closeIconBtn}
          >
            <Ionicons name="close" size={22} color="#F8FAFC" />
          </Pressable>
        </View>

        <View style={styles.body}>
          {item ? (
            <>
              <Image
                source={{ uri: item.previewUrl }}
                style={styles.image}
                resizeMode="contain"
                onLoadStart={() => {
                  setImageLoading(true);
                  setImageError(null);
                }}
                onLoadEnd={() => setImageLoading(false)}
                onError={() => {
                  setImageLoading(false);
                  setImageError('Failed to load image preview.');
                }}
              />
              {imageLoading && !imageError ? (
                <View style={styles.loaderOverlay}>
                  <ActivityIndicator size="large" color={colors.accent} />
                </View>
              ) : null}
              {imageError ? <Text style={styles.errorText}>{imageError}</Text> : null}
            </>
          ) : null}
        </View>

        <View style={styles.footer}>
          <Pressable
            onPress={() => void handleDownload()}
            style={[styles.downloadBtn, { backgroundColor: colors.accent }]}
          >
            <Ionicons name="download-outline" size={18} color="#FFFFFF" />
            <Text style={styles.downloadBtnText}>Download</Text>
          </Pressable>
          <Pressable onPress={onClose} style={styles.closeBtn}>
            <Text style={styles.closeBtnText}>Close</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.94)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.2)',
  },
  metaWrap: {
    flex: 1,
    gap: 2,
  },
  filename: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '600',
  },
  sizeMono: {
    color: '#94A3B8',
    fontFamily: MONO_FONT,
    fontSize: 11,
  },
  closeIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(30, 41, 59, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  loaderOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    position: 'absolute',
    color: '#F87171',
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.2)',
  },
  downloadBtn: {
    minHeight: 44,
    borderRadius: 10,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  downloadBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  closeBtn: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.35)',
    backgroundColor: 'rgba(30, 41, 59, 0.85)',
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '600',
  },
});
