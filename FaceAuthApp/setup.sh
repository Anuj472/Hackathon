#!/bin/bash
# FaceAuth App - Setup Script
# Run this to initialize the React Native project for Android

set -e

echo "========================================"
echo "  FaceAuth App - Setup"
echo "  Hackathon 7.0 - Offline Face Auth"
echo "========================================"

# Step 1: Initialize React Native project using CLI
echo ""
echo "📦 Step 1: Initializing React Native project..."
cd /home/anuj/Desktop/anuj/HACKATHON

# If FaceAuthApp doesn't have android/ folder, init it
if [ ! -d "FaceAuthApp/android" ]; then
    echo "Creating React Native project structure..."
    
    # Create a temp RN project
    npx -y @react-native-community/cli init FaceAuthTemp --pm npm --skip-install 2>/dev/null || true
    
    # Copy android and ios folders to our project
    if [ -d "FaceAuthTemp/android" ]; then
        cp -r FaceAuthTemp/android FaceAuthApp/android
        cp -r FaceAuthTemp/ios FaceAuthApp/ios 2>/dev/null || true
    fi
    
    # Clean up temp
    rm -rf FaceAuthTemp
fi

# Step 2: Install dependencies
echo ""
echo "📦 Step 2: Installing dependencies..."
cd FaceAuthApp
npm install --legacy-peer-deps

# Step 3: Configure Android
echo ""
echo "⚙️  Step 3: Configuring Android..."

# Update minSdkVersion to 26 (Android 8.0)
if [ -f "android/build.gradle" ]; then
    sed -i 's/minSdkVersion = [0-9]*/minSdkVersion = 26/' android/build.gradle
fi

# Add camera permission to AndroidManifest
MANIFEST="android/app/src/main/AndroidManifest.xml"
if [ -f "$MANIFEST" ]; then
    # Add CAMERA permission if not present
    if ! grep -q "android.permission.CAMERA" "$MANIFEST"; then
        sed -i '/<manifest/a \    <uses-permission android:name="android.permission.CAMERA"/>' "$MANIFEST"
    fi
fi

# Step 4: Create model assets directory
echo ""
echo "🤖 Step 4: Setting up model assets..."
mkdir -p assets/models
mkdir -p android/app/src/main/assets

# Create a dummy model for now (replace with real model)
if [ ! -f "assets/models/mobilefacenet.tflite" ]; then
    echo "⚠️  MobileFaceNet model not found."
    echo "   Please download it manually:"
    echo "   curl -L -o assets/models/mobilefacenet.tflite \\"
    echo "     https://github.com/sirius-ai/MobileFaceNet_TF/raw/master/tflite/mobilefacenet.tflite"
    echo ""
    # Create a minimal placeholder
    dd if=/dev/zero of=assets/models/mobilefacenet.tflite bs=1024 count=1 2>/dev/null
fi

# Step 5: Link assets
echo ""
echo "🔗 Step 5: Linking native assets..."
# Copy model to Android assets
cp -r assets/models/* android/app/src/main/assets/ 2>/dev/null || true

echo ""
echo "========================================"
echo "  ✅ Setup Complete!"
echo "========================================"
echo ""
echo "Next steps:"
echo "  1. Download MobileFaceNet model (see README.md)"
echo "  2. Connect an Android device"
echo "  3. Run: npx react-native run-android"
echo ""
