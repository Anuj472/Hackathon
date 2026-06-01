# MobileFaceNet TFLite Model

Place the `mobilefacenet.tflite` model file here.

## Download Instructions

### Option 1: From GitHub
```bash
curl -L -o mobilefacenet.tflite \
  https://github.com/sirius-ai/MobileFaceNet_TF/raw/master/tflite/mobilefacenet.tflite
```

### Option 2: Search on Kaggle
Search for "MobileFaceNet TFLite" on Kaggle and download.

### Option 3: Convert from TensorFlow
If you have the frozen graph, use TFLite converter:
```python
import tensorflow as tf
converter = tf.lite.TFLiteConverter.from_saved_model('mobilefacenet_saved_model')
converter.optimizations = [tf.lite.Optimize.DEFAULT]
tflite_model = converter.convert()
with open('mobilefacenet.tflite', 'wb') as f:
    f.write(tflite_model)
```

## Model Specifications
- **Architecture**: MobileFaceNet
- **Input**: 112 × 112 × 3 (RGB, float32, normalized to [-1, 1])
- **Output**: 128-dimensional embedding vector
- **Size**: ~4MB (quantized)
- **Accuracy**: >95% on LFW benchmark
