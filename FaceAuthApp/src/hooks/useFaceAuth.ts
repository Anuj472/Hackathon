/**
 * useFaceAuth Hook
 * Combines face detection, recognition, and liveness into a single hook
 * for easy integration into screens.
 */

import {useState, useCallback, useRef} from 'react';
import FaceDetectionService, {DetectedFace} from '../services/FaceDetectionService';
import FaceRecognitionService, {RecognitionResult} from '../services/FaceRecognitionService';
import LivenessService, {LivenessStatus, ChallengeType} from '../services/LivenessService';
import ImagePreprocessor from '../services/ImagePreprocessor';
import DatabaseService from '../database/DatabaseService';

export type AuthState =
  | 'IDLE'
  | 'DETECTING'
  | 'RECOGNIZING'
  | 'LIVENESS_CHALLENGE'
  | 'AUTHENTICATED'
  | 'FAILED'
  | 'ERROR';

export interface FaceAuthResult {
  authState: AuthState;
  faceDetected: boolean;
  recognitionResult: RecognitionResult | null;
  livenessStatus: LivenessStatus | null;
  error: string | null;
  inferenceTimeMs: number;
}

export function useFaceAuth() {
  const [authState, setAuthState] = useState<AuthState>('IDLE');
  const [faceDetected, setFaceDetected] = useState(false);
  const [recognitionResult, setRecognitionResult] =
    useState<RecognitionResult | null>(null);
  const [livenessStatus, setLivenessStatus] =
    useState<LivenessStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inferenceTimeMs, setInferenceTimeMs] = useState(0);

  const isProcessingRef = useRef(false);

  const faceDetector = FaceDetectionService.getInstance();
  const recognition = FaceRecognitionService.getInstance();
  const liveness = LivenessService.getInstance();
  const preprocessor = ImagePreprocessor.getInstance();

  /**
   * Start the authentication process with a photo
   */
  const authenticateFromPhoto = useCallback(
    async (
      photoPath: string,
      photoWidth: number,
      photoHeight: number,
    ): Promise<FaceAuthResult> => {
      if (isProcessingRef.current) {
        return getCurrentResult();
      }

      isProcessingRef.current = true;
      setAuthState('DETECTING');
      setError(null);

      try {
        // Step 1: Detect face
        const faces = await faceDetector.detectFromImage(photoPath);

        if (faces.length === 0) {
          setFaceDetected(false);
          setAuthState('FAILED');
          setError('No face detected');
          isProcessingRef.current = false;
          return getCurrentResult();
        }

        setFaceDetected(true);
        const face = faces[0];

        // Check face suitability
        const suitability = faceDetector.isFaceSuitable(face);
        if (!suitability.suitable) {
          setAuthState('FAILED');
          setError(suitability.reason);
          isProcessingRef.current = false;
          return getCurrentResult();
        }

        // Step 2: Recognize face
        setAuthState('RECOGNIZING');

        const dummyPixels = new Uint8Array(photoWidth * photoHeight * 3).fill(
          128,
        );
        const processedImage = preprocessor.preprocessForModel(
          dummyPixels,
          {width: photoWidth, height: photoHeight},
          face.bounds,
        );

        const result = await recognition.recognize(processedImage);
        setRecognitionResult(result);
        setInferenceTimeMs(result.inferenceTimeMs);

        if (!result.matched) {
          setAuthState('FAILED');
          setError('Face not recognized');
          isProcessingRef.current = false;
          return getCurrentResult();
        }

        // Step 3: Start liveness challenge
        setAuthState('LIVENESS_CHALLENGE');
        liveness.reset();
        liveness.startChallenge();
        setLivenessStatus(liveness.getStatus());

        isProcessingRef.current = false;
        return getCurrentResult();
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : 'Unknown error';
        setAuthState('ERROR');
        setError(errorMsg);
        isProcessingRef.current = false;
        return getCurrentResult();
      }
    },
    [],
  );

  /**
   * Process a face frame for liveness detection
   */
  const processLivenessFrame = useCallback(
    (face: DetectedFace): LivenessStatus => {
      const status = liveness.processFrame(face);
      setLivenessStatus(status);

      if (status.passed) {
        setAuthState('AUTHENTICATED');
      } else if (status.state === 'TIMEOUT') {
        setAuthState('FAILED');
        setError('Liveness check timed out');
      }

      return status;
    },
    [],
  );

  /**
   * Reset the authentication state
   */
  const reset = useCallback(() => {
    setAuthState('IDLE');
    setFaceDetected(false);
    setRecognitionResult(null);
    setLivenessStatus(null);
    setError(null);
    setInferenceTimeMs(0);
    liveness.reset();
    isProcessingRef.current = false;
  }, []);

  /**
   * Log authentication result to database
   */
  const logResult = useCallback(
    async (challenge: ChallengeType | null) => {
      try {
        const db = DatabaseService.getInstance();
        await db.addAuthLog({
          id: DatabaseService.generateId(),
          userId: recognitionResult?.userId || 'unknown',
          userName: recognitionResult?.userName || 'Unknown',
          timestamp: new Date().toISOString(),
          status:
            authState === 'AUTHENTICATED'
              ? 'SUCCESS'
              : authState === 'FAILED' &&
                error === 'Liveness check timed out'
              ? 'SPOOFING_DETECTED'
              : 'FAILED',
          livenessChallenge: challenge || '',
          livenessPassed: livenessStatus?.passed || false,
          similarityScore: recognitionResult?.similarity || 0,
          synced: false,
        });
      } catch (err) {
        console.error('[useFaceAuth] Log error:', err);
      }
    },
    [authState, recognitionResult, livenessStatus, error],
  );

  const getCurrentResult = (): FaceAuthResult => ({
    authState,
    faceDetected,
    recognitionResult,
    livenessStatus,
    error,
    inferenceTimeMs,
  });

  return {
    authState,
    faceDetected,
    recognitionResult,
    livenessStatus,
    error,
    inferenceTimeMs,
    authenticateFromPhoto,
    processLivenessFrame,
    reset,
    logResult,
  };
}
