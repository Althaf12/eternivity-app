package com.eternivity.app;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Everything around the page:
 * - keeps every page clear of the status and navigation bars (some apps ask to draw edge to edge with
 *   viewport-fit=cover but only pad the bottom, so the shell never relies on the page doing it);
 * - paints the strips behind those bars in the page's own colour, with dark or light icons to match;
 * - shows a thin progress bar while a page loads.
 */
final class PageChrome {

    static final int NIGHT = 0xFF0B1020;

    /** Finds the colour at the top of the page: the first non-transparent background under the top edge. */
    private static final String COLOR_SCRIPT =
        "(function(){try{" +
        "var el=document.elementFromPoint(Math.floor(innerWidth/2),1);" +
        "while(el){var c=getComputedStyle(el).backgroundColor;" +
        "if(c&&c!=='transparent'&&!/rgba\\(.*,\\s*0\\)$/.test(c))return c;el=el.parentElement;}" +
        "var b=getComputedStyle(document.body||document.documentElement).backgroundColor;" +
        "if(b&&b!=='transparent'&&!/rgba\\(.*,\\s*0\\)$/.test(b))return b;" +
        "var m=document.querySelector('meta[name=theme-color]');return m?m.content:'';" +
        "}catch(e){return ''}})()";

    private static final Pattern RGB = Pattern.compile("rgba?\\(\\s*(\\d+)[ ,]+(\\d+)[ ,]+(\\d+)");

    private final Activity activity;
    private final ViewGroup content;
    private final ProgressBar progress;
    private int barColor = NIGHT;
    private final Runnable showProgress;

    PageChrome(Activity activity) {
        this.activity = activity;
        this.content = activity.findViewById(android.R.id.content);

        WindowCompat.setDecorFitsSystemWindows(activity.getWindow(), false);
        applyColor(NIGHT);
        ViewCompat.setOnApplyWindowInsetsListener(content, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            boolean keyboard = insets.isVisible(WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, keyboard ? Math.max(ime.bottom, bars.bottom) : bars.bottom);
            // The page gets no insets: it is already clear of the bars, and env(safe-area-inset-*) becomes 0,
            // so pages that pad themselves do not pad twice. The keyboard is handled by the padding above.
            return new WindowInsetsCompat.Builder(insets)
                .setInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout(), Insets.NONE)
                .setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE)
                .setVisible(WindowInsetsCompat.Type.ime(), false)
                .build();
        });
        ViewCompat.requestApplyInsets(content);

        progress = new ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setIndeterminate(false);
        progress.setProgressTintList(android.content.res.ColorStateList.valueOf(0xFFD4A55A));
        progress.setProgressBackgroundTintList(android.content.res.ColorStateList.valueOf(Color.TRANSPARENT));
        progress.setVisibility(View.GONE);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3), Gravity.TOP);
        content.addView(progress, lp);
        showProgress = () -> progress.setVisibility(View.VISIBLE);
    }

    // ---------------------------------------------------------------- loading bar

    /** Called on the main thread with WebView progress 0..100. Hidden for loads that finish quickly. */
    void onProgress(WebView view, int value) {
        String url = view.getUrl();
        boolean local = url != null && url.startsWith(NavigationPolicy.LAUNCHER_ORIGIN);
        if (value >= 100 || local) {
            progress.removeCallbacks(showProgress);
            progress.setVisibility(View.GONE);
            progress.setProgress(0);
            return;
        }
        progress.bringToFront();
        progress.setProgress(Math.max(value, 8), true);
        if (progress.getVisibility() != View.VISIBLE) {
            progress.removeCallbacks(showProgress);
            progress.postDelayed(showProgress, 120);
        }
    }

    // ---------------------------------------------------------------- bar colour

    /** Reads the page's colour now and again once its scripts have drawn. */
    void sampleColor(WebView view) {
        view.evaluateJavascript(COLOR_SCRIPT, this::onColor);
        view.postDelayed(() -> view.evaluateJavascript(COLOR_SCRIPT, this::onColor), 700);
    }

    private void onColor(String jsValue) {
        Integer c = parseColor(jsValue);
        if (c != null && c != barColor) applyColor(c);
    }

    private void applyColor(int color) {
        barColor = color;
        content.setBackground(new ColorDrawable(color));
        activity.getWindow().getDecorView().setBackgroundColor(color);
        boolean light = luminance(color) > 0.55;
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(activity.getWindow(), activity.getWindow().getDecorView());
        c.setAppearanceLightStatusBars(light);
        c.setAppearanceLightNavigationBars(light);
    }

    /** Accepts a JSON string from evaluateJavascript: "rgb(1, 2, 3)", "rgba(...)", "#abc" or "#aabbcc". */
    static Integer parseColor(String jsValue) {
        if (jsValue == null) return null;
        String s = jsValue.trim();
        if (s.startsWith("\"") && s.endsWith("\"") && s.length() >= 2) s = s.substring(1, s.length() - 1);
        s = s.trim().toLowerCase(Locale.ROOT);
        if (s.isEmpty() || s.equals("null")) return null;
        Matcher m = RGB.matcher(s);
        if (m.find()) {
            return rgb(clamp(m.group(1)), clamp(m.group(2)), clamp(m.group(3)));
        }
        if (s.matches("#[0-9a-f]{3}")) {
            int r = Integer.parseInt(s.substring(1, 2), 16), g = Integer.parseInt(s.substring(2, 3), 16), b = Integer.parseInt(s.substring(3, 4), 16);
            return rgb(r * 17, g * 17, b * 17);
        }
        if (s.matches("#[0-9a-f]{6}")) {
            return 0xFF000000 | Integer.parseInt(s.substring(1), 16);
        }
        return null;
    }

    // Plain arithmetic, not android.graphics.Color, so the unit tests run on the JVM.
    static int rgb(int r, int g, int b) {
        return 0xFF000000 | (r << 16) | (g << 8) | b;
    }

    private static int clamp(String v) {
        return Math.max(0, Math.min(255, Integer.parseInt(v)));
    }

    static double luminance(int color) {
        return (0.2126 * ((color >> 16) & 0xFF) + 0.7152 * ((color >> 8) & 0xFF) + 0.0722 * (color & 0xFF)) / 255.0;
    }

    private int dp(int v) {
        return Math.round(v * activity.getResources().getDisplayMetrics().density);
    }
}
