/**
 * Application constants for Face Authentication System
 */

// Face Recognition Thresholds
export const FACE_MATCH_THRESHOLD = 0.6; // Cosine similarity threshold for match
export const FACE_MATCH_HIGH_CONFIDENCE = 0.8;

// Liveness Detection Thresholds
export const BLINK_THRESHOLD_CLOSED = 0.3; // Eye open probability below = closed
export const BLINK_THRESHOLD_OPEN = 0.7; // Eye open probability above = open
export const SMILE_THRESHOLD_LOW = 0.3;
export const SMILE_THRESHOLD_HIGH = 0.7;
export const HEAD_TURN_ANGLE_THRESHOLD = 15; // Degrees of yaw for head turn
export const LIVENESS_TIMEOUT_MS = 10000; // 10 seconds per challenge

// Model Configuration
export const MODEL_INPUT_SIZE = 112; // MobileFaceNet expects 112x112
export const EMBEDDING_SIZE = 128; // 128-dimensional embedding vector
export const MODEL_FILENAME = 'mobilefacenet.tflite';

// Camera Configuration
export const FRAME_PROCESS_INTERVAL = 3; // Process every 3rd frame
export const CAMERA_FPS = 30;

// Registration
export const MIN_REGISTRATION_PHOTOS = 3;
export const MAX_REGISTRATION_PHOTOS = 5;

// Sync Configuration
export const SYNC_BATCH_SIZE = 50;
export const SYNC_RETRY_DELAY_MS = 5000;
export const SYNC_MAX_RETRIES = 3;
export const SYNC_API_ENDPOINT = 'https://api.example.com/sync'; // Mock endpoint

// Database
export const DB_NAME = 'FaceAuthDB.db';

// UI Colors (Premium Dark Theme)
export const COLORS = {
  // Primary palette
  primary: '#6C63FF',
  primaryLight: '#8B83FF',
  primaryDark: '#4A42DB',
  
  // Accent
  accent: '#00D9FF',
  accentGlow: 'rgba(0, 217, 255, 0.3)',
  
  // Success / Error / Warning
  success: '#00E676',
  successGlow: 'rgba(0, 230, 118, 0.3)',
  error: '#FF5252',
  errorGlow: 'rgba(255, 82, 82, 0.3)',
  warning: '#FFD740',
  warningGlow: 'rgba(255, 215, 64, 0.3)',
  
  // Background layers (dark glassmorphism)
  bgDeep: '#0A0E1A',
  bgPrimary: '#111827',
  bgSecondary: '#1E293B',
  bgCard: 'rgba(30, 41, 59, 0.8)',
  bgGlass: 'rgba(255, 255, 255, 0.05)',
  bgGlassStrong: 'rgba(255, 255, 255, 0.1)',
  
  // Text
  textPrimary: '#F1F5F9',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  
  // Borders
  border: 'rgba(255, 255, 255, 0.1)',
  borderActive: 'rgba(108, 99, 255, 0.5)',
  
  // Overlays
  overlay: 'rgba(0, 0, 0, 0.7)',
  overlayLight: 'rgba(0, 0, 0, 0.4)',
} as const;

// Font sizes
export const FONTS = {
  h1: 32,
  h2: 24,
  h3: 20,
  h4: 18,
  body: 16,
  bodySmall: 14,
  caption: 12,
  tiny: 10,
} as const;

// Spacing
export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

// Border Radius
export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  round: 999,
} as const;
