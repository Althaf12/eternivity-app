package com.eternivity.app;

import android.graphics.Bitmap;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;

/** Adds two things to Capacitor's client: iframes are never redirected, and failed page loads are remembered. */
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

    @Override
    public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
        if (request.isForMainFrame() && shell != null) shell.recordFailedUrl(request.getUrl().toString());
        super.onReceivedError(view, request, error);
    }
}
