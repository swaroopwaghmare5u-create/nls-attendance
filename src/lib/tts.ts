/**
 * Cross-Platform Text-to-Speech (Native Android APK + Web / iPhone Safari)
 * - Uses @capacitor-community/text-to-speech inside the Android APK so
 *   "Hear in English" & "Hear in Marathi" work reliably (Android WebView lacks window.speechSynthesis).
 * - Falls back cleanly to window.speechSynthesis on web browsers & iPhone Safari.
 */
import { Capacitor } from '@capacitor/core';

let nativeTtsLoaded: any = null;

async function getNativeTts() {
  if (!Capacitor.isNativePlatform()) return null;
  if (!nativeTtsLoaded) {
    const mod = await import('@capacitor-community/text-to-speech');
    nativeTtsLoaded = mod.TextToSpeech;
  }
  return nativeTtsLoaded;
}

export async function stopSpeaking(): Promise<void> {
  try {
    const native = await getNativeTts();
    if (native) {
      await native.stop();
      return;
    }
  } catch {
    // ignore
  }
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
}

export async function speakText(
  text: string,
  lang: 'en' | 'mr',
  onDone?: () => void
): Promise<{ ok: boolean; error?: string }> {
  await stopSpeaking();
  const locale = lang === 'mr' ? 'mr-IN' : 'en-IN';

  // 1. Native Android TTS inside Capacitor APK
  try {
    const native = await getNativeTts();
    if (native) {
      try {
        await native.speak({
          text,
          lang: locale,
          rate: 0.9,
          pitch: 1.0,
          volume: 1.0,
          category: 'ambient',
        });
      } catch {
        // Fallback to hi-IN / en-US if device lacks mr-IN pack
        await native.speak({
          text,
          lang: lang === 'mr' ? 'hi-IN' : 'en-US',
          rate: 0.9,
          pitch: 1.0,
          volume: 1.0,
        });
      }
      onDone?.();
      return { ok: true };
    }
  } catch (err: any) {
    return {
      ok: false,
      error: lang === 'mr'
        ? 'Marathi speech engine unavailable on this phone — install Google Speech Services or try English.'
        : `Audio failed: ${err?.message || 'TTS unavailable'}`,
    };
  }

  // 2. Web / iPhone Safari SpeechSynthesis fallback
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { ok: false, error: 'Audio playback is not supported in this browser.' };
  }

  return new Promise((resolve) => {
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = locale;
    utter.rate = 0.9;
    utter.onend = () => {
      onDone?.();
    };
    utter.onerror = () => {
      onDone?.();
    };
    const voices = window.speechSynthesis.getVoices();
    const match = voices.find((v) =>
      lang === 'mr'
        ? v.lang.toLowerCase().startsWith('mr') || v.lang.toLowerCase().startsWith('hi')
        : v.lang.toLowerCase().startsWith('en-in') || v.lang.toLowerCase().startsWith('en')
    );
    if (match) utter.voice = match;
    window.speechSynthesis.speak(utter);
    resolve({ ok: true });
  });
}
