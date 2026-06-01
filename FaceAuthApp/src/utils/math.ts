/**
 * Mathematical utilities for face recognition
 * - Cosine similarity for embedding comparison
 * - L2 normalization
 * - Euclidean distance
 */

/**
 * Compute cosine similarity between two vectors
 * Returns a value between -1 and 1, where 1 = identical
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error(`Vector length mismatch: ${a.length} vs ${b.length}`);
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  if (denominator === 0) return 0;

  return dotProduct / denominator;
}

/**
 * Compute Euclidean (L2) distance between two vectors
 */
export function euclideanDistance(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error(`Vector length mismatch: ${a.length} vs ${b.length}`);
  }

  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }

  return Math.sqrt(sum);
}

/**
 * L2 normalize a vector (unit vector)
 */
export function l2Normalize(vector: number[]): number[] {
  let norm = 0;
  for (let i = 0; i < vector.length; i++) {
    norm += vector[i] * vector[i];
  }
  norm = Math.sqrt(norm);

  if (norm === 0) return vector;

  return vector.map(v => v / norm);
}

/**
 * Convert Float32Array to number array
 */
export function float32ToArray(buffer: Float32Array): number[] {
  return Array.from(buffer);
}

/**
 * Convert number array to Float32Array
 */
export function arrayToFloat32(arr: number[]): Float32Array {
  return new Float32Array(arr);
}

/**
 * Find the best match from a list of embeddings
 * Returns the index and similarity score of the best match
 */
export function findBestMatch(
  queryEmbedding: number[],
  storedEmbeddings: number[][],
): {index: number; similarity: number} | null {
  if (storedEmbeddings.length === 0) return null;

  let bestIndex = -1;
  let bestSimilarity = -Infinity;

  for (let i = 0; i < storedEmbeddings.length; i++) {
    const similarity = cosineSimilarity(queryEmbedding, storedEmbeddings[i]);
    if (similarity > bestSimilarity) {
      bestSimilarity = similarity;
      bestIndex = i;
    }
  }

  return {index: bestIndex, similarity: bestSimilarity};
}

/**
 * Average multiple embedding vectors (for registration with multiple photos)
 */
export function averageEmbeddings(embeddings: number[][]): number[] {
  if (embeddings.length === 0) {
    throw new Error('No embeddings to average');
  }

  const dim = embeddings[0].length;
  const avg = new Array(dim).fill(0);

  for (const embedding of embeddings) {
    for (let i = 0; i < dim; i++) {
      avg[i] += embedding[i];
    }
  }

  for (let i = 0; i < dim; i++) {
    avg[i] /= embeddings.length;
  }

  // L2 normalize the averaged embedding
  return l2Normalize(avg);
}
