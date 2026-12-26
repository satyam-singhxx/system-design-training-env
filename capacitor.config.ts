import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.satyamsinghxx.sdtrainer',
  appName: 'SD Trainer',
  webDir: 'dist',
  ios: {
    contentInset: 'never',
    backgroundColor: '#0f172a',
    scrollEnabled: true,
    limitsNavigationsToAppBoundDomains: false,
  },
};

export default config;
