# Eternivity for Android

One Android app for every Eternivity app. It is a [Capacitor](https://capacitorjs.com) shell:

- **Launcher** (this repo's `src/`, React + Vite): the welcome page, sign-in, the list of apps, settings. Bundled in the APK and
  served inside the phone at `https://app.eternivity.com`. **Never host a real website at that address.**
- **The apps themselves** (Expense Tracker, Password Vault, Cricket Scorer, Task Reminder, and future ones) load
  from their live sites (`https://<app>.eternivity.com`) full-screen in the same WebView. They share the sign-in
  cookies, so they work unchanged.
- **Native layer** (`android/app/src/main/java/com/eternivity/app/`): navigation rules, back button, app lock,
  screenshot blocking, file saving, Google sign-in, offline page.

Plan and background: `docs/plans/2026-12-22-android-app.md` in the workspace root.

## Adding a new app: no new APK

The launcher reads `https://eternivity.com/apps.json` (in the portal repo, `public/apps.json`) every time it opens.

1. Deploy the new app on `https://<name>.eternivity.com` (one label under eternivity.com; anything else is refused).
2. Add its service code to `ALL_SERVICE_CODES` in auth, and its origin to `cors_allowed_origins` in Vault.
3. Add an entry to the portal's `public/apps.json` and an icon to `public/app-icons/<id>.webp`, deploy the portal.
4. Optionally copy the entry into `src/registry/defaultRegistry.json` (the offline/first-launch fallback) in the next release.

A new APK is only needed for a new native capability or permission, a launcher change, or the yearly Play target-API update.
Set `minShellVersion` on an entry if it needs a newer app: older installs then show an "update" prompt for that app.

## The welcome page

People who are not signed in see the home page of eternivity.com, built into the app (`src/pages/Welcome`), so it opens
at once and works offline. Signed-in people never see it. A design change on the site reaches the app only with a new APK:

1. Copy `stage/` and `demos/` from the portal's `src/pages/Home`, `Home.module.css` to `Welcome.module.css`, and any
   changed pictures in `public/scene` and `public/logo`. Imports and React types differ slightly: compare before replacing.
2. `Welcome.tsx` and `Frame.module.css` (header, footer) are this app's own versions; `site.css` holds the portal's
   `base.css` for this page only. Carry changes over by hand, and keep the wording true inside an app.

Create account and Sign in open the app's screens. Guest buttons open the app itself. About, the policies and the
"See all it does" pages open from eternivity.com, and their sign-in, sign-up and home links come back to the app.

## How sign-in works

The launcher calls auth through the native `Shell.http` method (not `fetch`). Its requests use, and its responses
write to, the WebView's cookie store, so the HttpOnly `access_token`/`refresh_token` cookies land where the apps
read them. No CORS entry and no auth change are needed. When an app sends someone to
`auth.eternivity.com/login` or `eternivity.com/login`, the shell opens the launcher's sign-in screen instead and
returns to the app afterwards.

## What the shell does for every app (no app changes needed)

| | |
|---|---|
| Links inside `*.eternivity.com` | stay in the app |
| Other links | open in a Chrome Custom Tab (no native access) |
| `mailto:`, `tel:`, Play Store | open the phone's app for them |
| Back button | goes back; from an app's first page or the sign-in screens to the launcher; from the launcher it leaves |
| Page fails to load | bundled offline page with "Try again" |
| `<a download>` with `blob:`/`data:` (how the apps export PDF/CSV) | saved to Downloads |
| Ordinary file downloads on eternivity.com | Android download manager, with the sign-in cookies |
| Password Vault, and any registry entry with `secureScreen: true` | screenshots and app-switcher preview blocked |
| Voice entry (`voiceListen`) | the phone's own recogniser, on the phone alone where Android can; asks for the microphone on first use |
| App lock (Settings) | fingerprint/face/PIN on start and after N minutes away |

Pages on `*.eternivity.com` can also call the native API directly (`window.Capacitor`, plugin `Shell`): see
`src/native/shell.ts` for the methods (`saveFile`, `keepAwake`, `goHome`, ...). Detect the app with
`window.Capacitor?.isNativePlatform()` or `EternivityApp/` in the user agent.

## Develop

Needs Node 22 (Capacitor 8; Capacitor 9 needs Node 24), the Android SDK, and a JDK 21 (Android Studio's `jbr` works).

```bash
npm install
npm test            # launcher unit tests (Vitest)
npm run lint
npm run dev         # launcher in a browser (sign-in needs the phone: auth has no CORS entry for localhost:5173)
npm run android     # build the launcher and copy it into android/

cd android
JAVA_HOME="/c/Program Files/Android/Android Studio/jbr" ./gradlew testProdDebugUnitTest assembleProdDebug
# APK: android/app/build/outputs/apk/prod/debug/app-prod-debug.apk
```

Flavors: `prod` (`com.eternivity.app`) and `staging` (`com.eternivity.app.staging`, installs beside it).
Debugging: with a debug build on a phone or emulator, open `chrome://inspect` in desktop Chrome.

Icons and splash: replace `assets/symbol.png` (the logo, 1024px, transparent), then
`node scripts/make-icon-sources.mjs && npx capacitor-assets generate --android --iconBackgroundColor '#0b1020' --iconBackgroundColorDark '#0b1020' --splashBackgroundColor '#0b1020' --splashBackgroundColorDark '#0b1020'`.

## Google sign-in (not active yet)

The button stays hidden until configured:

1. Put the portal's Google **web** client ID in `.env.production.local` (git-ignored):
   `VITE_GOOGLE_WEB_CLIENT_ID=...apps.googleusercontent.com`
2. In Google Cloud Console (same project as that web client) create an **Android** OAuth client: package
   `com.eternivity.app`, SHA-1 of the signing key (debug key for test builds; for Play builds both the upload key
   and Play's app-signing key).
3. Rebuild. No auth change: the ID token's audience is the web client ID auth already checks.

## Release signing

Release builds are signed when `android/keystore.properties` exists (git-ignored) with `storeFile`,
`storePassword`, `keyAlias`, `keyPassword`, or the `ANDROID_KEYSTORE_FILE`, `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` environment variables. `VERSION_CODE` sets the version code.
`./gradlew bundleProdRelease` makes the `.aab` for Google Play.

## Not done yet (see the plan)

- Task Reminder notifications on the phone, Cricket keep-awake while scoring: the native side exists
  (`@capacitor/local-notifications`, `Shell.keepAwake`); the apps need to call them.
- CI workflow and Play Console setup.
