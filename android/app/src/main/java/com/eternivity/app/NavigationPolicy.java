package com.eternivity.app;

import java.io.UnsupportedEncodingException;
import java.net.URLEncoder;
import java.util.Locale;

/**
 * Decides what happens when the WebView is about to open a URL. Pure Java so it is unit tested
 * without a device. Strings, not android.net.Uri, for the same reason.
 */
public final class NavigationPolicy {

    public static final String LAUNCHER_HOST = "app.eternivity.com";
    public static final String LAUNCHER_ORIGIN = "https://" + LAUNCHER_HOST;
    public static final String LAUNCHER_HOME = LAUNCHER_ORIGIN + "/#/";

    public enum Kind {
        /** Load it in the WebView (trusted Eternivity page). */
        ALLOW,
        /** Load another URL in the WebView instead (see target). */
        REDIRECT,
        /** Open in a Chrome Custom Tab (any other web page). */
        CUSTOM_TAB,
        /** Hand to Android (mailto:, tel:, Play Store). */
        EXTERNAL_APP,
        /** Do nothing. */
        BLOCK,
    }

    public static final class Decision {

        public final Kind kind;
        public final String target;

        Decision(Kind kind, String target) {
            this.kind = kind;
            this.target = target;
        }
    }

    private NavigationPolicy() {}

    /** https://eternivity.com or https://<one label>.eternivity.com, default port, no user info. */
    public static boolean isTrustedHost(String host) {
        if (host == null) return false;
        String h = host.toLowerCase(Locale.ROOT);
        if (h.equals("eternivity.com")) return true;
        if (!h.endsWith(".eternivity.com")) return false;
        String label = h.substring(0, h.length() - ".eternivity.com".length());
        return !label.isEmpty() && label.matches("[a-z0-9-]+");
    }

    public static boolean isTrustedUrl(String scheme, String host, int port, String userInfo) {
        return "https".equalsIgnoreCase(scheme) && isTrustedHost(host) && (port == -1 || port == 443) && userInfo == null;
    }

    /**
     * @param scheme  URL scheme, e.g. "https"
     * @param host    host, may be null
     * @param path    path, may be null
     * @param redirectUri value of the redirect_uri (or redirect) query parameter, may be null
     * @param full    the whole URL as a string
     */
    public static Decision decide(String scheme, String host, int port, String userInfo, String path, String redirectUri, String full) {
        String s = scheme == null ? "" : scheme.toLowerCase(Locale.ROOT);
        if (s.equals("mailto") || s.equals("tel") || s.equals("sms") || s.equals("market")) {
            return new Decision(Kind.EXTERNAL_APP, full);
        }
        if (s.equals("blob") || s.equals("data") || s.equals("about")) {
            return new Decision(Kind.ALLOW, full);
        }
        if (!s.equals("https") && !s.equals("http")) {
            return new Decision(Kind.BLOCK, null);
        }
        String h = host == null ? "" : host.toLowerCase(Locale.ROOT);
        if (!isTrustedUrl(s, h, port, userInfo)) {
            if (s.equals("https") && (h.equals("play.google.com"))) {
                return new Decision(Kind.EXTERNAL_APP, full);
            }
            return new Decision(Kind.CUSTOM_TAB, full);
        }
        if (h.equals(LAUNCHER_HOST)) {
            return new Decision(Kind.ALLOW, full);
        }
        String p = path == null ? "/" : path.toLowerCase(Locale.ROOT);
        boolean portal = h.equals("eternivity.com") || h.equals("www.eternivity.com");
        boolean authHost = h.equals("auth.eternivity.com");

        // Sign-in pages (mini-apps send people here on 401): use the app's native sign-in instead.
        if ((portal || authHost) && (p.equals("/login") || p.startsWith("/login/") || p.equals("/signin"))) {
            return new Decision(Kind.REDIRECT, signInUrl(redirectUri));
        }
        if (portal && (p.equals("/register") || p.equals("/signup"))) {
            return new Decision(Kind.REDIRECT, LAUNCHER_ORIGIN + "/#/register");
        }
        // The portal's home page is the launcher in the app.
        if (portal && (p.equals("/") || p.isEmpty() || p.equals("/index.html"))) {
            return new Decision(Kind.REDIRECT, LAUNCHER_HOME);
        }
        return new Decision(Kind.ALLOW, full);
    }

    static String signInUrl(String redirectUri) {
        String base = LAUNCHER_ORIGIN + "/#/sign-in";
        if (redirectUri == null || redirectUri.isEmpty()) return base;
        try {
            // The Charset overload needs API 33; minSdk is 24.
            return base + "?return=" + URLEncoder.encode(redirectUri, "UTF-8");
        } catch (UnsupportedEncodingException e) {
            return base;
        }
    }

    /**
     * True on the sign-in and create-account screens, where back goes to the launcher's home. An app may have sent
     * the person here because it needs an account, so going back in the history would only bring them here again.
     */
    public static boolean isSignInScreen(String url) {
        if (url == null) return false;
        String u = url.toLowerCase(Locale.ROOT);
        return u.startsWith(LAUNCHER_ORIGIN + "/#/sign-in") || u.startsWith(LAUNCHER_ORIGIN + "/#/register");
    }

    /** True when the URL is the launcher's home screen (back there leaves the app). */
    public static boolean isLauncherHome(String url) {
        if (url == null) return false;
        String u = url.toLowerCase(Locale.ROOT);
        return u.equals(LAUNCHER_ORIGIN) || u.equals(LAUNCHER_ORIGIN + "/") || u.equals(LAUNCHER_ORIGIN + "/#/")
            || u.equals(LAUNCHER_ORIGIN + "/#") || u.equals(LAUNCHER_ORIGIN + "/index.html");
    }
}
