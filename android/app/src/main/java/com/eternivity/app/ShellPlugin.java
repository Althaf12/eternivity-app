package com.eternivity.app;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebView;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.fragment.app.FragmentActivity;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PermissionState;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.WebViewListener;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.CookieHandler;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;

/**
 * Native side of the Eternivity shell: navigation policy, sign-in HTTP, Google sign-in, app lock,
 * screenshot blocking, file saving and speech to text. Its JS API is the ShellPlugin interface in src/native/shell.ts.
 * Only pages on https://*.eternivity.com get the bridge (server.allowNavigation), so only they can call this.
 */
@CapacitorPlugin(name = "Shell", permissions = @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO }))
public class ShellPlugin extends Plugin {

    static final String PREFS = "eternivity_shell";
    private static final String KEY_SECURE_HOSTS = "secure_hosts";
    static final String KEY_LOCK_ENABLED = "lock_enabled";
    static final String KEY_LOCK_MINUTES = "lock_minutes";
    /** Blocked even if the registry never loads. */
    private static final String ALWAYS_SECURE = "passwordvault.eternivity.com";

    private final ExecutorService io = Executors.newCachedThreadPool();
    private final Set<String> secureHosts = new HashSet<>();
    private SpeechListener speech;
    private volatile String lastFailedUrl;
    private volatile String userAgent = "EternivityApp/1";

