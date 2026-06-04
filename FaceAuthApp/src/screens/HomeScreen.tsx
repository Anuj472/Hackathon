/**
 * HomeScreen
 * Main dashboard showing:
 * - App logo and branding
 * - Quick action buttons (Authenticate, Register, History)
 * - Stats (registered users, pending syncs)
 * - Network status
 * - Premium dark glassmorphism design
 */

import React, {useCallback, useEffect, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Animated,
  ScrollView,
  RefreshControl,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {COLORS, FONTS, SPACING, RADIUS} from '../utils/constants';
import {RootStackParamList} from '../navigation/AppNavigator';
import SyncStatusBar from '../components/SyncStatusBar';
import DatabaseService from '../database/DatabaseService';
import FaceRecognitionService from '../services/FaceRecognitionService';
import SyncService from '../services/SyncService';

type HomeScreenProps = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'Home'>;
};

const HomeScreen: React.FC<HomeScreenProps> = ({navigation}) => {
  const [userCount, setUserCount] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [modelLoaded, setModelLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);

  // Animations
  const fadeAnim = React.useRef(new Animated.Value(0)).current;
  const slideAnims = React.useRef(
    [0, 1, 2, 3].map(() => new Animated.Value(50)),
  ).current;

  const initializeApp = useCallback(async () => {
    try {
      // Initialize database
      const db = DatabaseService.getInstance();
      await db.initialize();

      // Load face recognition model
      const recognition = FaceRecognitionService.getInstance();
      await recognition.loadModel();
      setModelLoaded(recognition.isModelLoaded());

      // Load registered users into recognition service
      const embeddings = await db.loadAllEmbeddings();
      recognition.loadRegisteredUsers(embeddings);

      // Start sync monitoring
      const syncService = SyncService.getInstance();
      syncService.startMonitoring();

      setIsInitialized(true);
      console.log('[Home] App initialized');
    } catch (error) {
      console.error('[Home] Initialization error:', error);
      setIsInitialized(true); // Continue anyway
    }
  }, []);

  useEffect(() => {
    initializeApp();

    // Entrance animations
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 800,
      useNativeDriver: true,
    }).start();

    Animated.stagger(
      150,
      slideAnims.map(anim =>
        Animated.spring(anim, {
          toValue: 0,
          tension: 50,
          friction: 8,
          useNativeDriver: true,
        }),
      ),
    ).start();
  }, [fadeAnim, slideAnims, initializeApp]);

  useFocusEffect(
    useCallback(() => {
      if (isInitialized) {
        loadStats();
      }
    }, [isInitialized]),
  );

  const loadStats = async () => {
    try {
      const db = DatabaseService.getInstance();
      const users = await db.getUserCount();
      const pending = await db.getPendingCount();
      setUserCount(users);
      setPendingCount(pending);
    } catch (error) {
      console.log('[Home] Stats load error:', error);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadStats();
    setRefreshing(false);
  };

  const ActionCard: React.FC<{
    icon: string;
    title: string;
    subtitle: string;
    color: string;
    glowColor: string;
    onPress: () => void;
    index: number;
  }> = ({icon, title, subtitle, color, glowColor, onPress, index}) => (
    <Animated.View
      style={{
        transform: [{translateY: slideAnims[index] || new Animated.Value(0)}],
        opacity: fadeAnim,
      }}>
      <TouchableOpacity
        style={[styles.actionCard, {borderColor: color + '30'}]}
        onPress={onPress}
        activeOpacity={0.7}>
        <View style={[styles.actionIconBg, {backgroundColor: glowColor}]}>
          <Text style={styles.actionIcon}>{icon}</Text>
        </View>
        <View style={styles.actionContent}>
          <Text style={styles.actionTitle}>{title}</Text>
          <Text style={styles.actionSubtitle}>{subtitle}</Text>
        </View>
        <Text style={styles.actionArrow}>›</Text>
      </TouchableOpacity>
    </Animated.View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bgDeep} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.accent}
            colors={[COLORS.accent]}
          />
        }>
        {/* Header */}
        <Animated.View style={[styles.header, {opacity: fadeAnim}]}>
          <View style={styles.logoContainer}>
            <View style={styles.logoBg}>
              <Text style={styles.logoIcon}>🔐</Text>
            </View>
          </View>
          <Text style={styles.appTitle}>FaceAuth</Text>
          <Text style={styles.appSubtitle}>
            Secure Offline Facial Recognition
          </Text>
          <Text style={styles.appVersion}>Datalake 3.0 Integration</Text>
        </Animated.View>

        {/* Status cards */}
        <Animated.View
          style={[
            styles.statsRow,
            {
              transform: [{translateY: slideAnims[0]}],
              opacity: fadeAnim,
            },
          ]}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{userCount}</Text>
            <Text style={styles.statLabel}>Registered</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCard}>
            <Text style={[styles.statValue, pendingCount > 0 && {color: COLORS.warning}]}>
              {pendingCount}
            </Text>
            <Text style={styles.statLabel}>Pending Sync</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCard}>
            <Text
              style={[
                styles.statValue,
                {color: modelLoaded ? COLORS.success : COLORS.error},
              ]}>
              {modelLoaded ? '✓' : '✗'}
            </Text>
            <Text style={styles.statLabel}>AI Model</Text>
          </View>
        </Animated.View>

        {/* Sync Status */}
        <SyncStatusBar />

        {/* Action Cards */}
        <View style={styles.actionsContainer}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>

          <ActionCard
            icon="🔍"
            title="Authenticate"
            subtitle="Verify identity with face recognition"
            color={COLORS.primary}
            glowColor={COLORS.primary + '20'}
            onPress={() => navigation.navigate('Authenticate')}
            index={1}
          />

          <ActionCard
            icon="👤"
            title="Register Face"
            subtitle="Enroll a new user for recognition"
            color={COLORS.accent}
            glowColor={COLORS.accent + '20'}
            onPress={() => navigation.navigate('Register')}
            index={2}
          />

          <ActionCard
            icon="📋"
            title="Auth History"
            subtitle={`View logs • ${pendingCount} pending sync`}
            color={COLORS.warning}
            glowColor={COLORS.warning + '20'}
            onPress={() => navigation.navigate('History')}
            index={3}
          />
        </View>

        {/* Loading indicator */}
        {!isInitialized && (
          <View style={styles.loadingContainer}>
            <Text style={styles.loadingText}>Initializing AI model...</Text>
          </View>
        )}

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Hackathon 7.0 • Offline Face Auth
          </Text>
          <Text style={styles.footerSubtext}>
            All processing happens on-device • Zero network required
          </Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bgDeep,
  },
  scrollContent: {
    paddingBottom: SPACING.xxl,
  },
  header: {
    alignItems: 'center',
    paddingTop: 60,
    paddingBottom: SPACING.lg,
  },
  logoContainer: {
    marginBottom: SPACING.md,
  },
  logoBg: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.primary + '20',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.primary + '40',
  },
  logoIcon: {
    fontSize: 40,
  },
  appTitle: {
    fontSize: FONTS.h1,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: 1,
  },
  appSubtitle: {
    fontSize: FONTS.body,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs,
  },
  appVersion: {
    fontSize: FONTS.caption,
    color: COLORS.textMuted,
    marginTop: SPACING.xs,
  },
  statsRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.bgCard,
    marginHorizontal: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
  },
  statCard: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: FONTS.h2,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  statLabel: {
    fontSize: FONTS.caption,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.xs,
  },
  actionsContainer: {
    paddingHorizontal: SPACING.md,
    marginTop: SPACING.md,
  },
  sectionTitle: {
    fontSize: FONTS.h4,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
    gap: SPACING.md,
  },
  actionIconBg: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.xl,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionIcon: {
    fontSize: 24,
  },
  actionContent: {
    flex: 1,
  },
  actionTitle: {
    fontSize: FONTS.body,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  actionSubtitle: {
    fontSize: FONTS.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  actionArrow: {
    fontSize: 28,
    color: COLORS.textMuted,
    fontWeight: '300',
  },
  loadingContainer: {
    alignItems: 'center',
    padding: SPACING.lg,
  },
  loadingText: {
    color: COLORS.accent,
    fontSize: FONTS.bodySmall,
  },
  footer: {
    alignItems: 'center',
    marginTop: SPACING.xl,
    paddingHorizontal: SPACING.md,
  },
  footerText: {
    color: COLORS.textMuted,
    fontSize: FONTS.caption,
    fontWeight: '600',
  },
  footerSubtext: {
    color: COLORS.textMuted,
    fontSize: FONTS.tiny,
    marginTop: SPACING.xs,
    textAlign: 'center',
  },
});

export default HomeScreen;
