package com.eternivity.app;

import android.app.DownloadManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;
import java.util.HashSet;
import java.util.Set;

public class MainActivity extends BridgeActivity {

    private ShellPlugin shell;
    private PageChrome chrome;
    private View lockCover;
    private boolean unlocked = false;
    private boolean authenticating = false;
    private long pausedAt = 0;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ShellPlugin.class);
        super.onCreate(savedInstanceState);

        PluginHandle handle = bridge.getPlugin("Shell");
        shell = handle != null ? (ShellPlugin) handle.getInstance() : null;
        bridge.setWebViewClient(new ShellWebViewClient(bridge, shell));

        WebView webView = bridge.getWebView();
        chrome = new PageChrome(this);
        webView.setWebChromeClient(new ShellChromeClient(bridge, chrome));
        bridge.addWebViewListener(
            new com.getcapacitor.WebViewListener() {
                @Override
                public void onPageLoaded(WebView view) {
                    chrome.sampleColor(view);
                }

                @Override
                public void onPageCommitVisible(WebView view, String url) {
                    chrome.sampleColor(view);
                }
            }
        );
        webView.setDownloadListener(this::onDownload);
        injectDownloadHelper(webView);

        getOnBackPressedDispatcher().addCallback(
            this,
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    goBack();
                }
            }
        );
    }

    // ---------------------------------------------------------------- back button

    private void goBack() {
        WebView wv = bridge.getWebView();
        // Never navigate the page hidden behind the lock screen.
        if (lockCover != null && lockCover.getVisibility() == View.VISIBLE) {
            moveTaskToBack(true);
            return;
        }
        String url = wv.getUrl();
        if (NavigationPolicy.isLauncherHome(url)) {
            moveTaskToBack(true);
        } else if (NavigationPolicy.isSignInScreen(url) || (url != null && url.contains("/offline.html"))) {
            wv.loadUrl(NavigationPolicy.LAUNCHER_HOME);
        } else if (wv.canGoBack()) {
            wv.goBack();
        } else {
            wv.loadUrl(NavigationPolicy.LAUNCHER_HOME);
        }
    }

    // ---------------------------------------------------------------- downloads

    private void onDownload(String url, String userAgent, String contentDisposition, String mimeType, long length) {
        String name = ShellPlugin.sanitizeFileName(URLUtil.guessFileName(url, contentDisposition, mimeType));
        if (url.startsWith("blob:") || url.startsWith("data:")) {
            // The page created the file in memory: let the page hand it to Shell.saveFile.
            String js = "window.__eternivitySaveUrl && window.__eternivitySaveUrl(" + jsString(url) + "," + jsString(name) + ")";
            bridge.getWebView().evaluateJavascript(js, null);
            return;
        }
        Uri uri = Uri.parse(url);
        if (!NavigationPolicy.isTrustedUrl(uri.getScheme(), uri.getHost(), uri.getPort(), uri.getUserInfo())) {
            if (shell != null) shell.openCustomTab(url);
            return;
        }
        try {
            DownloadManager.Request req = new DownloadManager.Request(uri)
                .setMimeType(mimeType)
                .setTitle(name)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            if (android.os.Build.VERSION.SDK_INT >= 29) req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
            else req.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, name);
            String cookies = CookieManager.getInstance().getCookie(url);
            if (cookies != null) req.addRequestHeader("Cookie", cookies);
            req.addRequestHeader("User-Agent", userAgent);
            ((DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(req);
            Toast.makeText(this, "Downloading " + name, Toast.LENGTH_SHORT).show();
        } catch (Exception e) {
            Toast.makeText(this, "Could not download the file", Toast.LENGTH_LONG).show();
        }
    }

    private static String jsString(String s) {
        return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n").replace("\u2028", "").replace("\u2029", "") + "\"";
    }

    /**
     * Android's WebView ignores <a download> for files made in the page (blob: and data: URLs), which is how
     * the web apps export PDFs and CSVs. This script, added only to Eternivity pages, keeps each blob for a
     * minute (pages often revoke the URL right after clicking) and sends it to Shell.saveFile.
     */
    private void injectDownloadHelper(WebView webView) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return;
        String script =
            "(function(){" +
            "if(window.__eternivitySaveUrl)return;" +
            "var blobs=new Map();" +
            "var create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);" +
            "URL.createObjectURL=function(o){var u=create(o);if(o instanceof Blob)blobs.set(u,o);return u;};" +
            "URL.revokeObjectURL=function(u){setTimeout(function(){blobs.delete(u);revoke(u);},60000);};" +
            "function native(){return window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform();}" +
            "function send(blob,name){return new Promise(function(ok,no){var r=new FileReader();" +
            "r.onload=function(){ok(String(r.result).split(',')[1]||'');};r.onerror=no;r.readAsDataURL(blob);})" +
            ".then(function(b64){return window.Capacitor.nativePromise('Shell','saveFile',{name:name||'download'," +
            "mimeType:blob.type||'application/octet-stream',base64:b64});})" +
            ".catch(function(e){console.error('Eternivity save failed',e);});}" +
            "window.__eternivitySaveUrl=function(url,name){var b=blobs.get(url);" +
            "if(b)return send(b,name);return fetch(url).then(function(r){return r.blob();}).then(function(x){return send(x,name);});};" +
            "function handle(a){if(!native()||!a||!a.hasAttribute||!a.hasAttribute('download'))return false;" +
            "var h=a.href||'';if(h.indexOf('blob:')!==0&&h.indexOf('data:')!==0)return false;" +
            "window.__eternivitySaveUrl(h,a.getAttribute('download')||'download');return true;}" +
            "var click=HTMLAnchorElement.prototype.click;" +
            "HTMLAnchorElement.prototype.click=function(){if(handle(this))return;return click.apply(this,arguments);};" +
            "document.addEventListener('click',function(e){var t=e.target;var a=t&&t.closest?t.closest('a[download]'):null;" +
            "if(a&&handle(a))e.preventDefault();},true);" +
            "})();";
        Set<String> origins = new HashSet<>();
        origins.add("https://eternivity.com");
        origins.add("https://*.eternivity.com");
        try {
            WebViewCompat.addDocumentStartJavaScript(webView, script, origins);
        } catch (IllegalArgumentException ignored) {
            // older WebView rejected the rules: downloads of in-page files are then not available
        }
    }

    // ---------------------------------------------------------------- app lock

    private SharedPreferences lockPrefs() {
        return getSharedPreferences(ShellPlugin.PREFS, Context.MODE_PRIVATE);
    }

    private boolean lockEnabled() {
        return lockPrefs().getBoolean(ShellPlugin.KEY_LOCK_ENABLED, false) && ShellPlugin.canAuthenticate(this);
    }

    @Override
    public void onPause() {
        super.onPause();
        if (authenticating) return;
        pausedAt = SystemClock.elapsedRealtime();
        // Cover the screen right away so the app switcher does not show the last page.
        if (lockEnabled()) showCover();
    }

    @Override
    public void onResume() {
        super.onResume();
        if (authenticating) return;
        if (!lockEnabled()) {
            unlocked = true;
            hideCover();
            return;
        }
        long limit = lockPrefs().getInt(ShellPlugin.KEY_LOCK_MINUTES, 1) * 60_000L;
        boolean expired = !unlocked || pausedAt == 0 || SystemClock.elapsedRealtime() - pausedAt >= limit;
        if (expired) {
            unlocked = false;
            showCover();
            getWindow().getDecorView().post(this::promptUnlock);
        } else {
            hideCover();
        }
    }

    private void promptUnlock() {
        if (authenticating) return;
        authenticating = true;
        ShellPlugin.showPrompt(
            this,
            "Unlock Eternivity",
            null,
            success -> {
                authenticating = false;
                if (success) {
                    unlocked = true;
                    hideCover();
                }
            }
        );
    }

    private void showCover() {
        if (lockCover != null) {
            lockCover.setVisibility(View.VISIBLE);
            lockCover.bringToFront();
            return;
        }
        int night = getColor(R.color.night);
        int brass = getColor(R.color.brass);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(night);
        box.setClickable(true); // swallow touches meant for the page underneath

        android.widget.ImageView logo = new android.widget.ImageView(this);
        logo.setImageResource(R.mipmap.ic_launcher_foreground);
        box.addView(logo, new LinearLayout.LayoutParams(dp(120), dp(120)));

        TextView title = new TextView(this);
        title.setText("Eternivity");
        title.setTextColor(Color.parseColor("#EEF1FA"));
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 26);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);
        box.addView(title);

        TextView sub = new TextView(this);
        sub.setText("Locked");
        sub.setTextColor(Color.parseColor("#A7AFC6"));
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        sub.setGravity(Gravity.CENTER);
        sub.setPadding(0, dp(6), 0, dp(28));
        box.addView(sub);

        Button unlock = new Button(this);
        unlock.setText("Unlock");
        unlock.setAllCaps(false);
        unlock.setTextColor(Color.parseColor("#1A1408"));
        android.graphics.drawable.GradientDrawable shape = new android.graphics.drawable.GradientDrawable();
        shape.setColor(brass);
        shape.setCornerRadius(dp(10));
        unlock.setBackground(shape);
        unlock.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        unlock.setStateListAnimator(null);
        unlock.setMinWidth(dp(200));
        unlock.setPadding(dp(32), dp(14), dp(32), dp(14));
        unlock.setOnClickListener(v -> promptUnlock());
        box.addView(unlock, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        lockCover = box;
        ((FrameLayout) findViewById(android.R.id.content)).addView(
            box,
            new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        );
    }

    private void hideCover() {
        if (lockCover != null) lockCover.setVisibility(View.GONE);
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
