import { Capacitor, registerPlugin } from '@capacitor/core'

export interface HttpResult {
  status: number
  /** Response body as text (JSON is parsed by the caller). */
  data: string
}

export interface ShellPlugin {
  info(): Promise<{ shellVersion: string; versionCode: number; flavor: string }>
  /**
   * HTTP request made natively. Cookies come from, and Set-Cookie headers go to, the WebView's cookie
   * store, so HttpOnly sign-in cookies end up where the mini-apps can use them. Only https://*.eternivity.com.
   */
  http(options: { url: string; method: 'GET' | 'POST'; body?: string }): Promise<HttpResult>
  /** Removes every cookie (sign-out). */
  clearCookies(): Promise<void>
  /** Native Google sign-in (Credential Manager). Returns the Google ID token. */
  googleSignIn(options: { webClientId: string }): Promise<{ idToken: string }>
  biometricAvailable(): Promise<{ available: boolean }>
  biometricAuthenticate(options: { title: string; subtitle?: string }): Promise<{ success: boolean }>
  /** Hosts where screenshots are blocked (FLAG_SECURE). */
  setSecureHosts(options: { hosts: string[] }): Promise<void>
  /** URL of the last page that failed to load (for the offline page). */
  lastFailedUrl(): Promise<{ url: string | null }>
  getAppLock(): Promise<{ enabled: boolean; minutes: number; available: boolean }>
  setAppLock(options: { enabled: boolean; minutes: number }): Promise<void>
  goHome(): Promise<void>
  keepAwake(options: { enabled: boolean }): Promise<void>
  saveFile(options: { name: string; mimeType: string; base64: string; share?: boolean }): Promise<{ uri: string }>
  /**
   * Speech to text for the apps' voice entry (since 1.1.0). The apps call these through window.Capacitor, see
   * src/voice/speech.ts in Expense Tracker and Task Reminder. device: whether the phone can do it by itself.
   */
  voiceInfo(options: { lang: string }): Promise<{ device: 'ready' | 'download' | 'none'; online: boolean }>
  voiceDownload(options: { lang: string }): Promise<{ done: boolean }>
  /** Listens for one turn, asking for the microphone first. The last event is end or problem. */
  voiceListen(options: { lang: string; onDevice: boolean }, callback: (event: VoiceEvent | null, error?: { code?: string }) => void): Promise<string>
  /** Ends the turn and keeps what was heard. */
  voiceStop(): Promise<void>
}

export interface VoiceEvent {
  type: 'listening' | 'text' | 'end' | 'problem'
  text?: string
  problem?: 'blocked' | 'no-mic' | 'offline' | 'silent' | 'unavailable' | 'failed'
}

/** Browser fallback so the launcher also runs with `npm run dev` (cookies then need CORS for localhost). */
const web: ShellPlugin = {
  async info() {
    return { shellVersion: __APP_VERSION__, versionCode: 0, flavor: 'web' }
  },
  async http({ url, method, body }) {
    const res = await fetch(url, {
      method,
      body,
      credentials: 'include',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
    })
    return { status: res.status, data: await res.text() }
  },
  async clearCookies() {},
  async googleSignIn() {
    throw new Error('Google sign-in needs the Android app')
  },
  async biometricAvailable() {
    return { available: false }
  },
  async biometricAuthenticate() {
    return { success: true }
  },
  async setSecureHosts() {},
  async lastFailedUrl() {
    return { url: null }
  },
  async getAppLock() {
    return { enabled: false, minutes: 1, available: false }
  },
  async setAppLock() {},
  async goHome() {
    location.hash = '#/'
  },
  async keepAwake() {},
  async saveFile() {
    throw new Error('Saving files needs the Android app')
  },
  async voiceInfo() {
    return { device: 'none', online: false }
  },
  async voiceDownload() {
    return { done: false }
  },
  async voiceListen() {
    throw new Error('Voice needs the Android app')
  },
  async voiceStop() {},
}

export const Shell: ShellPlugin = Capacitor.isNativePlatform() ? registerPlugin<ShellPlugin>('Shell') : web

export const isNative = (): boolean => Capacitor.isNativePlatform()
