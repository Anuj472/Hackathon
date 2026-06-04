import LivenessService, {ChallengeType, LivenessStatus} from '../services/LivenessService';
import {DetectedFace} from '../services/FaceDetectionService';

// Helper to create a base mock face
const createMockFace = (custom: Partial<DetectedFace> = {}): DetectedFace => ({
  bounds: {x: 0, y: 0, width: 100, height: 100},
  landmarks: {},
  classifications: {
    leftEyeOpenProbability: 1.0,
    rightEyeOpenProbability: 1.0,
    smilingProbability: 0.0,
  },
  headPose: {
    yaw: 0,
    pitch: 0,
    roll: 0,
  },
  ...custom,
});

describe('LivenessService State Machine', () => {
  let liveness: LivenessService;

  beforeEach(() => {
    liveness = LivenessService.getInstance();
    liveness.reset();
  });

  describe('Initialization and resets', () => {
    it('should initialize to IDLE state', () => {
      const status = liveness.getStatus();
      expect(status.state).toBe('IDLE');
      expect(status.challenge).toBeNull();
      expect(status.passed).toBe(false);
    });

    it('should transition to CHALLENGE_ISSUED upon start', () => {
      const challenge = liveness.startChallenge('BLINK');
      expect(challenge).toBe('BLINK');

      const status = liveness.getStatus();
      expect(status.state).toBe('CHALLENGE_ISSUED');
      expect(status.challenge).toBe('BLINK');
      expect(status.passed).toBe(false);
    });
  });

  describe('Blink Challenge', () => {
    beforeEach(() => {
      liveness.startChallenge('BLINK');
    });

    it('should pass on blink sequence: open -> close -> open', () => {
      // 1. Send open eyes frame (baseline)
      let face = createMockFace({
        classifications: {
          leftEyeOpenProbability: 0.9,
          rightEyeOpenProbability: 0.9,
          smilingProbability: 0.0,
        },
      });
      let status = liveness.processFrame(face);
      expect(status.state).toBe('CHALLENGE_IN_PROGRESS');
      expect(status.passed).toBe(false);

      // 2. Send closed eyes frame (probability < 0.3)
      face = createMockFace({
        classifications: {
          leftEyeOpenProbability: 0.1,
          rightEyeOpenProbability: 0.15,
          smilingProbability: 0.0,
        },
      });
      status = liveness.processFrame(face);
      expect(status.passed).toBe(false);

      // 3. Re-open eyes (probability > 0.7)
      face = createMockFace({
        classifications: {
          leftEyeOpenProbability: 0.85,
          rightEyeOpenProbability: 0.85,
          smilingProbability: 0.0,
        },
      });
      status = liveness.processFrame(face);
      expect(status.state).toBe('CHALLENGE_PASSED');
      expect(status.passed).toBe(true);
    });
  });

  describe('Smile Challenge', () => {
    beforeEach(() => {
      liveness.startChallenge('SMILE');
    });

    it('should pass on smile sequence: neutral -> smiling', () => {
      // 1. Send neutral frame (smile probability < 0.3)
      let face = createMockFace({
        classifications: {
          leftEyeOpenProbability: 1.0,
          rightEyeOpenProbability: 1.0,
          smilingProbability: 0.1,
        },
      });
      let status = liveness.processFrame(face);
      expect(status.passed).toBe(false);

      // 2. Send smiling frame (smile probability > 0.7)
      face = createMockFace({
        classifications: {
          leftEyeOpenProbability: 1.0,
          rightEyeOpenProbability: 1.0,
          smilingProbability: 0.85,
        },
      });
      status = liveness.processFrame(face);
      expect(status.state).toBe('CHALLENGE_PASSED');
      expect(status.passed).toBe(true);
    });
  });

  describe('Head Turn Challenges', () => {
    it('should pass left turn challenge when yaw exceeds positive threshold', () => {
      liveness.startChallenge('HEAD_TURN_LEFT');

      // Yaw angle <= threshold (15)
      let face = createMockFace({headPose: {yaw: 5, pitch: 0, roll: 0}});
      let status = liveness.processFrame(face);
      expect(status.passed).toBe(false);

      // Yaw angle > threshold (15)
      face = createMockFace({headPose: {yaw: 20, pitch: 0, roll: 0}});
      status = liveness.processFrame(face);
      expect(status.state).toBe('CHALLENGE_PASSED');
      expect(status.passed).toBe(true);
    });

    it('should pass right turn challenge when yaw exceeds negative threshold', () => {
      liveness.startChallenge('HEAD_TURN_RIGHT');

      // Yaw angle >= negative threshold (-15)
      let face = createMockFace({headPose: {yaw: -5, pitch: 0, roll: 0}});
      let status = liveness.processFrame(face);
      expect(status.passed).toBe(false);

      // Yaw angle < negative threshold (-15)
      face = createMockFace({headPose: {yaw: -22, pitch: 0, roll: 0}});
      status = liveness.processFrame(face);
      expect(status.state).toBe('CHALLENGE_PASSED');
      expect(status.passed).toBe(true);
    });
  });

  describe('Timeouts', () => {
    it('should fail with TIMEOUT state when limit is exceeded', () => {
      // Spy on Date.now to control elapsed time
      const originalNow = Date.now;
      let mockTime = 1780000000000;
      global.Date.now = () => mockTime;

      liveness.startChallenge('BLINK');

      // Start frame processing
      const face = createMockFace();
      let status = liveness.processFrame(face);
      expect(status.state).toBe('CHALLENGE_IN_PROGRESS');

      // Advance mock clock by 11 seconds (limit is 10)
      mockTime += 11000;

      status = liveness.processFrame(face);
      expect(status.state).toBe('TIMEOUT');
      expect(status.passed).toBe(false);

      // Restore Date.now
      global.Date.now = originalNow;
    });
  });
});
