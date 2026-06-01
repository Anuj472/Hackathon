/**
 * SyncStatusBar
 * Shows online/offline status, pending records count,
 * last sync time, and sync progress with animations
 */

import React, {useEffect, useRef, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
} from 'react-native';
import {COLORS, FONTS, RADIUS, SPACING} from '../utils/constants';
import SyncService, {SyncState} from '../services/SyncService';

interface SyncStatusBarProps {
  compact?: boolean;
}

const SyncStatusBar: React.FC<SyncStatusBarProps> = ({compact = false}) => {
  const [syncState, setSyncState] = useState<SyncState>({
    status: 'idle',
    isOnline: false,
    pendingCount: 0,
    lastSyncTime: null,
    lastError: null,
    syncProgress: 0,
  });

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const syncService = SyncService.getInstance();
    const unsubscribe = syncService.addListener((state) => {
      setSyncState(state);
    });

    // Entrance animation
    Animated.timing(slideAnim, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    }).start();

    return unsubscribe;
  }, [slideAnim]);

  useEffect(() => {
    if (syncState.status === 'syncing') {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 0.5,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
        ]),
      );
      pulse.start();
      return () => pulse.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [syncState.status, pulseAnim]);

  const handleSyncPress = () => {
    const syncService = SyncService.getInstance();
    syncService.attemptSync();
  };

  const getStatusIcon = () => {
    if (!syncState.isOnline) return '📡';
    switch (syncState.status) {
      case 'syncing':
        return '🔄';
      case 'success':
        return '✅';
      case 'error':
        return '⚠️';
      default:
        return '☁️';
    }
  };

  const getStatusColor = () => {
    if (!syncState.isOnline) return COLORS.textMuted;
    switch (syncState.status) {
      case 'syncing':
        return COLORS.accent;
      case 'success':
        return COLORS.success;
      case 'error':
        return COLORS.error;
      default:
        return COLORS.textSecondary;
    }
  };

  const getStatusLabel = () => {
    if (!syncState.isOnline) return 'Offline';
    switch (syncState.status) {
      case 'syncing':
        return 'Syncing...';
      case 'success':
        return 'Synced';
      case 'error':
        return 'Sync Failed';
      default:
        return 'Online';
    }
  };

  const formatLastSync = () => {
    if (!syncState.lastSyncTime) return 'Never';
    const date = new Date(syncState.lastSyncTime);
    return date.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
  };

  if (compact) {
    return (
      <TouchableOpacity onPress={handleSyncPress} style={styles.compactContainer}>
        <View
          style={[
            styles.compactDot,
            {backgroundColor: syncState.isOnline ? COLORS.success : COLORS.error},
          ]}
        />
        <Text style={styles.compactText}>
          {syncState.isOnline ? 'Online' : 'Offline'}
        </Text>
        {syncState.pendingCount > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{syncState.pendingCount}</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  }

  return (
    <Animated.View
      style={[
        styles.container,
        {
          opacity: slideAnim,
          transform: [
            {
              translateY: slideAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [20, 0],
              }),
            },
          ],
        },
      ]}>
      {/* Status row */}
      <View style={styles.statusRow}>
        <Animated.Text style={[styles.statusIcon, {opacity: pulseAnim}]}>
          {getStatusIcon()}
        </Animated.Text>

        <View style={styles.statusInfo}>
          <Text style={[styles.statusLabel, {color: getStatusColor()}]}>
            {getStatusLabel()}
          </Text>
          <Text style={styles.lastSync}>Last sync: {formatLastSync()}</Text>
        </View>

        {syncState.pendingCount > 0 && (
          <View style={styles.pendingContainer}>
            <Text style={styles.pendingCount}>{syncState.pendingCount}</Text>
            <Text style={styles.pendingLabel}>pending</Text>
          </View>
        )}

        {syncState.isOnline && syncState.pendingCount > 0 && (
          <TouchableOpacity
            style={styles.syncButton}
            onPress={handleSyncPress}
            disabled={syncState.status === 'syncing'}>
            <Text style={styles.syncButtonText}>
              {syncState.status === 'syncing' ? '...' : 'Sync'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Sync progress bar */}
      {syncState.status === 'syncing' && (
        <View style={styles.progressBar}>
          <View
            style={[
              styles.progressFill,
              {width: `${syncState.syncProgress * 100}%`},
            ]}
          />
        </View>
      )}

      {/* Error message */}
      {syncState.lastError && syncState.status === 'error' && (
        <Text style={styles.errorText}>{syncState.lastError}</Text>
      )}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginHorizontal: SPACING.md,
    marginVertical: SPACING.sm,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  statusIcon: {
    fontSize: 20,
  },
  statusInfo: {
    flex: 1,
  },
  statusLabel: {
    fontSize: FONTS.bodySmall,
    fontWeight: '700',
  },
  lastSync: {
    fontSize: FONTS.caption,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  pendingContainer: {
    alignItems: 'center',
    paddingHorizontal: SPACING.sm,
  },
  pendingCount: {
    color: COLORS.warning,
    fontSize: FONTS.h4,
    fontWeight: '700',
  },
  pendingLabel: {
    color: COLORS.textMuted,
    fontSize: FONTS.tiny,
  },
  syncButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.round,
  },
  syncButtonText: {
    color: COLORS.textPrimary,
    fontSize: FONTS.bodySmall,
    fontWeight: '700',
  },
  progressBar: {
    height: 3,
    backgroundColor: COLORS.bgGlass,
    borderRadius: 2,
    marginTop: SPACING.sm,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.accent,
    borderRadius: 2,
  },
  errorText: {
    color: COLORS.error,
    fontSize: FONTS.caption,
    marginTop: SPACING.xs,
  },
  // Compact styles
  compactContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: COLORS.bgGlass,
    borderRadius: RADIUS.round,
  },
  compactDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  compactText: {
    color: COLORS.textSecondary,
    fontSize: FONTS.caption,
    fontWeight: '600',
  },
  badge: {
    backgroundColor: COLORS.warning,
    borderRadius: RADIUS.round,
    minWidth: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: COLORS.bgDeep,
    fontSize: FONTS.tiny,
    fontWeight: '800',
  },
});

export default SyncStatusBar;
