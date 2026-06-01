/**
 * LivenessService
 * Implements anti-spoofing liveness detection using a state machine approach.
 * 
 * Challenges:
 * 1. BLINK - Detect eye close → open transition
 * 2. SMILE - Detect smile transition
 * 3. HEAD_TURN - Detect significant yaw rotation
 *
 * Uses ML Kit face classification data (eye open probability, smile probability, head euler angles)
 */

import {DetectedFace} from './FaceDetectionService';
import {
  BLINK_THRESHOLD_CLOSED,
  BLINK_THRESHOLD_OPEN,
  SMILE_THRESHOLD_LOW,
  SMILE_THRESHOLD_HIGH,
  HEAD_TURN_ANGLE_THRESHOLD,
  LIVENESS_TIMEOUT_MS,
} from '../utils/constants';

export type ChallengeType = 'BLINK' | 'SMILE' | 'HEAD_TURN_LEFT' | 'HEAD_TURN_RIGHT';

export type LivenessState =
  | 'IDLE'
  | 'WAITING_FOR_FACE'
  | 'FACE_DETECTED'
  | 'CHALLENGE_ISSUED'
  | 'CHALLENGE_IN_PROGRESS'
  | 'CHALLENGE_PASSED'
  | 'CHALLENGE_FAILED'
  | 'TIMEOUT';

export interface LivenessStatus {
  state: LivenessState;
  challenge: ChallengeType | null;
  instruction: string;
  progress: number; // 0-1
  passed: boolean;
  timeRemainingMs: number;
}

// Challenge descriptions for UI
const CHALLENGE_INSTRUCTIONS: Record<ChallengeType, string> = {
  BLINK: 'Please blink your eyes',
  SMILE: 'Please smile',
  HEAD_TURN_LEFT: 'Please turn your head left',
  HEAD_TURN_RIGHT: 'Please turn your head right',
};

const CHALLENGE_ICONS: Record<ChallengeType, string> = {
  BLINK: '👁️',
  SMILE: '😊',
  HEAD_TURN_LEFT: '⬅️',
  HEAD_TURN_RIGHT: '➡️',
};

class LivenessService {
  private static instance: LivenessService;

  private state: LivenessState = 'IDLE';
  private currentChallenge: ChallengeType | null = null;
  private challengeStartTime: number = 0;
  private passed = false;

  // Blink detection state
  private eyesClosed = false;

  // Smile detection state
  private wasNotSmiling = true;

  // Head turn detection state
  private initialYaw: number | null = null;

  static getInstance(): LivenessService {
    if (!LivenessService.instance) {
      LivenessService.instance = new LivenessService();
    }
    return LivenessService.instance;
  }

  /**
   * Start a new liveness challenge (random selection)
   */
  startChallenge(specificChallenge?: ChallengeType): ChallengeType {
    const challenges: ChallengeType[] = [
      'BLINK',
      'SMILE',
      'HEAD_TURN_LEFT',
      'HEAD_TURN_RIGHT',
    ];

    this.currentChallenge =
      specificChallenge ||
      challenges[Math.floor(Math.random() * challenges.length)];

    this.state = 'CHALLENGE_ISSUED';
    this.challengeStartTime = Date.now();
    this.passed = false;

    // Reset detection states
    this.eyesClosed = false;
    this.wasNotSmiling = true;
    this.initialYaw = null;

    console.log(
      `[Liveness] Challenge started: ${this.currentChallenge}`,
    );

    return this.currentChallenge;
  }

  /**
   * Process a face detection frame and check liveness challenge progress
   */
  processFrame(face: DetectedFace): LivenessStatus {
    // Check timeout
    const elapsed = Date.now() - this.challengeStartTime;
    if (elapsed > LIVENESS_TIMEOUT_MS && this.state !== 'CHALLENGE_PASSED') {
      this.state = 'TIMEOUT';
      return this.getStatus();
    }

    if (
      this.state !== 'CHALLENGE_ISSUED' &&
      this.state !== 'CHALLENGE_IN_PROGRESS'
    ) {
      return this.getStatus();
    }

    this.state = 'CHALLENGE_IN_PROGRESS';

    switch (this.currentChallenge) {
      case 'BLINK':
        this.checkBlink(face);
        break;
      case 'SMILE':
        this.checkSmile(face);
        break;
      case 'HEAD_TURN_LEFT':
        this.checkHeadTurn(face, 'left');
        break;
      case 'HEAD_TURN_RIGHT':
        this.checkHeadTurn(face, 'right');
        break;
    }

    return this.getStatus();
  }

