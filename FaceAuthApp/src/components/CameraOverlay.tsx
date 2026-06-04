/**
 * CameraOverlay
 * Renders face detection guide overlay on the camera view:
 * - Oval face guide outline
 * - Real-time bounding box around detected face
 * - Status text and colors (green = detected, red = not detected)
 */

import React, {useEffect, useRef} from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Dimensions,
} from 'react-native';
import {COLORS, FONTS, RADIUS} from '../utils/constants';

interface CameraOverlayProps {
  faceDetected: boolean;
  faceBounds?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  statusText: string;
  instruction?: string;
  showGuide?: boolean;
}

const {width: SCREEN_WIDTH, height: SCREEN_HEIGHT} = Dimensions.get('window');
const GUIDE_SIZE = SCREEN_WIDTH * 0.7;

const CameraOverlay: React.FC<CameraOverlayProps> = ({
  faceDetected,
  faceBounds,
  statusText,
  instruction,
  showGuide = true,
}) => {
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Pulse animation for the face guide
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.05,
          duration: 1500,
          useNativeDriver: false,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1500,
          useNativeDriver: false,
        }),
      ]),
    );
    pulse.start();

    return () => pulse.stop();
  }, [pulseAnim]);

  useEffect(() => {
    // Glow animation when face is detected
    Animated.timing(glowAnim, {
      toValue: faceDetected ? 1 : 0,
      duration: 300,
      useNativeDriver: false,
    }).start();
  }, [faceDetected, glowAnim]);

  const borderColor = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [COLORS.error, COLORS.success],
  });

  const glowColor = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [COLORS.errorGlow, COLORS.successGlow],
  });

  return (
    <View style={styles.container} pointerEvents="none">
      {/* Dark overlay with cutout */}
      <View style={styles.overlayTop} />
      <View style={styles.overlayMiddle}>
        <View style={styles.overlaySide} />
        
        {/* Face guide */}
        {showGuide && (
          <Animated.View
            style={[
              styles.faceGuide,
              {
                transform: [{scale: pulseAnim}],
                borderColor: borderColor,
                shadowColor: glowColor,
              },
            ]}>
            {/* Corner markers */}
            <View style={[styles.corner, styles.cornerTL]} />
            <View style={[styles.corner, styles.cornerTR]} />
            <View style={[styles.corner, styles.cornerBL]} />
            <View style={[styles.corner, styles.cornerBR]} />
          </Animated.View>
        )}

        <View style={styles.overlaySide} />
      </View>
      <View style={styles.overlayBottom} />

      {/* Face bounding box */}
      {faceBounds && faceDetected && (
        <Animated.View
          style={[
            styles.faceBoundingBox,
            {
              left: faceBounds.x,
              top: faceBounds.y,
              width: faceBounds.width,
              height: faceBounds.height,
              borderColor: borderColor,
            },
          ]}
        />
      )}

      {/* Status text at top */}
      <View style={styles.statusContainer}>
        <View
          style={[
            styles.statusBadge,
            {
              backgroundColor: faceDetected
                ? COLORS.successGlow
                : COLORS.errorGlow,
            },
          ]}>
          <View
            style={[
              styles.statusDot,
              {
                backgroundColor: faceDetected
                  ? COLORS.success
                  : COLORS.error,
              },
            ]}
          />
          <Text style={styles.statusText}>{statusText}</Text>
        </View>
      </View>

      {/* Instruction text at bottom */}
      {instruction && (
        <View style={styles.instructionContainer}>
          <View style={styles.instructionBadge}>
            <Text style={styles.instructionText}>{instruction}</Text>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    zIndex: 10,
  },
  overlayTop: {
    flex: 1,
    backgroundColor: COLORS.overlayLight,
  },
  overlayMiddle: {
    flexDirection: 'row',
    height: GUIDE_SIZE * 1.3,
  },
  overlaySide: {
    flex: 1,
    backgroundColor: COLORS.overlayLight,
  },
  overlayBottom: {
    flex: 1,
    backgroundColor: COLORS.overlayLight,
  },
  faceGuide: {
    width: GUIDE_SIZE,
    height: GUIDE_SIZE * 1.3,
    borderRadius: GUIDE_SIZE * 0.45,
    borderWidth: 3,
    justifyContent: 'center',
    alignItems: 'center',
    shadowOffset: {width: 0, height: 0},
    shadowOpacity: 0.8,
    shadowRadius: 20,
    elevation: 10,
  },
  corner: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderColor: COLORS.accent,
  },
  cornerTL: {
    top: 20,
    left: 20,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderTopLeftRadius: 10,
  },
  cornerTR: {
    top: 20,
    right: 20,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderTopRightRadius: 10,
  },
  cornerBL: {
    bottom: 20,
    left: 20,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 10,
  },
  cornerBR: {
    bottom: 20,
    right: 20,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 10,
  },
  faceBoundingBox: {
    position: 'absolute',
    borderWidth: 2,
    borderRadius: RADIUS.sm,
    borderStyle: 'dashed',
  },
  statusContainer: {
    position: 'absolute',
    top: 60,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: RADIUS.round,
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    color: COLORS.textPrimary,
    fontSize: FONTS.bodySmall,
    fontWeight: '600',
  },
  instructionContainer: {
    position: 'absolute',
    bottom: 120,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  instructionBadge: {
    backgroundColor: COLORS.bgGlass,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  instructionText: {
    color: COLORS.textPrimary,
    fontSize: FONTS.body,
    fontWeight: '600',
    textAlign: 'center',
  },
});

export default CameraOverlay;
