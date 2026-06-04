import {
  cosineSimilarity,
  euclideanDistance,
  l2Normalize,
  findBestMatch,
  averageEmbeddings,
} from '../utils/math';

describe('FaceAuth Mathematical Utilities', () => {
  describe('cosineSimilarity', () => {
    it('should return 1 for identical vectors', () => {
      const v1 = [1, 0, 0];
      const v2 = [1, 0, 0];
      expect(cosineSimilarity(v1, v2)).toBeCloseTo(1.0, 5);
    });

    it('should return -1 for opposite vectors', () => {
      const v1 = [1, 0];
      const v2 = [-1, 0];
      expect(cosineSimilarity(v1, v2)).toBeCloseTo(-1.0, 5);
    });

    it('should return 0 for orthogonal vectors', () => {
      const v1 = [1, 0];
      const v2 = [0, 1];
      expect(cosineSimilarity(v1, v2)).toBeCloseTo(0.0, 5);
    });

    it('should throw error when vector sizes mismatch', () => {
      const v1 = [1, 2];
      const v2 = [1, 2, 3];
      expect(() => cosineSimilarity(v1, v2)).toThrow();
    });

    it('should handle zero vector gracefully', () => {
      const v1 = [0, 0];
      const v2 = [1, 2];
      expect(cosineSimilarity(v1, v2)).toBe(0);
    });
  });

  describe('euclideanDistance', () => {
    it('should compute correct L2 distance', () => {
      const v1 = [0, 0];
      const v2 = [3, 4]; // 3-4-5 triangle
      expect(euclideanDistance(v1, v2)).toBeCloseTo(5.0, 5);
    });

    it('should return 0 for identical vectors', () => {
      const v1 = [1.5, 2.5, -3.5];
      const v2 = [1.5, 2.5, -3.5];
      expect(euclideanDistance(v1, v2)).toBe(0);
    });

    it('should throw error when vector sizes mismatch', () => {
      const v1 = [1, 2];
      const v2 = [1];
      expect(() => euclideanDistance(v1, v2)).toThrow();
    });
  });

  describe('l2Normalize', () => {
    it('should convert vector into a unit vector (norm = 1)', () => {
      const v = [3, 4];
      const normalized = l2Normalize(v);
      expect(normalized[0]).toBeCloseTo(0.6, 5);
      expect(normalized[1]).toBeCloseTo(0.8, 5);

      // Check norm
      const norm = Math.sqrt(
        normalized[0] * normalized[0] + normalized[1] * normalized[1],
      );
      expect(norm).toBeCloseTo(1.0, 5);
    });

    it('should return same vector if it is a zero vector', () => {
      const v = [0, 0];
      expect(l2Normalize(v)).toEqual([0, 0]);
    });
  });

  describe('findBestMatch', () => {
    it('should return null when stored embeddings list is empty', () => {
      const query = [1, 0];
      const stored: number[][] = [];
      expect(findBestMatch(query, stored)).toBeNull();
    });

    it('should find index and score of the most similar vector', () => {
      const query = [1, 0, 0];
      const stored = [
        [0, 1, 0], // perpendicular -> similarity = 0
        [0.866, 0.5, 0], // similarity = 0.866
        [-0.5, 0.866, 0], // similarity = -0.5
      ];

      const match = findBestMatch(query, stored);
      expect(match).not.toBeNull();
      expect(match!.index).toBe(1);
      expect(match!.similarity).toBeCloseTo(0.866, 3);
    });
  });

  describe('averageEmbeddings', () => {
    it('should average multiple vectors and return normalized result', () => {
      const e1 = [1, 0];
      const e2 = [0, 1];
      // Average: [0.5, 0.5]
      // Normalized: [0.7071, 0.7071]
      const avg = averageEmbeddings([e1, e2]);

      expect(avg[0]).toBeCloseTo(Math.sqrt(2) / 2, 5);
      expect(avg[1]).toBeCloseTo(Math.sqrt(2) / 2, 5);
    });

    it('should throw error when inputs are empty', () => {
      expect(() => averageEmbeddings([])).toThrow();
    });
  });
});
