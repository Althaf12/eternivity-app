package com.eternivity.app;

import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.ModelDownloadListener;
import android.speech.RecognitionListener;
import android.speech.RecognitionSupport;
import android.speech.RecognitionSupportCallback;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import androidx.annotation.NonNull;
import androidx.annotation.RequiresApi;
import java.util.ArrayList;
import java.util.List;

/**
 * Turns speech into text with the phone's own recogniser, for the voice entry in the apps. Android's WebView
 * has none of its own. On Android 12+ it can run on the phone alone; otherwise the phone's speech service does it,
 * which may send the audio to its maker. No audio is kept or sent to Eternivity.
 * SpeechRecognizer works only on the main thread, so every method here must be called there.
 */
final class SpeechListener {

    /** Where the language stands for recognition on the phone. The words are those of speech.ts in the apps. */
    static final String READY = "ready";
    static final String DOWNLOAD = "download";
    static final String NONE = "none";

    interface Events {
        void listening();

        void text(String text);

        void end(String text);

        /** One of SpeechProblem in speech.ts: blocked, no-mic, offline, silent, unavailable, failed. */
        void problem(String problem);
    }

    interface Answer<T> {
        void done(T value);
    }

    /** Give up waiting for the phone's answer about its languages after this long. */
    private static final long SUPPORT_TIMEOUT_MS = 4000;
    private static final long DOWNLOAD_TIMEOUT_MS = 180_000;

    private final Context context;
    private final Handler main = new Handler(Looper.getMainLooper());
    private SpeechRecognizer recognizer;

    SpeechListener(Context context) {
        this.context = context;
    }

    boolean hasOnline() {
        return SpeechRecognizer.isRecognitionAvailable(context);
    }

    private static Intent intent(String lang) {
        return new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
    }

    /** Whether the language can be recognised on the phone alone. */
    void deviceState(String lang, Answer<String> answer) {
        if (Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) {
            answer.done(NONE);
        } else if (Build.VERSION.SDK_INT < 33) {
            // Android 12 cannot say which languages are installed: listening tells
            answer.done(READY);
        } else {
            checkSupport(lang, answer);
        }
    }

    @RequiresApi(33)
    private void checkSupport(String lang, Answer<String> answer) {
        SpeechRecognizer checker = SpeechRecognizer.createOnDeviceSpeechRecognizer(context);
        Once<String> once = new Once<>(value -> {
            checker.destroy();
            answer.done(value);
        });
        main.postDelayed(() -> once.done(NONE), SUPPORT_TIMEOUT_MS);
        checker.checkRecognitionSupport(
            intent(lang),
            context.getMainExecutor(),
            new RecognitionSupportCallback() {
                @Override
                public void onSupportResult(@NonNull RecognitionSupport support) {
                    if (hasLanguage(support.getInstalledOnDeviceLanguages(), lang)) once.done(READY);
                    else if (
                        hasLanguage(support.getSupportedOnDeviceLanguages(), lang) || hasLanguage(support.getPendingOnDeviceLanguages(), lang)
                    ) once.done(DOWNLOAD);
                    else once.done(NONE);
                }

                @Override
                public void onError(int error) {
                    once.done(NONE);
                }
            }
        );
    }

    /** "en-IN" and "en_in" are the same language. */
    static boolean hasLanguage(List<String> languages, String lang) {
        for (String l : languages) {
            if (l.replace('_', '-').equalsIgnoreCase(lang)) return true;
        }
        return false;
    }

