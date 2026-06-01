/**
 * FaceDetectionService
 * Wraps @react-native-ml-kit/face-detection for real-time face detection
 * with landmarks, classification (blink/smile), and head pose estimation.
 */

import FaceDetection, {
  FaceDetectorContourMode,
  FaceDetectorLandmarkMode,
  FaceDetectorClassificationMode,
  FaceDetectorPerformanceMode,
  Face,
} from '@react-native-ml-kit/face-detection';

export interface DetectedFace {
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  landmarks: {
    leftEye?: {x: number; y: number};
    rightEye?: {x: number; y: number};
    nose?: {x: number; y: number};
    leftMouth?: {x: number; y: number};
    rightMouth?: {x: number; y: number};
    bottomMouth?: {x: number; y: number};
  };
  classifications: {
    leftEyeOpenProbability: number;
    rightEyeOpenProbability: number;
    smilingProbability: number;
  };
  headPose: {
    yaw: number; // Left-right rotation
    pitch: number; // Up-down rotation
    roll: number; // Tilt
  };
  trackingId?: number;
}

class FaceDetectionService {
  private static instance: FaceDetectionService;
  private isInitialized = false;

  static getInstance(): FaceDetectionService {
    if (!FaceDetectionService.instance) {
      FaceDetectionService.instance = new FaceDetectionService();
    }
    return FaceDetectionService.instance;
  }

  /**
   * Initialize the face detector with optimal settings
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) return;
    this.isInitialized = true;
    console.log('[FaceDetection] Service initialized');
  }

  /**
   * Detect faces in an image (from file path)
   */
  async detectFromImage(imagePath: string): Promise<DetectedFace[]> {
    try {
      const result = await FaceDetection.detect(imagePath, {
        performanceMode: FaceDetectorPerformanceMode.FAST,
        landmarkMode: FaceDetectorLandmarkMode.ALL,
        classificationMode: FaceDetectorClassificationMode.ALL,
        contourMode: FaceDetectorContourMode.NONE, // Skip contours for speed
        minFaceSize: 0.15,
        isTrackingEnabled: true,
      });

      return result.map(this.mapFace);
    } catch (error) {
      console.error('[FaceDetection] Detection error:', error);
      return [];
    }
  }

  /**
   * Map ML Kit Face to our DetectedFace interface
   */
  private mapFace(face: Face): DetectedFace {
    return {
      bounds: {
        x: face.frame.left,
        y: face.frame.top,
        width: face.frame.width,
        height: face.frame.height,
      },
      landmarks: {
        leftEye: face.landmarks.leftEye
          ? {x: face.landmarks.leftEye.x, y: face.landmarks.leftEye.y}
          : undefined,
        rightEye: face.landmarks.rightEye
          ? {x: face.landmarks.rightEye.x, y: face.landmarks.rightEye.y}
          : undefined,
        nose: face.landmarks.noseBase
          ? {x: face.landmarks.noseBase.x, y: face.landmarks.noseBase.y}
          : undefined,
        leftMouth: face.landmarks.leftMouth
          ? {x: face.landmarks.leftMouth.x, y: face.landmarks.leftMouth.y}
          : undefined,
        rightMouth: face.landmarks.rightMouth
          ? {x: face.landmarks.rightMouth.x, y: face.landmarks.rightMouth.y}
          : undefined,
        bottomMouth: face.landmarks.bottomMouth
          ? {x: face.landmarks.bottomMouth.x, y: face.landmarks.bottomMouth.y}
          : undefined,
      },
      classifications: {
        leftEyeOpenProbability: face.leftEyeOpenProbability ?? 1.0,
        rightEyeOpenProbability: face.rightEyeOpenProbability ?? 1.0,
        smilingProbability: face.smilingProbability ?? 0.0,
      },
      headPose: {
        yaw: face.yaw ?? 0,
        pitch: face.pitch ?? 0,
        roll: face.roll ?? 0,
      },
      trackingId: face.trackingId,
    };
  }

  /**
   * Check if a detected face is suitable for recognition
   * (properly oriented, sufficient size, not too tilted)
   */
  isFaceSuitable(face: DetectedFace): {suitable: boolean; reason: string} {
    // Check face size (minimum 80px on shortest side)
    if (face.bounds.width < 80 || face.bounds.height < 80) {
      return {suitable: false, reason: 'Move closer to the camera'};
    }

    // Check head orientation (not too tilted)
    if (Math.abs(face.headPose.yaw) > 30) {
      return {suitable: false, reason: 'Face the camera directly'};
    }
    if (Math.abs(face.headPose.pitch) > 20) {
      return {suitable: false, reason: 'Keep your head level'};
    }
    if (Math.abs(face.headPose.roll) > 20) {
      return {suitable: false, reason: 'Keep your head straight'};
    }

    return {suitable: true, reason: 'Face detected'};
  }
}

export default FaceDetectionService;
