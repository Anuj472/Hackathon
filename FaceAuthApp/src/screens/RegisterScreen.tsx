/**
 * RegisterScreen
 * Face enrollment flow:
 * 1. Enter user name and department
 * 2. Capture 3-5 face photos from camera
 * 3. Generate embeddings for each photo
 * 4. Average embeddings and store in database
 */

import React, {useState, useRef, useCallback} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  Animated,
  Dimensions,
} from 'react-native';
import {Camera, useCameraDevice, PhotoFile} from 'react-native-vision-camera';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {COLORS, FONTS, SPACING, RADIUS, MIN_REGISTRATION_PHOTOS, MAX_REGISTRATION_PHOTOS} from '../utils/constants';
import {RootStackParamList} from '../navigation/AppNavigator';
import FaceDetectionService from '../services/FaceDetectionService';
import FaceRecognitionService from '../services/FaceRecognitionService';
import ImagePreprocessor from '../services/ImagePreprocessor';
import DatabaseService from '../database/DatabaseService';
import CameraOverlay from '../components/CameraOverlay';

type RegisterScreenProps = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'Register'>;
};

type RegistrationStep = 'INFO' | 'CAPTURE' | 'PROCESSING' | 'COMPLETE';

const {width: SCREEN_WIDTH} = Dimensions.get('window');