    @Override
    public void load() {
        speech = new SpeechListener(getContext());
        SharedPreferences prefs = prefs();
        secureHosts.addAll(prefs.getStringSet(KEY_SECURE_HOSTS, new HashSet<>()));
        String ua = bridge.getWebView().getSettings().getUserAgentString();
        if (ua != null) userAgent = ua;
        secureHosts.add(ALWAYS_SECURE);
        bridge.addWebViewListener(
            new WebViewListener() {
                @Override
                public void onPageCommitVisible(WebView view, String url) {
                    applySecureFlag(url);
                    // A new page has no one listening for the old one's words
                    speech.cancel();
                }
            }
        );
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    // ---------------------------------------------------------------- navigation

    @Override
    public Boolean shouldOverrideLoad(Uri url) {
        String redirect = null;
        try {
            redirect = url.getQueryParameter("redirect_uri");
            if (redirect == null) redirect = url.getQueryParameter("redirect");
        } catch (UnsupportedOperationException ignored) {
            // opaque URI such as mailto:
        }
        NavigationPolicy.Decision d = NavigationPolicy.decide(
            url.getScheme(),
            url.getHost(),
            url.getPort(),
            url.getUserInfo(),
            url.getPath(),
            redirect,
            url.toString()
        );
        switch (d.kind) {
            case ALLOW:
                applySecureFlag(url.toString());
                return false;
            case REDIRECT:
                bridge.getWebView().post(() -> bridge.getWebView().loadUrl(d.target));
                return true;
            case CUSTOM_TAB:
                openCustomTab(d.target);
                return true;
            case EXTERNAL_APP:
                try {
                    getContext().startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(d.target)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (ActivityNotFoundException ignored) {
                    // nothing can open it
                }
                return true;
            case BLOCK:
            default:
                return true;
        }
    }

    void openCustomTab(String url) {
        try {
            CustomTabsIntent tab = new CustomTabsIntent.Builder()
                .setShowTitle(true)
                .setDefaultColorSchemeParams(
                    new CustomTabColorSchemeParams.Builder().setToolbarColor(ContextCompat.getColor(getContext(), R.color.night)).build()
                )
                .build();
            tab.launchUrl(getActivity(), Uri.parse(url));
        } catch (ActivityNotFoundException e) {
            try {
                getActivity().startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
            } catch (ActivityNotFoundException ignored) {
                // no browser at all
            }
        }
    }

    void recordFailedUrl(String url) {
        if (url != null && !url.startsWith(NavigationPolicy.LAUNCHER_ORIGIN)) lastFailedUrl = url;
    }

    @PluginMethod
    public void lastFailedUrl(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("url", lastFailedUrl);
        call.resolve(ret);
    }

    // ---------------------------------------------------------------- info

    @PluginMethod
    public void info(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            PackageInfo pi = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            ret.put("shellVersion", pi.versionName);
            ret.put("versionCode", Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
        } catch (Exception e) {
            ret.put("shellVersion", "0");
            ret.put("versionCode", 0);
        }
        ret.put("flavor", BuildConfig.FLAVOR);
        call.resolve(ret);
    }

    // ---------------------------------------------------------------- HTTP with the WebView's cookies

    @PluginMethod
    public void http(PluginCall call) {
        String urlString = call.getString("url");
        String method = call.getString("method", "GET");
        String body = call.getString("body");
        if (urlString == null) {
            call.reject("url is required");
            return;
        }
        Uri u = Uri.parse(urlString);
        if (!NavigationPolicy.isTrustedUrl(u.getScheme(), u.getHost(), u.getPort(), u.getUserInfo())) {
            call.reject("Only https://*.eternivity.com is allowed");
            return;
        }
        if (!"GET".equals(method) && !"POST".equals(method)) {
            call.reject("Only GET and POST");
            return;
        }
        io.execute(() -> {
            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL(urlString).openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(20000);
                conn.setRequestMethod(method);
                conn.setUseCaches(false);
                conn.setRequestProperty("Accept", "application/json");
                conn.setRequestProperty("Cache-Control", "no-cache");
                conn.setRequestProperty("User-Agent", userAgent());
                // Capacitor installs a CookieHandler backed by the WebView's CookieManager. If it is ever
                // missing, copy cookies by hand so the WebView still receives the sign-in cookies.
                boolean manualCookies = CookieHandler.getDefault() == null;
                CookieManager cm = CookieManager.getInstance();
                if (manualCookies) {
                    String cookies = cm.getCookie(urlString);
                    if (cookies != null) conn.setRequestProperty("Cookie", cookies);
                }
                if (body != null && "POST".equals(method)) {
                    conn.setDoOutput(true);
                    conn.setRequestProperty("Content-Type", "application/json");
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(body.getBytes(StandardCharsets.UTF_8));
                    }
                } else if ("POST".equals(method)) {
                    conn.setDoOutput(true);
                    conn.setFixedLengthStreamingMode(0);
                }
                int status = conn.getResponseCode();
                if (manualCookies) {
                    for (Map.Entry<String, List<String>> h : conn.getHeaderFields().entrySet()) {
                        if (h.getKey() != null && h.getKey().equalsIgnoreCase("Set-Cookie")) {
                            for (String v : h.getValue()) cm.setCookie(urlString, v);
                        }
                    }
                }
                cm.flush();
                InputStream in = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
                String data = in == null ? "" : readAll(in);
                JSObject ret = new JSObject();
                ret.put("status", status);
                ret.put("data", data);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Network error: " + e.getClass().getSimpleName(), "NETWORK");
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private String userAgent() {
        return userAgent;
    }

    private static String readAll(InputStream in) throws java.io.IOException {
        try (InputStream is = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) != -1) out.write(buf, 0, n);
            return out.toString("UTF-8");
        }
    }

    @PluginMethod
    public void clearCookies(PluginCall call) {
        CookieManager cm = CookieManager.getInstance();
        cm.removeAllCookies(removed -> {
            cm.flush();
            call.resolve();
        });
    }

    // ---------------------------------------------------------------- Google sign-in

    @PluginMethod
    public void googleSignIn(PluginCall call) {
        String webClientId = call.getString("webClientId");
        if (webClientId == null || webClientId.isEmpty()) {
            call.reject("Google sign-in is not configured", "NOT_CONFIGURED");
            return;
        }
        GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(webClientId).build();
        GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
        CredentialManager manager = CredentialManager.create(getContext());
        manager.getCredentialAsync(
            getActivity(),
            request,
            new CancellationSignal(),
            ContextCompat.getMainExecutor(getContext()),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(GetCredentialResponse result) {
                    Credential c = result.getCredential();
                    if (c instanceof CustomCredential && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) {
                        try {
                            GoogleIdTokenCredential g = GoogleIdTokenCredential.createFrom(c.getData());
                            JSObject ret = new JSObject();
                            ret.put("idToken", g.getIdToken());
                            call.resolve(ret);
                        } catch (Exception e) {
                            call.reject("Google returned an unexpected answer", "BAD_CREDENTIAL");
                        }
                    } else {
                        call.reject("Google returned an unexpected answer", "BAD_CREDENTIAL");
                    }
                }

                @Override
                public void onError(@NonNull GetCredentialException e) {
                    if (e instanceof GetCredentialCancellationException) {
                        call.reject("Cancelled", "CANCELLED");
                    } else {
                        call.reject("Google sign-in failed: " + e.getType(), "FAILED");
                    }
                }
            }
        );
    }

    // ---------------------------------------------------------------- biometrics and app lock

    static int authenticators() {
        return BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL;
    }

    static boolean canAuthenticate(Context ctx) {
        return BiometricManager.from(ctx).canAuthenticate(authenticators()) == BiometricManager.BIOMETRIC_SUCCESS;
    }

    @PluginMethod
    public void biometricAvailable(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("available", canAuthenticate(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void biometricAuthenticate(PluginCall call) {
        String title = call.getString("title", "Unlock Eternivity");
        String subtitle = call.getString("subtitle");
        getActivity().runOnUiThread(() ->
            showPrompt(
                (FragmentActivity) getActivity(),
                title,
                subtitle,
                success -> {
                    JSObject ret = new JSObject();
                    ret.put("success", success);
                    call.resolve(ret);
                }
            )
        );
    }

    interface Result {
        void done(boolean success);
    }

    static void showPrompt(FragmentActivity activity, String title, String subtitle, Result result) {
        BiometricPrompt prompt = new BiometricPrompt(
            activity,
            ContextCompat.getMainExecutor(activity),
            new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult r) {
                    result.done(true);
                }

                @Override
                public void onAuthenticationError(int code, @NonNull CharSequence msg) {
                    result.done(false);
                }
            }
        );
        BiometricPrompt.PromptInfo.Builder info = new BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setAllowedAuthenticators(authenticators());
        if (subtitle != null) info.setSubtitle(subtitle);
        prompt.authenticate(info.build());
    }

    @PluginMethod
    public void getAppLock(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("enabled", prefs().getBoolean(KEY_LOCK_ENABLED, false));
        ret.put("minutes", prefs().getInt(KEY_LOCK_MINUTES, 1));
        ret.put("available", canAuthenticate(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void setAppLock(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        int minutes = call.getInt("minutes", 1);
        if (enabled && !canAuthenticate(getContext())) {
            call.reject("Set up a fingerprint, face or screen lock on this phone first", "UNAVAILABLE");
            return;
        }
        prefs().edit().putBoolean(KEY_LOCK_ENABLED, enabled).putInt(KEY_LOCK_MINUTES, Math.max(0, minutes)).apply();
        call.resolve();
    }

    // ---------------------------------------------------------------- screenshots

    @PluginMethod
    public void setSecureHosts(PluginCall call) {
        JSArray arr = call.getArray("hosts", new JSArray());
        Set<String> hosts = new HashSet<>();
        try {
            for (Object o : arr.toList()) {
                if (o instanceof String && NavigationPolicy.isTrustedHost((String) o)) hosts.add(((String) o).toLowerCase(Locale.ROOT));
            }
        } catch (JSONException e) {
            call.reject("hosts must be strings");
            return;
        }
        prefs().edit().putStringSet(KEY_SECURE_HOSTS, hosts).apply();
        synchronized (secureHosts) {
            secureHosts.clear();
            secureHosts.addAll(hosts);
            secureHosts.add(ALWAYS_SECURE);
        }
        // WebView methods only on the main thread; plugin methods run on a background thread.
        bridge.getWebView().post(() -> applySecureFlag(bridge.getWebView().getUrl()));
        call.resolve();
    }

    void applySecureFlag(String url) {
        String host = url == null ? null : Uri.parse(url).getHost();
        boolean secure;
        synchronized (secureHosts) {
            secure = host != null && secureHosts.contains(host.toLowerCase(Locale.ROOT));
        }
        getActivity().runOnUiThread(() -> {
            if (secure) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        });
    }

    // ---------------------------------------------------------------- keep awake

    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    // ---------------------------------------------------------------- files

    @PluginMethod
    public void saveFile(PluginCall call) {
        String name = sanitizeFileName(call.getString("name", "download"));
        String mime = call.getString("mimeType", "application/octet-stream");
        String base64 = call.getString("base64");
        boolean share = Boolean.TRUE.equals(call.getBoolean("share", false));
        if (base64 == null) {
            call.reject("base64 is required");
            return;
        }
        io.execute(() -> {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                Uri uri = writeFile(getContext(), name, mime, bytes);
                JSObject ret = new JSObject();
                ret.put("uri", uri.toString());
                call.resolve(ret);
                getActivity().runOnUiThread(() -> afterSave(name, mime, uri, share));
            } catch (Exception e) {
                call.reject("Could not save the file", "SAVE_FAILED");
            }
        });
    }

    static String sanitizeFileName(String raw) {
        String n = raw == null ? "" : raw.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (n.isEmpty() || n.equals(".") || n.equals("..")) n = "download";
        return n.length() > 120 ? n.substring(n.length() - 120) : n;
    }

    /** Downloads folder on Android 10+ (no permission needed), the app's own files folder before that. */
    static Uri writeFile(Context ctx, String name, String mime, byte[] bytes) throws java.io.IOException {
        if (Build.VERSION.SDK_INT >= 29) {
            ContentResolver r = ctx.getContentResolver();
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            Uri uri = r.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (uri == null) throw new java.io.IOException("insert failed");
            try (OutputStream os = r.openOutputStream(uri)) {
                if (os == null) throw new java.io.IOException("open failed");
                os.write(bytes);
            }
            return uri;
        }
        File dir = new File(ctx.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "");
        if (!dir.exists() && !dir.mkdirs()) throw new java.io.IOException("mkdir failed");
        File f = new File(dir, name);
        try (FileOutputStream os = new FileOutputStream(f)) {
            os.write(bytes);
        }
        return FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", f);
    }

    void afterSave(String name, String mime, Uri uri, boolean share) {
        if (share) {
            Intent send = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(send, name));
        } else {
            android.widget.Toast.makeText(getContext(), "Saved to Downloads: " + name, android.widget.Toast.LENGTH_LONG).show();
        }
    }

    // ---------------------------------------------------------------- voice

    /** What this phone can do for a language: on the phone alone (ready, download, none), and with its speech service. */
    @PluginMethod
    public void voiceInfo(PluginCall call) {
        String lang = call.getString("lang", "en-US");
        getActivity().runOnUiThread(() ->
            speech.deviceState(lang, state -> {
                JSObject ret = new JSObject();
                ret.put("device", state);
                ret.put("online", speech.hasOnline());
                call.resolve(ret);
            })
        );
    }

    @PluginMethod
    public void voiceDownload(PluginCall call) {
        String lang = call.getString("lang", "en-US");
        getActivity().runOnUiThread(() ->
            speech.download(lang, done -> {
                JSObject ret = new JSObject();
                ret.put("done", done);
                call.resolve(ret);
            })
        );
    }

    /** Listens for one turn and calls back with listening, text (so far), then end or problem. */
    @PluginMethod(returnType = PluginMethod.RETURN_CALLBACK)
    public void voiceListen(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) startListening(call);
        else requestPermissionForAlias("microphone", call, "microphoneAnswered");
    }

    @PermissionCallback
    private void microphoneAnswered(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) startListening(call);
        else call.reject("The microphone is not allowed", "BLOCKED");
    }

    private void startListening(PluginCall call) {
        String lang = call.getString("lang", "en-US");
        boolean onDevice = Boolean.TRUE.equals(call.getBoolean("onDevice", false));
        call.setKeepAlive(true);
        getActivity().runOnUiThread(() ->
            speech.listen(
                lang,
                onDevice,
                new SpeechListener.Events() {
                    @Override
                    public void listening() {
                        send("listening", null, null, false);
                    }

                    @Override
                    public void text(String text) {
                        send("text", text, null, false);
                    }

                    @Override
                    public void end(String text) {
                        send("end", text, null, true);
                    }

                    @Override
                    public void problem(String problem) {
                        send("problem", null, problem, true);
                    }

                    private void send(String type, String text, String problem, boolean last) {
                        JSObject ret = new JSObject();
                        ret.put("type", type);
                        if (text != null) ret.put("text", text);
                        if (problem != null) ret.put("problem", problem);
                        if (last) call.setKeepAlive(false);
                        call.resolve(ret);
                    }
                }
            )
        );
    }

    @PluginMethod
    public void voiceStop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            speech.stop();
            call.resolve();
        });
    }

    /** The microphone closes when the app leaves the screen. */
    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        speech.stop();
    }

    // ---------------------------------------------------------------- home

    @PluginMethod
    public void goHome(PluginCall call) {
        bridge.getWebView().post(() -> bridge.getWebView().loadUrl(NavigationPolicy.LAUNCHER_HOME));
        call.resolve();
    }
}
