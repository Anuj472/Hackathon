/**
 * HistoryScreen
 * Displays authentication logs with:
 * - Filterable list of auth attempts
 * - Success/Failure/Spoofing status indicators
 * - Sync status per record
 * - Pull to refresh
 * - Manual sync trigger
 */

import React, {useState, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Animated,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {COLORS, FONTS, SPACING, RADIUS} from '../utils/constants';
import {RootStackParamList} from '../navigation/AppNavigator';
import DatabaseService, {AuthLog} from '../database/DatabaseService';
import SyncStatusBar from '../components/SyncStatusBar';
import SyncService from '../services/SyncService';

type HistoryScreenProps = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'History'>;
};

const STATUS_CONFIG = {
  SUCCESS: {
    icon: '✅',
    color: COLORS.success,
    label: 'Authenticated',
  },
  FAILED: {
    icon: '❌',
    color: COLORS.error,
    label: 'Failed',
  },
  SPOOFING_DETECTED: {
    icon: '🚫',
    color: COLORS.warning,
    label: 'Spoofing',
  },
};

const HistoryScreen: React.FC<HistoryScreenProps> = ({navigation}) => {
  const [logs, setLogs] = useState<AuthLog[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<'ALL' | 'SUCCESS' | 'FAILED'>('ALL');

  useFocusEffect(
    useCallback(() => {
      loadLogs();
    }, []),
  );

  const loadLogs = async () => {
    try {
      const db = DatabaseService.getInstance();
      const recentLogs = await db.getRecentAuthLogs(100);
      setLogs(recentLogs);
    } catch (error) {
      console.error('[History] Load error:', error);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadLogs();
    setRefreshing(false);
  };

  const handleSync = async () => {
    const syncService = SyncService.getInstance();
    await syncService.attemptSync();
    await loadLogs(); // Refresh after sync
  };

  const filteredLogs = logs.filter(log => {
    if (filter === 'ALL') return true;
    if (filter === 'SUCCESS') return log.status === 'SUCCESS';
    return log.status !== 'SUCCESS';
  });

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    const today = new Date();
    const isToday = date.toDateString() === today.toDateString();

    if (isToday) {
      return `Today, ${date.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })}`;
    }

    return date.toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderLogItem = ({item, index}: {item: AuthLog; index: number}) => {
    const config = STATUS_CONFIG[item.status] || STATUS_CONFIG.FAILED;

    return (
      <Animated.View
        style={[
          styles.logCard,
          {borderLeftColor: config.color},
        ]}>
        <View style={styles.logHeader}>
          <View style={styles.logStatusRow}>
            <Text style={styles.logIcon}>{config.icon}</Text>
            <View>
              <Text style={styles.logUserName}>{item.userName}</Text>
              <Text style={styles.logTimestamp}>
                {formatTimestamp(item.timestamp)}
              </Text>
            </View>
          </View>
          <View
            style={[
              styles.statusBadge,
              {backgroundColor: config.color + '20'},
            ]}>
            <Text style={[styles.statusBadgeText, {color: config.color}]}>
              {config.label}
            </Text>
          </View>
        </View>

        <View style={styles.logDetails}>
          <View style={styles.logDetail}>
            <Text style={styles.logDetailLabel}>Match</Text>
            <Text style={styles.logDetailValue}>
              {(item.similarityScore * 100).toFixed(1)}%
            </Text>
          </View>
          <View style={styles.logDetail}>
            <Text style={styles.logDetailLabel}>Liveness</Text>
            <Text
              style={[
                styles.logDetailValue,
                {
                  color: item.livenessPassed
                    ? COLORS.success
                    : COLORS.error,
                },
              ]}>
              {item.livenessPassed ? 'Pass' : 'Fail'}
            </Text>
          </View>
          <View style={styles.logDetail}>
            <Text style={styles.logDetailLabel}>Challenge</Text>
            <Text style={styles.logDetailValue}>
              {item.livenessChallenge || '—'}
            </Text>
          </View>
          <View style={styles.logDetail}>
            <Text style={styles.logDetailLabel}>Synced</Text>
            <Text
              style={[
                styles.logDetailValue,
                {color: item.synced ? COLORS.success : COLORS.warning},
              ]}>
              {item.synced ? '✓' : '⏳'}
            </Text>
          </View>
        </View>
      </Animated.View>
    );
  };

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyIcon}>📋</Text>
      <Text style={styles.emptyTitle}>No Authentication Logs</Text>
      <Text style={styles.emptySubtitle}>
        Authentication attempts will appear here
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Sync Status */}
      <SyncStatusBar />

      {/* Filter tabs */}
      <View style={styles.filterRow}>
        {(['ALL', 'SUCCESS', 'FAILED'] as const).map(f => (
          <TouchableOpacity
            key={f}
            style={[styles.filterTab, filter === f && styles.filterTabActive]}
            onPress={() => setFilter(f)}>
            <Text
              style={[
                styles.filterTabText,
                filter === f && styles.filterTabTextActive,
              ]}>
              {f === 'ALL'
                ? `All (${logs.length})`
                : f === 'SUCCESS'
                ? `Success (${logs.filter(l => l.status === 'SUCCESS').length})`
                : `Failed (${logs.filter(l => l.status !== 'SUCCESS').length})`}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Log list */}
      <FlatList
        data={filteredLogs}
        keyExtractor={item => item.id}
        renderItem={renderLogItem}
        ListEmptyComponent={renderEmptyState}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.accent}
            colors={[COLORS.accent]}
          />
        }
        ItemSeparatorComponent={() => <View style={styles.separator} />}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bgDeep,
  },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
  },
  filterTab: {
    flex: 1,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.round,
    backgroundColor: COLORS.bgGlass,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterTabActive: {
    backgroundColor: COLORS.primary + '30',
    borderColor: COLORS.primary,
  },
  filterTabText: {
    color: COLORS.textMuted,
    fontSize: FONTS.caption,
    fontWeight: '600',
  },
  filterTabTextActive: {
    color: COLORS.primary,
  },
  listContent: {
    padding: SPACING.md,
    paddingBottom: SPACING.xxl,
    flexGrow: 1,
  },
  logCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderLeftWidth: 3,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  logStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  logIcon: {
    fontSize: 24,
  },
  logUserName: {
    fontSize: FONTS.body,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  logTimestamp: {
    fontSize: FONTS.caption,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  statusBadge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: RADIUS.round,
  },
  statusBadgeText: {
    fontSize: FONTS.tiny,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  logDetails: {
    flexDirection: 'row',
    marginTop: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  logDetail: {
    flex: 1,
    alignItems: 'center',
  },
  logDetailLabel: {
    fontSize: FONTS.tiny,
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    fontWeight: '600',
  },
  logDetailValue: {
    fontSize: FONTS.bodySmall,
    color: COLORS.textPrimary,
    fontWeight: '700',
    marginTop: 2,
  },
  separator: {
    height: SPACING.sm,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: SPACING.xxl * 2,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: SPACING.md,
  },
  emptyTitle: {
    fontSize: FONTS.h3,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  emptySubtitle: {
    fontSize: FONTS.bodySmall,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs,
  },
});

export default HistoryScreen;
