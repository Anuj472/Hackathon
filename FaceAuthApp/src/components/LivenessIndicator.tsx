/**
 * LivenessIndicator
 * Animated visual indicator for liveness challenges
 * Shows the current challenge type with icon, countdown timer, and progress
 */

import React, {useEffect, useRef} from 'react';
import {View, Text, StyleSheet, Animated} from 'react-native';
import {COLORS, FONTS, RADIUS, SPACING, LIVENESS_TIMEOUT_MS} from '../utils/constants';
import {ChallengeType, LivenessState} from '../services/LivenessService';

interface LivenessIndicatorProps {
  challenge: ChallengeType | null;
  state: LivenessState;
  timeRemainingMs: number;
  progress: number;
}

const CHALLENGE_CONFIG: Record<
  ChallengeType,
  {icon: string; label: string; description: string}
> = {
  BLINK: {
    icon: '👁️',
    label: 'Blink Detection',
    description: 'Close and open your eyes',
  },
  SMILE: {
    icon: '😊',
    label: 'Smile Detection',
    description: 'Give a natural smile',
  },
  HEAD_TURN_LEFT: {
    icon: '⬅️',
    label: 'Turn Left',
    description: 'Slowly turn your head left',
  },
  HEAD_TURN_RIGHT: {
    icon: '➡️',
    label: 'Turn Right',
    description: 'Slowly turn your head right',
  },
};

const LivenessIndicator: React.FC<LivenessIndicatorProps> = ({
  challenge,
  state,
  timeRemainingMs,
  progress,
}) => {
  const scaleAnim = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;
  const successAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (challenge) {
      // Entrance animation
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 50,
        friction: 7,
        useNativeDriver: true,
      }).start();
    } else {
      scaleAnim.setValue(0);
    }
  }, [challenge, scaleAnim]);

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: progress,
      duration: 200,
      useNativeDriver: false,
    }).start();
  }, [progress, progressAnim]);

  useEffect(() => {
    if (state === 'CHALLENGE_PASSED') {
      Animated.sequence([
        Animated.timing(successAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(successAnim, {
          toValue: 0.8,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      successAnim.setValue(0);
    }
  }, [state, successAnim]);

  if (!challenge) return null;

  const config = CHALLENGE_CONFIG[challenge];
  const timeRemainingSec = Math.ceil(timeRemainingMs / 1000);
  const isPassed = state === 'CHALLENGE_PASSED';
  const isTimeout = state === 'TIMEOUT';

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <Animated.View
      style={[
        styles.container,
        {
          transform: [{scale: scaleAnim}],
          borderColor: isPassed
            ? COLORS.success
            : isTimeout
            ? COLORS.error
            : COLORS.accent,
        },
      ]}>
      {/* Icon */}
      <Animated.View
        style={[
          styles.iconContainer,
          isPassed && {
            transform: [{scale: successAnim}],
          },
        ]}>
        <Text style={styles.icon}>
          {isPassed ? '✅' : isTimeout ? '❌' : config.icon}
        </Text>
      </Animated.View>

      {/* Challenge info */}
      <View style={styles.infoContainer}>
        <Text style={styles.label}>{config.label}</Text>
        <Text style={styles.description}>
          {isPassed
            ? 'Challenge passed!'
            : isTimeout
            ? 'Time expired'
            : config.description}
        </Text>
      </View>

      {/* Timer */}
      {!isPassed && !isTimeout && (
        <View style={styles.timerContainer}>
          <Text
            style={[
              styles.timer,
              timeRemainingSec <= 3 && {color: COLORS.error},
            ]}>
            {timeRemainingSec}s
          </Text>
        </View>
      )}

      {/* Progress bar */}
      <View style={styles.progressBarBg}>
        <Animated.View
          style={[
            styles.progressBarFill,
            {
              width: progressWidth,
              backgroundColor: isPassed
                ? COLORS.success
                : isTimeout
                ? COLORS.error
                : COLORS.accent,
            },
          ]}
        />
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    marginHorizontal: SPACING.md,
    gap: SPACING.sm,
    overflow: 'hidden',
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.bgGlassStrong,
    justifyContent: 'center',
    alignItems: 'center',
  },
  icon: {
    fontSize: 24,
  },
  infoContainer: {
    flex: 1,
  },
  label: {
    color: COLORS.textPrimary,
    fontSize: FONTS.body,
    fontWeight: '700',
  },
  description: {
    color: COLORS.textSecondary,
    fontSize: FONTS.caption,
    marginTop: 2,
  },
  timerContainer: {
    paddingHorizontal: SPACING.sm,
  },
  timer: {
    color: COLORS.accent,
    fontSize: FONTS.h3,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  progressBarBg: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: COLORS.bgGlass,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 2,
  },
});

export default LivenessIndicator;