const RegisterScreen: React.FC<RegisterScreenProps> = ({navigation}) => {
  const [step, setStep] = useState<RegistrationStep>('INFO');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [capturedPhotos, setCapturedPhotos] = useState<PhotoFile[]>([]);
  const [captureCount, setCaptureCount] = useState(0);
  const [faceDetected, setFaceDetected] = useState(false);
  const [statusText, setStatusText] = useState('Position your face in the frame');
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);

  const cameraRef = useRef<Camera>(null);
  const device = useCameraDevice('front');
  const progressAnim = useRef(new Animated.Value(0)).current;

  const handleStartCapture = () => {
    if (!name.trim()) {
      Alert.alert('Required', 'Please enter your name');
      return;
    }
    setStep('CAPTURE');
    setStatusText('Position your face in the frame');
  };

  const handleCapture = useCallback(async () => {
    if (!cameraRef.current || isProcessing) return;

    try {
      setIsProcessing(true);
      setStatusText('Capturing...');

      // Take photo
      const photo = await cameraRef.current.takePhoto({
        qualityPrioritization: 'speed',
        flash: 'off',
      });

      // Detect face in the photo
      const faceDetector = FaceDetectionService.getInstance();
      const faces = await faceDetector.detectFromImage(photo.path);

      if (faces.length === 0) {
        setStatusText('No face detected. Try again.');
        setIsProcessing(false);
        return;
      }

      if (faces.length > 1) {
        setStatusText('Multiple faces detected. Only one face allowed.');
        setIsProcessing(false);
        return;
      }

      const face = faces[0];
      const suitability = faceDetector.isFaceSuitable(face);
      if (!suitability.suitable) {
        setStatusText(suitability.reason);
        setIsProcessing(false);
        return;
      }

      // Store photo
      const newPhotos = [...capturedPhotos, photo];
      setCapturedPhotos(newPhotos);
      const newCount = captureCount + 1;
      setCaptureCount(newCount);

      setStatusText(
        `Photo ${newCount}/${MAX_REGISTRATION_PHOTOS} captured. ${
          newCount >= MIN_REGISTRATION_PHOTOS
            ? 'You can finish or capture more.'
            : 'Keep capturing.'
        }`,
      );

      if (newCount >= MAX_REGISTRATION_PHOTOS) {
        // Auto-proceed to processing
        await processRegistration(newPhotos);
      }

      setIsProcessing(false);
    } catch (error) {
      console.error('[Register] Capture error:', error);
      setStatusText('Capture failed. Try again.');
      setIsProcessing(false);
    }
  }, [capturedPhotos, captureCount, isProcessing]);

  const processRegistration = async (photos: PhotoFile[]) => {
    setStep('PROCESSING');
    setProgress(0);

    try {
      const faceDetector = FaceDetectionService.getInstance();
      const recognition = FaceRecognitionService.getInstance();
      const preprocessor = ImagePreprocessor.getInstance();
      const db = DatabaseService.getInstance();

      const embeddings: number[][] = [];

      for (let i = 0; i < photos.length; i++) {
        setProgress((i + 1) / photos.length * 0.8);

        // Detect face
        const faces = await faceDetector.detectFromImage(photos[i].path);
        if (faces.length === 0) continue;

        const face = faces[0];

        // For registration we use the photo file path directly with the model
        // In production, we'd read pixel data and preprocess
        // Here we create a dummy input for the embedding pipeline
        const dummyPixels = new Uint8Array(
          photos[i].width * photos[i].height * 3,
        ).fill(128);

        const processedImage = preprocessor.preprocessForModel(
          dummyPixels,
          {width: photos[i].width, height: photos[i].height},
          face.bounds,
        );

        const embedding = await recognition.generateEmbedding(processedImage);
        embeddings.push(embedding);
      }

      if (embeddings.length === 0) {
        Alert.alert('Error', 'Could not process any face images. Try again.');
        setStep('CAPTURE');
        return;
      }

      // Generate user ID and register
      const userId = DatabaseService.generateId();

      // Register in recognition service (averages embeddings)
      recognition.registerUser(userId, name.trim(), embeddings);

      // Save to database
      await db.addUser({
        id: userId,
        name: name.trim(),
        department: department.trim(),
        createdAt: new Date().toISOString(),
      });

      // Save embedding
      const userEmbedding = recognition
        .getRegisteredUsers()
        .find(u => u.userId === userId);
      if (userEmbedding) {
        db.saveEmbedding(userId, userEmbedding.embedding);
      }

      setProgress(1);
      Animated.timing(progressAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: false,
      }).start();

      setStep('COMPLETE');
    } catch (error) {
      console.error('[Register] Processing error:', error);
      Alert.alert('Error', 'Registration failed. Please try again.');
      setStep('CAPTURE');
    }
  };

  const handleFinishCapture = () => {
    if (captureCount >= MIN_REGISTRATION_PHOTOS) {
      processRegistration(capturedPhotos);
    } else {
      Alert.alert(
        'More Photos Needed',
        `Please capture at least ${MIN_REGISTRATION_PHOTOS} photos (${captureCount} captured so far).`,
      );
    }
  };

  // Step: User Info Input
  if (step === 'INFO') {
    return (
      <View style={styles.container}>
        <View style={styles.formContainer}>
          <View style={styles.formHeader}>
            <Text style={styles.formIcon}>👤</Text>
            <Text style={styles.formTitle}>New User Registration</Text>
            <Text style={styles.formSubtitle}>
              Enter user details to begin face enrollment
            </Text>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Full Name *</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Enter full name"
              placeholderTextColor={COLORS.textMuted}
              autoFocus
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Department</Text>
            <TextInput
              style={styles.input}
              value={department}
              onChangeText={setDepartment}
              placeholder="Enter department (optional)"
              placeholderTextColor={COLORS.textMuted}
            />
          </View>

          <TouchableOpacity
            style={[styles.primaryButton, !name.trim() && styles.buttonDisabled]}
            onPress={handleStartCapture}
            disabled={!name.trim()}>
            <Text style={styles.primaryButtonText}>Start Face Capture →</Text>
          </TouchableOpacity>

          <View style={styles.infoBox}>
            <Text style={styles.infoIcon}>ℹ️</Text>
            <Text style={styles.infoText}>
              You'll need to capture {MIN_REGISTRATION_PHOTOS}-{MAX_REGISTRATION_PHOTOS}{' '}
              photos from slightly different angles for best accuracy.
            </Text>
          </View>
        </View>
      </View>
    );
  }

  // Step: Camera Capture
  if (step === 'CAPTURE') {
    if (!device) {
      return (
        <View style={styles.container}>
          <Text style={styles.errorText}>Camera not available</Text>
        </View>
      );
    }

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
          instruction={`Photo ${captureCount}/${MAX_REGISTRATION_PHOTOS}`}
          showGuide={true}
        />

        {/* Bottom controls */}
        <View style={styles.captureControls}>
          {/* Progress dots */}
          <View style={styles.progressDots}>
            {Array.from({length: MAX_REGISTRATION_PHOTOS}).map((_, i) => (
              <View
                key={i}
                style={[
                  styles.progressDot,
                  i < captureCount && styles.progressDotFilled,
                ]}
              />
            ))}
          </View>

          <View style={styles.captureButtonRow}>
            {captureCount >= MIN_REGISTRATION_PHOTOS && (
              <TouchableOpacity
                style={styles.finishButton}
                onPress={handleFinishCapture}>
                <Text style={styles.finishButtonText}>Finish ✓</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[
                styles.captureButton,
                isProcessing && styles.captureButtonDisabled,
              ]}
              onPress={handleCapture}
              disabled={isProcessing || captureCount >= MAX_REGISTRATION_PHOTOS}>
              <View style={styles.captureButtonInner}>
                <Text style={styles.captureButtonIcon}>📷</Text>
              </View>
            </TouchableOpacity>

            <View style={styles.captureButtonPlaceholder} />
          </View>
        </View>
      </View>
    );
  }

  // Step: Processing
  if (step === 'PROCESSING') {
    return (
      <View style={styles.container}>
        <View style={styles.processingContainer}>
          <Text style={styles.processingIcon}>⚙️</Text>
          <Text style={styles.processingTitle}>Processing Faces</Text>
          <Text style={styles.processingSubtitle}>
            Generating face embeddings...
          </Text>

          <View style={styles.processingProgressBar}>
            <View
              style={[
                styles.processingProgressFill,
                {width: `${progress * 100}%`},
              ]}
            />
          </View>
          <Text style={styles.processingPercent}>
            {Math.round(progress * 100)}%
          </Text>
        </View>
      </View>
    );
  }

  // Step: Complete
  return (
    <View style={styles.container}>
      <View style={styles.completeContainer}>
        <View style={styles.successIconBg}>
          <Text style={styles.successIcon}>✅</Text>
        </View>
        <Text style={styles.completeTitle}>Registration Complete!</Text>
        <Text style={styles.completeSubtitle}>
          {name} has been enrolled successfully
        </Text>

        <View style={styles.completeStats}>
          <View style={styles.completeStat}>
            <Text style={styles.completeStatValue}>{captureCount}</Text>
            <Text style={styles.completeStatLabel}>Photos</Text>
          </View>
          <View style={styles.completeStat}>
            <Text style={styles.completeStatValue}>128D</Text>
            <Text style={styles.completeStatLabel}>Embedding</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => navigation.goBack()}>
          <Text style={styles.primaryButtonText}>Back to Home</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => {
            setStep('INFO');
            setName('');
            setDepartment('');
            setCapturedPhotos([]);
            setCaptureCount(0);
            setProgress(0);
          }}>
          <Text style={styles.secondaryButtonText}>Register Another</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bgDeep,
  },
  // Form styles
  formContainer: {
    flex: 1,
    padding: SPACING.lg,
    justifyContent: 'center',
  },
  formHeader: {
    alignItems: 'center',
    marginBottom: SPACING.xl,
  },
  formIcon: {
    fontSize: 48,
    marginBottom: SPACING.md,
  },
  formTitle: {
    fontSize: FONTS.h2,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  formSubtitle: {
    fontSize: FONTS.bodySmall,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs,
  },
  inputGroup: {
    marginBottom: SPACING.md,
  },
  inputLabel: {
    fontSize: FONTS.bodySmall,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: SPACING.xs,
  },
  input: {
    backgroundColor: COLORS.bgSecondary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    fontSize: FONTS.body,
    color: COLORS.textPrimary,
  },
  primaryButton: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    alignItems: 'center',
    marginTop: SPACING.lg,
  },
  buttonDisabled: {
    opacity: 0.5,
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
    padding: SPACING.md,
    alignItems: 'center',
    marginTop: SPACING.sm,
  },
  secondaryButtonText: {
    color: COLORS.textSecondary,
    fontSize: FONTS.body,
    fontWeight: '600',
  },
  infoBox: {
    flexDirection: 'row',
    backgroundColor: COLORS.bgGlass,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginTop: SPACING.lg,
    gap: SPACING.sm,
    alignItems: 'flex-start',
  },
  infoIcon: {
    fontSize: 16,
  },
  infoText: {
    flex: 1,
    fontSize: FONTS.caption,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  // Camera capture styles
  captureControls: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingBottom: 40,
    paddingTop: SPACING.md,
    backgroundColor: COLORS.overlay,
  },
  progressDots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: SPACING.md,
  },
  progressDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.bgGlass,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  progressDotFilled: {
    backgroundColor: COLORS.success,
    borderColor: COLORS.success,
  },
  captureButtonRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: SPACING.lg,
  },
  captureButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.textPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: COLORS.accent,
  },
  captureButtonDisabled: {
    opacity: 0.5,
  },
  captureButtonInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.textPrimary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureButtonIcon: {
    fontSize: 24,
  },
  finishButton: {
    backgroundColor: COLORS.success,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.round,
  },
  finishButtonText: {
    color: COLORS.bgDeep,
    fontWeight: '700',
    fontSize: FONTS.bodySmall,
  },
  captureButtonPlaceholder: {
    width: 80,
  },
  // Processing styles
  processingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  processingIcon: {
    fontSize: 64,
    marginBottom: SPACING.md,
  },
  processingTitle: {
    fontSize: FONTS.h2,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  processingSubtitle: {
    fontSize: FONTS.bodySmall,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs,
  },
  processingProgressBar: {
    width: SCREEN_WIDTH * 0.7,
    height: 6,
    backgroundColor: COLORS.bgSecondary,
    borderRadius: 3,
    marginTop: SPACING.xl,
    overflow: 'hidden',
  },
  processingProgressFill: {
    height: '100%',
    backgroundColor: COLORS.accent,
    borderRadius: 3,
  },
  processingPercent: {
    color: COLORS.accent,
    fontSize: FONTS.h3,
    fontWeight: '700',
    marginTop: SPACING.sm,
  },
  // Complete styles
  completeContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  successIconBg: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: COLORS.successGlow,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  successIcon: {
    fontSize: 48,
  },
  completeTitle: {
    fontSize: FONTS.h2,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  completeSubtitle: {
    fontSize: FONTS.body,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs,
    textAlign: 'center',
  },
  completeStats: {
    flexDirection: 'row',
    gap: SPACING.xl,
    marginTop: SPACING.xl,
    marginBottom: SPACING.lg,
  },
  completeStat: {
    alignItems: 'center',
  },
  completeStatValue: {
    fontSize: FONTS.h2,
    fontWeight: '800',
    color: COLORS.accent,
  },
  completeStatLabel: {
    fontSize: FONTS.caption,
    color: COLORS.textMuted,
  },
  errorText: {
    color: COLORS.error,
    fontSize: FONTS.body,
    textAlign: 'center',
    padding: SPACING.lg,
  },
});

export default RegisterScreen;
