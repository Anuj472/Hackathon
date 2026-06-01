/**
 * ImagePreprocessor
 * Handles face image preprocessing for MobileFaceNet:
 * - Crop face region from camera frame
 * - Resize to 112x112
 * - Normalize pixel values to [-1, 1]
 * - Convert color spaces if needed
 */

import {MODEL_INPUT_SIZE} from '../utils/constants';

export interface FaceBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ImageDimensions {
  width: number;
  height: number;
}

class ImagePreprocessor {
  private static instance: ImagePreprocessor;

  static getInstance(): ImagePreprocessor {
    if (!ImagePreprocessor.instance) {
      ImagePreprocessor.instance = new ImagePreprocessor();
    }
    return ImagePreprocessor.instance;
  }

  /**
   * Preprocess a raw image buffer for MobileFaceNet inference
   * Takes raw RGB pixel data and face bounds, crops and normalizes
   *
   * @param pixelData - Uint8Array of RGB pixel values
   * @param imageDimensions - Original image width/height
   * @param faceBounds - Detected face bounding box
   * @returns Float32Array ready for model input (112*112*3, values in [-1, 1])
   */
  preprocessForModel(
    pixelData: Uint8Array,
    imageDimensions: ImageDimensions,
    faceBounds: FaceBounds,
  ): Float32Array {
    // Add margin around face bounds (20% padding)
    const margin = 0.2;
    const expandedBounds = this.expandBounds(
      faceBounds,
      imageDimensions,
      margin,
    );

    // Crop face region
    const cropped = this.cropRegion(
      pixelData,
      imageDimensions,
      expandedBounds,
    );

    // Resize to model input size (112x112)
    const resized = this.bilinearResize(
      cropped.data,
      cropped.width,
      cropped.height,
      MODEL_INPUT_SIZE,
      MODEL_INPUT_SIZE,
    );

    // Normalize pixel values from [0, 255] to [-1, 1]
    const normalized = this.normalizePixels(resized);

    return normalized;
  }

  /**
   * Expand face bounds with a margin percentage
   */
  private expandBounds(
    bounds: FaceBounds,
    imageDims: ImageDimensions,
    marginPercent: number,
  ): FaceBounds {
    const marginW = bounds.width * marginPercent;
    const marginH = bounds.height * marginPercent;

    // Make it square (use the larger dimension)
    const size = Math.max(bounds.width + marginW * 2, bounds.height + marginH * 2);
    const centerX = bounds.x + bounds.width / 2;
    const centerY = bounds.y + bounds.height / 2;

    return {
      x: Math.max(0, Math.round(centerX - size / 2)),
      y: Math.max(0, Math.round(centerY - size / 2)),
      width: Math.min(Math.round(size), imageDims.width),
      height: Math.min(Math.round(size), imageDims.height),
    };
  }

  /**
   * Crop a rectangular region from the image
   */
  private cropRegion(
    pixelData: Uint8Array,
    imageDims: ImageDimensions,
    bounds: FaceBounds,
  ): {data: Uint8Array; width: number; height: number} {
    const cropWidth = Math.min(bounds.width, imageDims.width - bounds.x);
    const cropHeight = Math.min(bounds.height, imageDims.height - bounds.y);
    const cropped = new Uint8Array(cropWidth * cropHeight * 3);

    for (let y = 0; y < cropHeight; y++) {
      for (let x = 0; x < cropWidth; x++) {
        const srcIdx =
          ((bounds.y + y) * imageDims.width + (bounds.x + x)) * 3;
        const dstIdx = (y * cropWidth + x) * 3;

        cropped[dstIdx] = pixelData[srcIdx]; // R
        cropped[dstIdx + 1] = pixelData[srcIdx + 1]; // G
        cropped[dstIdx + 2] = pixelData[srcIdx + 2]; // B
      }
    }

    return {data: cropped, width: cropWidth, height: cropHeight};
  }

  /**
   * Bilinear interpolation resize
   */
  private bilinearResize(
    source: Uint8Array,
    srcWidth: number,
    srcHeight: number,
    dstWidth: number,
    dstHeight: number,
  ): Uint8Array {
    const result = new Uint8Array(dstWidth * dstHeight * 3);
    const xRatio = srcWidth / dstWidth;
    const yRatio = srcHeight / dstHeight;

    for (let y = 0; y < dstHeight; y++) {
      for (let x = 0; x < dstWidth; x++) {
        const srcX = x * xRatio;
        const srcY = y * yRatio;

        const x0 = Math.floor(srcX);
        const y0 = Math.floor(srcY);
        const x1 = Math.min(x0 + 1, srcWidth - 1);
        const y1 = Math.min(y0 + 1, srcHeight - 1);

        const xFrac = srcX - x0;
        const yFrac = srcY - y0;

        for (let c = 0; c < 3; c++) {
          const topLeft = source[(y0 * srcWidth + x0) * 3 + c];
          const topRight = source[(y0 * srcWidth + x1) * 3 + c];
          const bottomLeft = source[(y1 * srcWidth + x0) * 3 + c];
          const bottomRight = source[(y1 * srcWidth + x1) * 3 + c];

          const top = topLeft + (topRight - topLeft) * xFrac;
          const bottom = bottomLeft + (bottomRight - bottomLeft) * xFrac;
          const value = top + (bottom - top) * yFrac;

          result[(y * dstWidth + x) * 3 + c] = Math.round(value);
        }
      }
    }

    return result;
  }

  /**
   * Normalize pixel values from [0, 255] to [-1, 1]
   * MobileFaceNet standard preprocessing
   */
  private normalizePixels(pixels: Uint8Array): Float32Array {
    const normalized = new Float32Array(pixels.length);

    for (let i = 0; i < pixels.length; i++) {
      // Standard MobileFaceNet normalization: (pixel / 127.5) - 1.0
      normalized[i] = pixels[i] / 127.5 - 1.0;
    }

    return normalized;
  }

  /**
   * Convert RGBA pixel data to RGB
   */
  rgbaToRgb(rgba: Uint8Array): Uint8Array {
    const pixelCount = rgba.length / 4;
    const rgb = new Uint8Array(pixelCount * 3);

    for (let i = 0; i < pixelCount; i++) {
      rgb[i * 3] = rgba[i * 4]; // R
      rgb[i * 3 + 1] = rgba[i * 4 + 1]; // G
      rgb[i * 3 + 2] = rgba[i * 4 + 2]; // B
    }

    return rgb;
  }

  /**
   * Create a preview-ready face crop (for UI display, not model input)
   * Returns base64-encoded image data
   */
  createFaceThumbnail(
    pixelData: Uint8Array,
    imageDims: ImageDimensions,
    faceBounds: FaceBounds,
  ): Uint8Array {
    const expandedBounds = this.expandBounds(faceBounds, imageDims, 0.3);
    const cropped = this.cropRegion(pixelData, imageDims, expandedBounds);
    return this.bilinearResize(
      cropped.data,
      cropped.width,
      cropped.height,
      96,
      96,
    );
  }
}

export default ImagePreprocessor;
