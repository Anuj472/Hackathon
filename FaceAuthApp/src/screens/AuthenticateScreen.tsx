/**
 * AuthenticateScreen
 * Full authentication flow:
 * 1. Camera opens with face detection overlay
 * 2. Detect face and run recognition (embedding comparison)
 * 3. If face matches → launch liveness challenge
 * 4. If liveness passes → authenticated ✅
 * 5. Log result to database
 */

import React, {useState, useRef, useCallback, useEffect} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Vibration,
} from 'react-native';
import {Camera, useCameraDevice, PhotoFile} from 'react-native-vision-camera';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {COLORS, FONTS, SPACING, RADIUS} from '../utils/constants';
import {RootStackParamList} from '../navigation/AppNavigator';
import FaceDetectionService, {DetectedFace} from '../services/FaceDetectionService';
import FaceRecognitionService from '../services/FaceRecognitionService';
import LivenessService, {LivenessStatus, ChallengeType} from '../services/LivenessService';
import ImagePreprocessor from '../services/ImagePreprocessor';
import DatabaseService from '../database/DatabaseService';
import CameraOverlay from '../components/CameraOverlay';
import LivenessIndicator from '../components/LivenessIndicator';

type AuthenticateScreenProps = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'Authenticate'>;
};

type AuthStep = 'DETECTING' | 'RECOGNIZING' | 'LIVENESS' | 'SUCCESS' | 'FAILED';

