import { Ionicons } from '@expo/vector-icons';
import {
  CameraView,
  useCameraPermissions,
  type CameraType,
  type FlashMode,
} from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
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
import type { PickedUploadAsset } from '../lib/r2-upload';
import { useThemeColors } from '../theme/colors';

interface InAppCameraModalProps {
  visible: boolean;
  onClose: () => void;
  onCapture: (asset: PickedUploadAsset) => void;
}

const FLASH_CYCLE: FlashMode[] = ['off', 'on', 'auto'];

const FLASH_LABEL: Record<'off' | 'on' | 'auto', string> = {
  off: 'Off',
  on: 'On',
  auto: 'Auto',
};

const FLASH_ICON: Record<'off' | 'on' | 'auto', 'flash-off' | 'flash' | 'flash-outline'> = {
  off: 'flash-off',
  on: 'flash',
  auto: 'flash-outline',
};

export function InAppCameraModal({ visible, onClose, onCapture }: InAppCameraModalProps) {
  const colors = useThemeColors();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);
  const autoRequestedRef = useRef(false);

  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState<'off' | 'on' | 'auto'>('off');
  const [cameraReady, setCameraReady] = useState(false);
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      autoRequestedRef.current = false;
      setCapturedUri(null);
      setCapturing(false);
      setCameraError(null);
      setCameraReady(false);
      return;
    }

    if (
      permission &&
      !permission.granted &&
      permission.canAskAgain &&
      !autoRequestedRef.current
    ) {
      autoRequestedRef.current = true;
      void requestPermission();
    }
  }, [permission, requestPermission, visible]);

  function handleCycleFlash() {
    const idx = FLASH_CYCLE.indexOf(flash);
    const next = FLASH_CYCLE[(idx + 1) % FLASH_CYCLE.length] as 'off' | 'on' | 'auto';
    setFlash(next);
  }

  function handleFlipFacing() {
    setCameraReady(false);
    setFacing((prev) => (prev === 'back' ? 'front' : 'back'));
  }

  async function handleTakePicture() {
    if (!cameraRef.current || !cameraReady || capturing) return;
    setCapturing(true);
    setCameraError(null);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
        skipProcessing: false,
      });
      if (!photo?.uri) {
        throw new Error('Failed to capture photo.');
      }
      setCapturedUri(photo.uri);
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Failed to capture photo.');
    } finally {
      setCapturing(false);
    }
  }

  function handleConfirmPhoto() {
    if (!capturedUri) return;
    const timestamp = Date.now();
    onCapture({
      uri: capturedUri,
      fileName: `workloop-photo-${timestamp}.jpg`,
      mimeType: 'image/jpeg',
      fileSize: null,
    });
  }

  const isGranted = Boolean(permission?.granted);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        {!permission ? (
          <SafeAreaView style={styles.permissionWrap}>
            <ActivityIndicator size="large" color={colors.accent} />
          </SafeAreaView>
        ) : !isGranted ? (
          <SafeAreaView style={styles.permissionWrap}>
            <Ionicons name="camera-outline" size={44} color="#94A3B8" />
            <Text style={styles.permissionTitle}>Camera permission required</Text>
            <Text style={styles.permissionBody}>
              Allow Workloop to use the in-app camera so you can take photos without leaving the app.
            </Text>
            <View style={styles.permissionActions}>
              {permission.canAskAgain ? (
                <Pressable
                  onPress={() => void requestPermission()}
                  style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
                >
                  <Text style={styles.primaryBtnText}>Grant Permission</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => void Linking.openSettings()}
                  style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
                >
                  <Text style={styles.primaryBtnText}>Open Settings</Text>
                </Pressable>
              )}
              <Pressable onPress={onClose} style={styles.secondaryBtn}>
                <Text style={styles.secondaryBtnText}>Close</Text>
              </Pressable>
            </View>
          </SafeAreaView>
        ) : capturedUri ? (
          <SafeAreaView style={styles.previewContainer}>
            <Image
              source={{ uri: capturedUri }}
              style={styles.previewImage}
              resizeMode="contain"
            />
            <View style={styles.reviewBar}>
              <Pressable
                onPress={() => {
                  setCapturedUri(null);
                  setCameraError(null);
                }}
                style={styles.secondaryBtn}
              >
                <Ionicons name="refresh-outline" size={18} color="#F8FAFC" />
                <Text style={styles.secondaryBtnText}>Retake</Text>
              </Pressable>
              <Pressable
                onPress={handleConfirmPhoto}
                style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
              >
                <Ionicons name="checkmark-outline" size={18} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Use Photo</Text>
              </Pressable>
            </View>
          </SafeAreaView>
        ) : (
          <View style={styles.cameraWrap}>
            <CameraView
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              facing={facing}
              flash={flash}
              mode="picture"
              onCameraReady={() => setCameraReady(true)}
            />

            <SafeAreaView style={styles.overlay} pointerEvents="box-none">
              <View style={styles.topBar}>
                <Pressable
                  onPress={onClose}
                  accessibilityLabel="Close camera"
                  style={styles.iconCircle}
                >
                  <Ionicons name="close" size={22} color="#FFFFFF" />
                </Pressable>

                <View style={styles.topRightGroup}>
                  <Pressable
                    onPress={handleCycleFlash}
                    accessibilityLabel={`Flash mode ${FLASH_LABEL[flash]}`}
                    style={styles.flashChip}
                  >
                    <Ionicons name={FLASH_ICON[flash]} size={18} color="#FFFFFF" />
                    <Text style={styles.flashText}>{FLASH_LABEL[flash]}</Text>
                  </Pressable>

                  <Pressable
                    onPress={handleFlipFacing}
                    accessibilityLabel="Flip camera"
                    style={styles.iconCircle}
                  >
                    <Ionicons name="camera-reverse-outline" size={22} color="#FFFFFF" />
                  </Pressable>
                </View>
              </View>

              {cameraError ? (
                <View style={styles.errorBanner}>
                  <Text style={styles.errorText}>{cameraError}</Text>
                </View>
              ) : null}

              <View style={styles.bottomBar}>
                <Pressable
                  onPress={() => void handleTakePicture()}
                  disabled={!cameraReady || capturing}
                  accessibilityLabel="Take photo"
                  style={({ pressed }) => [
                    styles.shutterOuter,
                    {
                      opacity: !cameraReady || capturing ? 0.5 : pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  {capturing ? (
                    <ActivityIndicator size="small" color="#0F172A" />
                  ) : (
                    <View style={styles.shutterInner} />
                  )}
                </Pressable>
              </View>
            </SafeAreaView>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
  },
  permissionWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  permissionTitle: {
    color: '#F8FAFC',
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  permissionBody: {
    color: '#94A3B8',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 320,
  },
  permissionActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  cameraWrap: {
    flex: 1,
    position: 'relative',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 24,
    paddingTop: 12,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flashChip: {
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  flashText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  errorBanner: {
    alignSelf: 'center',
    backgroundColor: 'rgba(220, 38, 38, 0.85)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  errorText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  bottomBar: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 8,
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
  },
  previewContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  previewImage: {
    flex: 1,
    width: '100%',
  },
  reviewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: 'rgba(2, 6, 23, 0.9)',
  },
  primaryBtn: {
    minHeight: 44,
    borderRadius: 10,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryBtn: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.4)',
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryBtnText: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '600',
  },
});
