import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mijedu.app',
  appName: 'Mijedu',
  webDir: 'dist',
  server: {
    url: 'https://mijedumw.pages.dev',  
    cleartext: true,
    androidScheme: 'https',
  },
  plugins: {
    Keyboard: {
      resize: 'none',
      resizeOnFullScreen: true,
    },
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
      backgroundColor: '#00000000',
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_icon',
      iconColor: '#A855F7',
    },
  },
};

export default config;
