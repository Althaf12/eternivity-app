package com.eternivity.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class NavigationPolicyTest {

    private static NavigationPolicy.Decision decide(String scheme, String host, String path, String redirect) {
        return NavigationPolicy.decide(scheme, host, -1, null, path, redirect, scheme + "://" + host + (path == null ? "" : path));
    }

    @Test
    public void trustedHosts() {
        assertTrue(NavigationPolicy.isTrustedHost("eternivity.com"));
        assertTrue(NavigationPolicy.isTrustedHost("tasks.eternivity.com"));
        assertTrue(NavigationPolicy.isTrustedHost("API-Tasks.Eternivity.com"));
        assertFalse(NavigationPolicy.isTrustedHost("eternivity.com.evil.com"));
        assertFalse(NavigationPolicy.isTrustedHost("evileternivity.com"));
        assertFalse(NavigationPolicy.isTrustedHost("a.b.eternivity.com"));
        assertFalse(NavigationPolicy.isTrustedHost(".eternivity.com"));
        assertFalse(NavigationPolicy.isTrustedHost(null));
    }

    @Test
    public void trustedUrlNeedsHttpsDefaultPortNoUserInfo() {
        assertTrue(NavigationPolicy.isTrustedUrl("https", "tasks.eternivity.com", -1, null));
        assertTrue(NavigationPolicy.isTrustedUrl("https", "tasks.eternivity.com", 443, null));
        assertFalse(NavigationPolicy.isTrustedUrl("http", "tasks.eternivity.com", -1, null));
        assertFalse(NavigationPolicy.isTrustedUrl("https", "tasks.eternivity.com", 8443, null));
        assertFalse(NavigationPolicy.isTrustedUrl("https", "tasks.eternivity.com", -1, "user:pw"));
    }

    @Test
    public void appPagesStayInTheApp() {
        assertEquals(NavigationPolicy.Kind.ALLOW, decide("https", "tasks.eternivity.com", "/tasks/1", null).kind);
        assertEquals(NavigationPolicy.Kind.ALLOW, decide("https", "app.eternivity.com", "/", null).kind);
        assertEquals(NavigationPolicy.Kind.ALLOW, decide("https", "eternivity.com", "/privacy-policy", null).kind);
    }

    @Test
    public void loginPagesGoToNativeSignInWithReturnUrl() {
        NavigationPolicy.Decision d = decide("https", "auth.eternivity.com", "/login", "https://tasks.eternivity.com/a?b=1");
        assertEquals(NavigationPolicy.Kind.REDIRECT, d.kind);
        assertEquals("https://app.eternivity.com/#/sign-in?return=https%3A%2F%2Ftasks.eternivity.com%2Fa%3Fb%3D1", d.target);
        assertEquals(NavigationPolicy.Kind.REDIRECT, decide("https", "eternivity.com", "/login", null).kind);
        assertEquals("https://app.eternivity.com/#/sign-in", decide("https", "eternivity.com", "/login", null).target);
    }

    @Test
    public void portalHomeAndRegisterGoToLauncher() {
        assertEquals(NavigationPolicy.LAUNCHER_HOME, decide("https", "eternivity.com", "/", null).target);
        assertEquals(NavigationPolicy.LAUNCHER_HOME, decide("https", "www.eternivity.com", "/", null).target);
        assertEquals("https://app.eternivity.com/#/register", decide("https", "eternivity.com", "/register", null).target);
    }

    @Test
    public void foreignPagesOpenInCustomTab() {
        assertEquals(NavigationPolicy.Kind.CUSTOM_TAB, decide("https", "github.com", "/", null).kind);
        assertEquals(NavigationPolicy.Kind.CUSTOM_TAB, decide("https", "eternivity.com.evil.com", "/login", null).kind);
        assertEquals(NavigationPolicy.Kind.CUSTOM_TAB, decide("http", "tasks.eternivity.com", "/", null).kind);
    }

    @Test
    public void otherSchemes() {
        assertEquals(NavigationPolicy.Kind.EXTERNAL_APP, decide("mailto", null, null, null).kind);
        assertEquals(NavigationPolicy.Kind.EXTERNAL_APP, decide("https", "play.google.com", "/store/apps", null).kind);
        assertEquals(NavigationPolicy.Kind.BLOCK, decide("intent", "x", null, null).kind);
        assertEquals(NavigationPolicy.Kind.BLOCK, decide("javascript", null, null, null).kind);
        assertEquals(NavigationPolicy.Kind.ALLOW, decide("blob", null, null, null).kind);
    }

    @Test
    public void launcherHome() {
        assertTrue(NavigationPolicy.isLauncherHome("https://app.eternivity.com/#/"));
        assertTrue(NavigationPolicy.isLauncherHome("https://app.eternivity.com/"));
        assertFalse(NavigationPolicy.isLauncherHome("https://app.eternivity.com/#/sign-in?return=x"));
        assertFalse(NavigationPolicy.isLauncherHome("https://app.eternivity.com/#/settings"));
        assertFalse(NavigationPolicy.isLauncherHome("https://tasks.eternivity.com/"));
    }

    @Test
    public void backFromSignInGoesHome() {
        assertTrue(NavigationPolicy.isSignInScreen("https://app.eternivity.com/#/sign-in"));
        assertTrue(NavigationPolicy.isSignInScreen("https://app.eternivity.com/#/sign-in?return=x"));
        assertTrue(NavigationPolicy.isSignInScreen("https://app.eternivity.com/#/register"));
        assertFalse(NavigationPolicy.isSignInScreen("https://app.eternivity.com/#/forgot"));
        assertFalse(NavigationPolicy.isSignInScreen("https://app.eternivity.com/#/"));
        assertFalse(NavigationPolicy.isSignInScreen("https://eternivity.com/register"));
        assertFalse(NavigationPolicy.isSignInScreen(null));
    }

    @Test
    public void fileNamesAreSanitized() {
        assertEquals("report.pdf", ShellPlugin.sanitizeFileName("report.pdf"));
        assertEquals("_.._etc_passwd", ShellPlugin.sanitizeFileName("/../etc/passwd"));
        assertEquals("download", ShellPlugin.sanitizeFileName(".."));
        assertEquals("download", ShellPlugin.sanitizeFileName(null));
    }
}
