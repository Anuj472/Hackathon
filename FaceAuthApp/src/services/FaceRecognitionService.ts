/**
 * FaceRecognitionService
 * Handles face embedding generation using MobileFaceNet TFLite model
 * and embedding comparison for identity verification.
 */

import {loadTensorflowModel, TensorflowModel} from 'react-native-fast-tflite';
import {Image} from 'react-native';
import RNFS from 'react-native-fs';
import {
  MODEL_INPUT_SIZE,
  EMBEDDING_SIZE,
  FACE_MATCH_THRESHOLD,
} from '../utils/constants';
import {
  cosineSimilarity,
  l2Normalize,
  findBestMatch,
  averageEmbeddings,
} from '../utils/math';

export interface RecognitionResult {
  matched: boolean;
  userId: string | null;
  userName: string | null;
  similarity: number;
  embedding: number[];
  inferenceTimeMs: number;
}

export interface UserEmbedding {
  userId: string;
  userName: string;
  embedding: number[];
}

/**
 * Helper function to resolve the TFLite model path.
 * In development mode, Metro serves the asset over HTTP, which native C++ libraries like 
 * react-native-fast-tflite cannot resolve/load due to network sandbox/adb constraints.
 * We download the asset locally to the device cache/document directory using JS fetch/RNFS
 * first, and then load the local file.
 */
async function getModelPath(): Promise<any> {
  const asset = require('../../assets/models/mobilefacenet.tflite');
  try {
    const source = Image.resolveAssetSource(asset);
    if (source && source.uri) {
      if (source.uri.startsWith('http://') || source.uri.startsWith('https://')) {
        const tempPath = `${RNFS.DocumentDirectoryPath}/mobilefacenet.tflite`;
        console.log(`[FaceRecognition] Dev mode asset detected. Downloading model from ${source.uri} to ${tempPath}...`);
        
        // Use RNFS to download the file directly
        const downloadResult = await RNFS.downloadFile({
          fromUrl: source.uri,
          toFile: tempPath,
        }).promise;
        
        if (downloadResult.statusCode === 200) {
          console.log('[FaceRecognition] Model downloaded successfully to local path');
          return { url: `file://${tempPath}` };
        } else {
          console.warn(`[FaceRecognition] Download returned status code ${downloadResult.statusCode}, falling back to require`);
        }
      }
    }
  } catch (err) {
    console.error('[FaceRecognition] Error resolving/downloading model asset:', err);
  }
  return asset;
}

class FaceRecognitionService {
  private static instance: FaceRecognitionService;
  private model: TensorflowModel | null = null;
  private isLoading = false;
  private registeredUsers: UserEmbedding[] = [];

  static getInstance(): FaceRecognitionService {
    if (!FaceRecognitionService.instance) {
      FaceRecognitionService.instance = new FaceRecognitionService();
    }
    return FaceRecognitionService.instance;
  }

  async loadModel(): Promise<void> {
    if (this.model || this.isLoading) return;

    this.isLoading = true;
    try {
      console.log('[FaceRecognition] Loading MobileFaceNet model...');
      const modelPath = await getModelPath();
      console.log('[FaceRecognition] Resolved model path:', modelPath);
      
      // Use standard CPU delegate for thread safety and stability on Android
      this.model = await loadTensorflowModel(
        modelPath,
      );
      console.log('[FaceRecognition] Model loaded successfully');

      // Warm-up inference to initialize the interpreter
      await this.warmUp();
    } catch (error) {
      console.error('[FaceRecognition] Failed to load model:', error);
      throw error;
    } finally {
      this.isLoading = false;
    }
  }

  /**
   * Warm-up inference to reduce first-call latency
   */
  private async warmUp(): Promise<void> {
    if (!this.model) return;
    try {
      const dummyInput = new Float32Array(
        MODEL_INPUT_SIZE * MODEL_INPUT_SIZE * 3,
      ).fill(0);
      await this.model.run([dummyInput]);
      console.log('[FaceRecognition] Warm-up complete');
    } catch (e) {
      console.warn('[FaceRecognition] Warm-up failed:', e);
    }
  }

  /**
   * Generate face embedding from preprocessed image data
   * @param imageData - Float32Array of size 112*112*3, normalized to [-1, 1]
   */
  async generateEmbedding(imageData: Float32Array): Promise<number[]> {
    if (!this.model) {
      throw new Error('Model not loaded. Call loadModel() first.');
    }

    const startTime = performance.now();

    // Run inference
    const output = await this.model.run([imageData]);

    const inferenceTime = performance.now() - startTime;
    console.log(`[FaceRecognition] Inference time: ${inferenceTime.toFixed(1)}ms`);

    // Extract embedding from output
    const rawEmbedding = Array.from(output[0] as Float32Array);

    // L2 normalize the embedding
    const normalizedEmbedding = l2Normalize(rawEmbedding);

    return normalizedEmbedding;
  }

  /**
   * Recognize a face against registered users
   */
  async recognize(imageData: Float32Array): Promise<RecognitionResult> {
    const startTime = performance.now();

    // Generate embedding
    const embedding = await this.generateEmbedding(imageData);

    // Compare against all registered users
    const storedEmbeddings = this.registeredUsers.map(u => u.embedding);
    const bestMatch = findBestMatch(embedding, storedEmbeddings);

    const inferenceTimeMs = performance.now() - startTime;

    if (bestMatch && bestMatch.similarity >= FACE_MATCH_THRESHOLD) {
      const matchedUser = this.registeredUsers[bestMatch.index];
      return {
        matched: true,
        userId: matchedUser.userId,
        userName: matchedUser.userName,
        similarity: bestMatch.similarity,
        embedding,
        inferenceTimeMs,
      };
    }

    return {
      matched: false,
      userId: null,
      userName: null,
      similarity: bestMatch?.similarity ?? 0,
      embedding,
      inferenceTimeMs,
    };
  }

  /**
   * Register a new user with multiple face embeddings
   */
  registerUser(
    userId: string,
    userName: string,
    embeddings: number[][],
  ): UserEmbedding {
    // Average all embeddings for a robust representation
    const averagedEmbedding = averageEmbeddings(embeddings);

    const userEmbedding: UserEmbedding = {
      userId,
      userName,
      embedding: averagedEmbedding,
    };

    // Check if user already exists, update if so
    const existingIndex = this.registeredUsers.findIndex(
      u => u.userId === userId,
    );
    if (existingIndex >= 0) {
      this.registeredUsers[existingIndex] = userEmbedding;
    } else {
      this.registeredUsers.push(userEmbedding);
    }

    console.log(
      `[FaceRecognition] Registered user: ${userName} (${this.registeredUsers.length} total)`,
    );

    return userEmbedding;
  }

  /**
   * Load registered users from database
   */
  loadRegisteredUsers(users: UserEmbedding[]): void {
    this.registeredUsers = users;
    console.log(
      `[FaceRecognition] Loaded ${users.length} registered users`,
    );
  }

  /**
   * Remove a registered user
   */
  removeUser(userId: string): void {
    this.registeredUsers = this.registeredUsers.filter(
      u => u.userId !== userId,
    );
  }

  /**
   * Get all registered users
   */
  getRegisteredUsers(): UserEmbedding[] {
    return [...this.registeredUsers];
  }

  /**
   * Compare two specific embeddings
   */
  compareEmbeddings(a: number[], b: number[]): number {
    return cosineSimilarity(a, b);
  }

  /**
   * Check if model is ready
   */
  isModelLoaded(): boolean {
    return this.model !== null;
  }
}

export default FaceRecognitionService;