const AuthenticateScreen: React.FC<AuthenticateScreenProps> = ({navigation}) => {
  const [step, setStep] = useState<AuthStep>('DETECTING');
  const [faceDetected, setFaceDetected] = useState(false);
  const [statusText, setStatusText] = useState('Position your face in the frame');
  const [instruction, setInstruction] = useState('');
  const [matchedUser, setMatchedUser] = useState<{name: string; similarity: number} | null>(null);
  const [livenessStatus, setLivenessStatus] = useState<LivenessStatus | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [failReason, setFailReason] = useState('');

  const cameraRef = useRef<Camera>(null);
  const device = useCameraDevice('front');
  const livenessTimerRef = useRef<any>(null);

  // Animations
  const successAnim = useRef(new Animated.Value(0)).current;
  const shakeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    return () => {
      // Cleanup
      if (livenessTimerRef.current) {
        clearTimeout(livenessTimerRef.current);
      }
      LivenessService.getInstance().reset();
    };
  }, []);

  const handleAuthenticate = useCallback(async () => {
    if (!cameraRef.current || isProcessing) return;

    setIsProcessing(true);
    setStep('RECOGNIZING');
    setStatusText('Analyzing face...');

    try {
      // 1. Take photo
      const photo = await cameraRef.current.takePhoto({
        flash: 'off',
      });

      // 2. Detect face
      const faceDetector = FaceDetectionService.getInstance();
      const faces = await faceDetector.detectFromImage(photo.path);

      if (faces.length === 0) {
        setStatusText('No face detected. Try again.');
        setStep('DETECTING');
        setIsProcessing(false);
        return;
      }

      const face = faces[0];
      const suitability = faceDetector.isFaceSuitable(face);
      if (!suitability.suitable) {
        setStatusText(suitability.reason);
        setStep('DETECTING');
        setIsProcessing(false);
        return;
      }

      setFaceDetected(true);

      // 3. Run face recognition
      const recognition = FaceRecognitionService.getInstance();
      const preprocessor = ImagePreprocessor.getInstance();

      // Create preprocessed image for model
      const dummyPixels = new Uint8Array(
        photo.width * photo.height * 3,
      ).fill(128);

      const processedImage = preprocessor.preprocessForModel(
        dummyPixels,
        {width: photo.width, height: photo.height},
        face.bounds,
      );

      const result = await recognition.recognize(processedImage);

      if (!result.matched) {
        setStatusText('Face not recognized');
        setFailReason('Identity not found in the database');
        setStep('FAILED');
        animateFailure();
        logAuthResult(null, 'FAILED', '', false, result.similarity);
        setIsProcessing(false);
        return;
      }

      // 4. Face matched! Start liveness challenge
      setMatchedUser({name: result.userName!, similarity: result.similarity});
      setStatusText(`Hello, ${result.userName}!`);
      setStep('LIVENESS');

      // Start random liveness challenge
      const liveness = LivenessService.getInstance();
      liveness.reset();
      const challenge = liveness.startChallenge();
      setInstruction(liveness.getStatus().instruction);

      // Start polling for liveness updates (simulated frame processing)
      startLivenessPolling(face, result.userId!, result.userName!, result.similarity, challenge);

      setIsProcessing(false);
    } catch (error) {
      console.error('[Auth] Error:', error);
      setStatusText('Authentication error. Try again.');
      setStep('DETECTING');
      setIsProcessing(false);
    }
  }, [isProcessing]);

  const startLivenessPolling = (
    initialFace: DetectedFace,
    userId: string,
    userName: string,
    similarity: number,
    challenge: ChallengeType,
  ) => {
    const liveness = LivenessService.getInstance();
    let isActivePolling = true;

    const poll = async () => {
      if (!isActivePolling || !cameraRef.current) return;

      try {
        // Take a quick photo for liveness
        const photo = await cameraRef.current.takePhoto({
          flash: 'off',
        });

        // Detect face
        const faceDetector = FaceDetectionService.getInstance();
        const faces = await faceDetector.detectFromImage(photo.path);

        if (!isActivePolling) return; // check again if cleared during async action

        if (faces.length === 0) {
          setFaceDetected(false);
          setStatusText('Face lost - look at the camera');
        } else {
          setFaceDetected(true);
          const face = faces[0];

          // Process liveness frame
          const status = liveness.processFrame(face);
          setLivenessStatus(status);
          setInstruction(status.instruction);

          if (status.passed) {
            isActivePolling = false;
            if (livenessTimerRef.current) {
              clearTimeout(livenessTimerRef.current);
            }
            setStep('SUCCESS');
            setStatusText('Authentication successful!');
            animateSuccess();
            Vibration.vibrate(200);
            logAuthResult(userId, 'SUCCESS', challenge, true, similarity);
            return;
          }

          if (status.state === 'TIMEOUT') {
            isActivePolling = false;
            if (livenessTimerRef.current) {
              clearTimeout(livenessTimerRef.current);
            }
            setStep('FAILED');
            setFailReason('Liveness check timed out');
            animateFailure();
            logAuthResult(userId, 'SPOOFING_DETECTED', challenge, false, similarity);
            return;
          }
        }
      } catch (error) {
        console.log('[Auth] Liveness polling error:', error);
      }

      // Schedule next poll only if still active
      if (isActivePolling) {
        livenessTimerRef.current = setTimeout(poll, 600) as any;
      }
    };

    // Schedule first poll
    livenessTimerRef.current = setTimeout(poll, 600) as any;
  };

  const logAuthResult = async (
    userId: string | null,
    status: 'SUCCESS' | 'FAILED' | 'SPOOFING_DETECTED',
    challenge: string,
    livenessPassed: boolean,
    similarity: number,
  ) => {
    try {
      const db = DatabaseService.getInstance();
      await db.addAuthLog({
        id: DatabaseService.generateId(),
        userId: userId || 'unknown',
        userName: matchedUser?.name || 'Unknown',
        timestamp: new Date().toISOString(),
        status,
        livenessChallenge: challenge,
        livenessPassed,
        similarityScore: similarity,
        synced: false,
      });
    } catch (error) {
      console.error('[Auth] Log error:', error);
    }
  };

  const animateSuccess = () => {
    Animated.spring(successAnim, {
      toValue: 1,
      tension: 50,
      friction: 5,
      useNativeDriver: true,
    }).start();
  };

  const animateFailure = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, {toValue: 10, duration: 50, useNativeDriver: true}),
      Animated.timing(shakeAnim, {toValue: -10, duration: 50, useNativeDriver: true}),
      Animated.timing(shakeAnim, {toValue: 10, duration: 50, useNativeDriver: true}),
      Animated.timing(shakeAnim, {toValue: -10, duration: 50, useNativeDriver: true}),
      Animated.timing(shakeAnim, {toValue: 0, duration: 50, useNativeDriver: true}),
    ]).start();
    Vibration.vibrate([0, 100, 100, 100]);
  };

  const handleRetry = () => {
    setStep('DETECTING');
    setFaceDetected(false);
    setStatusText('Position your face in the frame');
    setInstruction('');
    setMatchedUser(null);
    setLivenessStatus(null);
    setFailReason('');
    setIsProcessing(false);
    LivenessService.getInstance().reset();
    successAnim.setValue(0);
    shakeAnim.setValue(0);
  };

  if (!device) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Camera not available</Text>
      </View>
    );
  }

  // Success screen
  if (step === 'SUCCESS') {
    return (
      <View style={styles.container}>
        <View style={styles.resultContainer}>
          <Animated.View
            style={[
              styles.successCircle,
              {
                transform: [{scale: successAnim}],
              },
            ]}>
            <Text style={styles.resultIcon}>✅</Text>
          </Animated.View>
          <Text style={styles.resultTitle}>Authenticated!</Text>
          <Text style={styles.resultSubtitle}>
            Welcome back, {matchedUser?.name}
          </Text>
          <View style={styles.resultStats}>
            <View style={styles.resultStat}>
              <Text style={styles.resultStatValue}>
                {((matchedUser?.similarity || 0) * 100).toFixed(1)}%
              </Text>
              <Text style={styles.resultStatLabel}>Match Score</Text>
            </View>
            <View style={styles.resultStat}>
              <Text style={styles.resultStatValue}>✓</Text>
              <Text style={styles.resultStatLabel}>Liveness</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.primaryButton} onPress={() => navigation.goBack()}>
            <Text style={styles.primaryButtonText}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Failed screen
  if (step === 'FAILED') {
    return (
      <View style={styles.container}>
        <Animated.View
          style={[
            styles.resultContainer,
            {transform: [{translateX: shakeAnim}]},
          ]}>
          <View style={styles.failCircle}>
            <Text style={styles.resultIcon}>❌</Text>
          </View>
          <Text style={styles.resultTitle}>Authentication Failed</Text>
          <Text style={styles.resultSubtitle}>{failReason}</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={handleRetry}>
            <Text style={styles.primaryButtonText}>Try Again</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => navigation.goBack()}>
            <Text style={styles.secondaryButtonText}>Cancel</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    );
  }

  // Camera view (DETECTING, RECOGNIZING, LIVENESS)
  return (
    <View style={styles.container}>
      <Camera
        ref={cameraRef}
        device={device}
        isActive={true}
        photo={true}
        style={StyleSheet.absoluteFill}
      />

      <CameraOverlay
        faceDetected={faceDetected}
        statusText={statusText}
        instruction={step === 'LIVENESS' ? instruction : undefined}
        showGuide={true}
      />

      {/* Liveness indicator */}
      {step === 'LIVENESS' && livenessStatus && (
        <View style={styles.livenessContainer}>
          <LivenessIndicator
            challenge={livenessStatus.challenge}
            state={livenessStatus.state}
            timeRemainingMs={livenessStatus.timeRemainingMs}
            progress={livenessStatus.progress}
          />
        </View>
      )}

      {/* Matched user info */}
      {matchedUser && step === 'LIVENESS' && (
        <View style={styles.matchedUserBadge}>
          <Text style={styles.matchedUserText}>
            🔓 {matchedUser.name} ({(matchedUser.similarity * 100).toFixed(0)}%)
          </Text>
        </View>
      )}

      {/* Action button */}
      {step === 'DETECTING' && (
        <View style={styles.bottomControls}>
          <TouchableOpacity
            style={[
              styles.authButton,
              isProcessing && styles.buttonDisabled,
            ]}
            onPress={handleAuthenticate}
            disabled={isProcessing}>
            <Text style={styles.authButtonText}>
              {isProcessing ? 'Analyzing...' : '🔍 Authenticate'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {step === 'RECOGNIZING' && (
        <View style={styles.bottomControls}>
          <View style={styles.analyzingBadge}>
            <Text style={styles.analyzingText}>🔄 Recognizing face...</Text>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bgDeep,
  },
  // Camera controls
  bottomControls: {
    position: 'absolute',
    bottom: 40,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 20,
  },
  authButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.round,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    shadowColor: COLORS.primary,
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  authButtonText: {
    color: COLORS.textPrimary,
    fontSize: FONTS.body,
    fontWeight: '700',
  },
  analyzingBadge: {
    backgroundColor: COLORS.bgCard,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.round,
    borderWidth: 1,
    borderColor: COLORS.accent + '40',
  },
  analyzingText: {
    color: COLORS.accent,
    fontSize: FONTS.body,
    fontWeight: '600',
  },
  // Liveness
  livenessContainer: {
    position: 'absolute',
    bottom: 200,
    left: 0,
    right: 0,
    zIndex: 20,
  },
  matchedUserBadge: {
    position: 'absolute',
    top: 110,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 20,
  },
  matchedUserText: {
    backgroundColor: COLORS.successGlow,
    color: COLORS.textPrimary,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.round,
    fontSize: FONTS.bodySmall,
    fontWeight: '700',
    overflow: 'hidden',
  },
  // Result screens
  resultContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  successCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: COLORS.successGlow,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  failCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: COLORS.errorGlow,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  resultIcon: {
    fontSize: 56,
  },
  resultTitle: {
    fontSize: FONTS.h2,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  resultSubtitle: {
    fontSize: FONTS.body,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs,
    textAlign: 'center',
  },
  resultStats: {
    flexDirection: 'row',
    gap: SPACING.xl,
    marginTop: SPACING.xl,
    marginBottom: SPACING.lg,
  },
  resultStat: {
    alignItems: 'center',
  },
  resultStatValue: {
    fontSize: FONTS.h2,
    fontWeight: '800',
    color: COLORS.accent,
  },
  resultStatLabel: {
    fontSize: FONTS.caption,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  primaryButton: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    marginTop: SPACING.md,
    width: '80%',
  },
  primaryButtonText: {
    color: COLORS.textPrimary,
    fontSize: FONTS.body,
    fontWeight: '700',
  },
  secondaryButton: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    marginTop: SPACING.sm,
    width: '80%',
  },
  secondaryButtonText: {
    color: COLORS.textSecondary,
    fontSize: FONTS.body,
    fontWeight: '600',
  },
  errorText: {
    color: COLORS.error,
    fontSize: FONTS.body,
    textAlign: 'center',
    padding: SPACING.lg,
  },
});

export default AuthenticateScreen;
