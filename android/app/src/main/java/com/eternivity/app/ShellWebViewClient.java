package com.eternivity.app;

import android.graphics.Bitmap;
import android.net.Uri;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;

/**
 * Adds to Capacitor's client: iframes are never redirected, failed page loads are remembered, and the site's own
 * sign-in, sign-up and home pages give way to the app's screens even when the site opens them without a page load.
 */
public class ShellWebViewClient extends BridgeWebViewClient {

    private final ShellPlugin shell;

    public ShellWebViewClient(Bridge bridge, ShellPlugin shell) {
        super(bridge);
        this.shell = shell;
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        // Embedded frames (captcha, video) load where the page put them; the policy is for whole pages.
        if (!request.isForMainFrame()) return false;
        return super.shouldOverrideUrlLoading(view, request);
    }

    @Override
    public void onPageStarted(WebView view, String url, Bitmap favicon) {
        super.onPageStarted(view, url, favicon);
        if (shell != null) shell.applySecureFlag(url);
    }

    /** The portal changes page in place (history.pushState), which shouldOverrideUrlLoading never sees. */
    @Override
    public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
        super.doUpdateVisitedHistory(view, url, isReload);
        if (url == null || shell == null) return;
        Uri u = Uri.parse(url);
        NavigationPolicy.Decision d = NavigationPolicy.decide(u.getScheme(), u.getHost(), u.getPort(), u.getUserInfo(), u.getPath(), null, url);
        if (d.kind == NavigationPolicy.Kind.REDIRECT) view.post(() -> view.loadUrl(d.target));
    }

    @Override
    public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
        if (request.isForMainFrame() && shell != null) shell.recordFailedUrl(request.getUrl().toString());
        super.onReceivedError(view, request, error);
    }
}
