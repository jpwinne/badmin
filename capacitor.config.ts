import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.badmin.app',
  appName: 'badmin',
  webDir: 'dist/badmin/browser',
  plugins: {
    // Android 15+ draws apps edge-to-edge. Capacitor keeps the web view clear of the status
    // and navigation bars (index.html has no viewport-fit=cover); the strip behind the bars
    // is the dark windowBackground in android/app/src/main/res/values/styles.xml, so the
    // bar icons must be light ('DARK' style).
    SystemBars: {
      style: 'DARK',
    },
  },
};

export default config;
