import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.eternivity.app',
  appName: 'Eternivity',
  webDir: 'dist',
  server: {
    // The bundled launcher is served at https://app.eternivity.com inside the phone. Same site as
    // auth.eternivity.com and every app, so the shared sign-in cookies work. Never host a real site there.
    hostname: 'app.eternivity.com',
    androidScheme: 'https',
    // Pages the WebView may show, and the only ones that get the native bridge.
    allowNavigation: ['eternivity.com', '*.eternivity.com'],
    // Shown when a page fails to load (no network).
    errorPath: 'offline.html',
  },
  android: {
    // No white flash between pages.
    backgroundColor: '#0b1020',
    // Marks requests from the app (pages can detect it before the bridge loads).
    appendUserAgent: 'EternivityApp/1',
    // Plugin calls carry passwords (sign-in): never write them to the device log.
    loggingBehavior: 'none',
  },
  plugins: {
    // Keep fetch/XHR inside the WebView in the mini-apps (streams, cookies, CORS as on the web).
    CapacitorHttp: { enabled: false },
    CapacitorCookies: { enabled: false },
    // MainActivity handles the back button (it must work on remote pages where no JS listener exists).
    App: { disableBackButtonHandler: true },
    SplashScreen: {
      // Hand over to the launcher as soon as it draws (it shows the same navy and logo while it loads).
      launchShowDuration: 0,
      launchAutoHide: true,
      backgroundColor: '#0b1020',
      showSpinner: false,
    },
    SystemBars: {
      // PageChrome (MainActivity) pads every page clear of the system bars instead.
      insetsHandling: 'disable',
      style: 'DARK',
    },
  },
}

export default config
