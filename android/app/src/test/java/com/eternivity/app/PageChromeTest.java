package com.eternivity.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class PageChromeTest {

    @Test
    public void parsesColoursFromEvaluateJavascript() {
        assertEquals(Integer.valueOf(0xFF060E1C), PageChrome.parseColor("\"rgb(6, 14, 28)\""));
        assertEquals(Integer.valueOf(0xFFF6F5FB), PageChrome.parseColor("\"rgba(246, 245, 251, 1)\""));
        assertEquals(Integer.valueOf(0xFF0A0F1A), PageChrome.parseColor("\"#0a0f1a\""));
        assertEquals(Integer.valueOf(0xFFFFFFFF), PageChrome.parseColor("\"#fff\""));
        assertNull(PageChrome.parseColor("\"\""));
        assertNull(PageChrome.parseColor("null"));
        assertNull(PageChrome.parseColor("\"transparent\""));
    }

    @Test
    public void lightPagesGetDarkIcons() {
        assertTrue(PageChrome.luminance(0xFFF6F5FB) > 0.55); // Expense Tracker
        assertTrue(PageChrome.luminance(0xFFF3F7F8) > 0.55); // Task Reminder
        assertTrue(PageChrome.luminance(0xFF060E1C) < 0.55); // Cricket Scorer
        assertTrue(PageChrome.luminance(PageChrome.NIGHT) < 0.55);
    }
}
