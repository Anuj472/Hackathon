/**
 * FaceAuthApp - Main Entry Point
 * Secure Offline Facial Recognition & Liveness Detection System
 * Hackathon 7.0 - Datalake 3.0 Integration
 */

import React, {useEffect} from 'react';
import {LogBox} from 'react-native';
import AppNavigator from './navigation/AppNavigator';

// Suppress specific warnings in development
LogBox.ignoreLogs([
  'ViewPropTypes will be removed',
  'ColorPropType will be removed',
]);

const App: React.FC = () => {
  useEffect(() => {
    console.log('=================================');
    console.log('FaceAuth App Started');
    console.log('Hackathon 7.0 - Offline Face Auth');
    console.log('=================================');
  }, []);

  return <AppNavigator />;
};

export default App;