    /** Fetches the language for use on the phone. Android 13 only starts it; Android 14 also reports the end. */
    void download(String lang, Answer<Boolean> answer) {
        if (Build.VERSION.SDK_INT < 33) {
            answer.done(false);
            return;
        }
        SpeechRecognizer loader = SpeechRecognizer.createOnDeviceSpeechRecognizer(context);
        Once<Boolean> once = new Once<>(value -> {
            loader.destroy();
            answer.done(value);
        });
        if (Build.VERSION.SDK_INT >= 34) {
            main.postDelayed(() -> once.done(false), DOWNLOAD_TIMEOUT_MS);
            loader.triggerModelDownload(
                intent(lang),
                context.getMainExecutor(),
                new ModelDownloadListener() {
                    @Override
                    public void onProgress(int completedPercent) {}

                    @Override
                    public void onSuccess() {
                        once.done(true);
                    }

                    @Override
                    public void onScheduled() {
                        // Android will fetch it later, on its own terms
                        once.done(false);
                    }

                    @Override
                    public void onError(int error) {
                        once.done(false);
                    }
                }
            );
        } else {
            loader.triggerModelDownload(intent(lang));
            pollUntilReady(lang, System.currentTimeMillis() + DOWNLOAD_TIMEOUT_MS, once);
        }
    }

    @RequiresApi(33)
    private void pollUntilReady(String lang, long until, Once<Boolean> once) {
        main.postDelayed(
            () ->
                checkSupport(lang, state -> {
                    if (READY.equals(state)) once.done(true);
                    else if (System.currentTimeMillis() > until) once.done(false);
                    else pollUntilReady(lang, until, once);
                }),
            3000
        );
    }

    /** Listens for one turn: until a pause, or stop(). Ends with exactly one of end or problem. */
    void listen(String lang, boolean onDevice, Events events) {
        cancel();
        if (onDevice && Build.VERSION.SDK_INT >= 31) recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(context);
        else if (!onDevice && hasOnline()) recognizer = SpeechRecognizer.createSpeechRecognizer(context);
        else {
            // Never fall back to the online service when the user asked for the phone alone
            events.problem("unavailable");
            return;
        }
        final SpeechRecognizer mine = recognizer;
        mine.setRecognitionListener(
            new RecognitionListener() {
                private String heard = "";
                private boolean over;

                private void finish() {
                    over = true;
                    mine.destroy();
                    if (recognizer == mine) recognizer = null;
                }

                @Override
                public void onReadyForSpeech(Bundle params) {
                    if (!over) events.listening();
                }

                @Override
                public void onPartialResults(Bundle results) {
                    String text = best(results);
                    if (over || text.isEmpty()) return;
                    heard = text;
                    events.text(text);
                }

                @Override
                public void onResults(Bundle results) {
                    if (over) return;
                    finish();
                    String text = best(results);
                    if (text.isEmpty()) text = heard;
                    if (text.isEmpty()) events.problem("silent");
                    else events.end(text);
                }

                @Override
                public void onError(int error) {
                    if (over) return;
                    finish();
                    // What was already understood is worth more than the error after it
                    if (!heard.isEmpty()) events.end(heard);
                    else events.problem(problemFor(error));
                }

                @Override
                public void onBeginningOfSpeech() {}

                @Override
                public void onRmsChanged(float rmsdB) {}

                @Override
                public void onBufferReceived(byte[] buffer) {}

                @Override
                public void onEndOfSpeech() {}

                @Override
                public void onEvent(int eventType, Bundle params) {}
            }
        );
        mine.startListening(intent(lang));
    }

    private static String best(Bundle results) {
        ArrayList<String> texts = results == null ? null : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return texts == null || texts.isEmpty() || texts.get(0) == null ? "" : texts.get(0).trim();
    }

    static String problemFor(int error) {
        switch (error) {
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "blocked";
            case SpeechRecognizer.ERROR_AUDIO:
                return "no-mic";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                return "offline";
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "silent";
            case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED:
            case SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE:
                return "unavailable";
            default:
                return "failed";
        }
    }

    /** Ends the turn and keeps what was heard: the recogniser still sends its results. */
    void stop() {
        if (recognizer != null) recognizer.stopListening();
    }

    /** Ends the turn and drops it. */
    void cancel() {
        if (recognizer == null) return;
        recognizer.destroy();
        recognizer = null;
    }

    /** Passes on the first answer only. */
    private static final class Once<T> implements Answer<T> {

        private final Answer<T> answer;
        private boolean done;

        Once(Answer<T> answer) {
            this.answer = answer;
        }

        @Override
        public void done(T value) {
            if (done) return;
            done = true;
            answer.done(value);
        }
    }
}
