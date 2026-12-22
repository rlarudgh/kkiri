import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'kkiri',
  slug: 'kkiri',
  scheme: 'kkiri',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  runtimeVersion: { policy: 'fingerprint' },
  ios: { bundleIdentifier: 'dev.kkiri.app', supportsTablet: false },
  android: { package: 'dev.kkiri.app' },
  plugins: [
    'expo-web-browser',
    ['expo-splash-screen', { backgroundColor: '#ffffff' }],
    'expo-status-bar',
  ],
};

export default config;