  /**
   * Blink detection: eyes close → eyes open transition
   */
  private checkBlink(face: DetectedFace): void {
    const leftEye = face.classifications.leftEyeOpenProbability;
    const rightEye = face.classifications.rightEyeOpenProbability;
    const avgEyeOpen = (leftEye + rightEye) / 2;

    if (!this.eyesClosed && avgEyeOpen < BLINK_THRESHOLD_CLOSED) {
      // Eyes just closed
      this.eyesClosed = true;
      console.log('[Liveness] Blink: Eyes closed detected');
    } else if (this.eyesClosed && avgEyeOpen > BLINK_THRESHOLD_OPEN) {
      // Eyes reopened after being closed = blink detected!
      this.passed = true;
      this.state = 'CHALLENGE_PASSED';
      console.log('[Liveness] Blink: PASSED ✓');
    }
  }

  /**
   * Smile detection: not smiling → smiling transition
   */
  private checkSmile(face: DetectedFace): void {
    const smileProb = face.classifications.smilingProbability;

    if (this.wasNotSmiling && smileProb < SMILE_THRESHOLD_LOW) {
      // Confirmed not smiling (baseline)
      this.wasNotSmiling = true;
    }

    if (this.wasNotSmiling && smileProb > SMILE_THRESHOLD_HIGH) {
      // Transition from not-smiling to smiling detected!
      this.passed = true;
      this.state = 'CHALLENGE_PASSED';
      console.log('[Liveness] Smile: PASSED ✓');
    }
  }

  /**
   * Head turn detection: detect significant yaw rotation
   */
  private checkHeadTurn(
    face: DetectedFace,
    direction: 'left' | 'right',
  ): void {
    const yaw = face.headPose.yaw;

    // Record initial position
    if (this.initialYaw === null) {
      this.initialYaw = yaw;
    }

    if (direction === 'left') {
      // Left turn = positive yaw increase (or negative, depends on convention)
      // ML Kit: positive yaw = face turned to subject's left
      if (yaw > HEAD_TURN_ANGLE_THRESHOLD) {
        this.passed = true;
        this.state = 'CHALLENGE_PASSED';
        console.log('[Liveness] Head turn left: PASSED ✓');
      }
    } else {
      // Right turn = negative yaw
      if (yaw < -HEAD_TURN_ANGLE_THRESHOLD) {
        this.passed = true;
        this.state = 'CHALLENGE_PASSED';
        console.log('[Liveness] Head turn right: PASSED ✓');
      }
    }
  }

  /**
   * Get current liveness status
   */
  getStatus(): LivenessStatus {
    const elapsed = Date.now() - this.challengeStartTime;
    const timeRemaining = Math.max(0, LIVENESS_TIMEOUT_MS - elapsed);

    let instruction = '';
    let progress = 0;

    switch (this.state) {
      case 'IDLE':
        instruction = 'Ready for liveness check';
        break;
      case 'WAITING_FOR_FACE':
        instruction = 'Position your face in the frame';
        break;
      case 'FACE_DETECTED':
        instruction = 'Face detected, starting challenge...';
        break;
      case 'CHALLENGE_ISSUED':
      case 'CHALLENGE_IN_PROGRESS':
        instruction = this.currentChallenge
          ? CHALLENGE_INSTRUCTIONS[this.currentChallenge]
          : '';
        progress = Math.min(1, elapsed / LIVENESS_TIMEOUT_MS);
        break;
      case 'CHALLENGE_PASSED':
        instruction = 'Liveness verified! ✓';
        progress = 1;
        break;
      case 'CHALLENGE_FAILED':
        instruction = 'Liveness check failed. Try again.';
        break;
      case 'TIMEOUT':
        instruction = 'Time expired. Please try again.';
        progress = 1;
        break;
    }

    return {
      state: this.state,
      challenge: this.currentChallenge,
      instruction,
      progress,
      passed: this.passed,
      timeRemainingMs: timeRemaining,
    };
  }

  /**
   * Get the icon for the current challenge
   */
  getChallengeIcon(): string {
    if (!this.currentChallenge) return '🔒';
    return CHALLENGE_ICONS[this.currentChallenge];
  }

  /**
   * Reset the service to idle state
   */
  reset(): void {
    this.state = 'IDLE';
    this.currentChallenge = null;
    this.challengeStartTime = 0;
    this.passed = false;
    this.eyesClosed = false;
    this.wasNotSmiling = true;
    this.initialYaw = null;
  }

  /**
   * Check if the challenge has passed
   */
  hasPassed(): boolean {
    return this.passed;
  }

  /**
   * Check if the challenge has timed out
   */
  hasTimedOut(): boolean {
    return this.state === 'TIMEOUT';
  }
}

export default LivenessService;
