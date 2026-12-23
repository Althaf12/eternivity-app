package com.eternivity.app;

import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;

/** Capacitor's chrome client (file chooser, permissions, console) plus the loading bar. */
public class ShellChromeClient extends BridgeWebChromeClient {

    private final PageChrome chrome;

    public ShellChromeClient(Bridge bridge, PageChrome chrome) {
        super(bridge);
        this.chrome = chrome;
    }

    @Override
    public void onProgressChanged(WebView view, int newProgress) {
        super.onProgressChanged(view, newProgress);
        chrome.onProgress(view, newProgress);
    }
}
