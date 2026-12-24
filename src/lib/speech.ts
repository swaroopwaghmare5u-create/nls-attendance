import { Capacitor, registerPlugin } from '@capacitor/core';

interface NativeVoicePluginInterface {
  listen(options?: { language?: string; prompt?: string }): Promise<{
    ok: boolean;
    text?: string;
    reason?: 'permission_denied' | 'no_service' | 'no_speech' | 'cancelled';
    message?: string;
  }>;
  openAppSettings(): Promise<{ ok: boolean }>;
}

const NativeVoice = registerPlugin<NativeVoicePluginInterface>('NativeVoice');

export interface DictationSession {
  stop: () => Promise<void>;
}

/**
 * Cross-platform Speech-to-Text helper:
 * - On Android APK: uses our custom NativeVoicePlugin (explicitly requests RECORD_AUDIO
 *   runtime permission + launches official Google/Samsung Voice Recognizer dialog with
 *   real mic waveform — never gets stuck on "Listening...").
 * - On Web / Chrome / iPhone Safari: uses Web Speech API with clear error reporting.
 */
export async function startSpeechDictation({
  lang = 'en-IN',
  onFinal,
  onPartial,
  onListeningChange,
  onError,
}: {
  lang?: string;
  onFinal: (text: string) => void;
  onPartial?: (text: string) => void;
  onListeningChange: (listening: boolean) => void;
  onError: (message: string) => void;
}): Promise<DictationSession | null> {
  // 1) Native Android APK path (100% reliable permission popup + OS voice input)
  if (Capacitor.isNativePlatform()) {
    onListeningChange(true);
    onPartial?.('');
    try {
      const res = await NativeVoice.listen({
        language: lang,
        prompt: 'Speak clearly now...',
      });
      onListeningChange(false);
      onPartial?.('');
      if (res?.ok && res.text?.trim()) {
        onFinal(res.text.trim());
      } else if (res?.reason === 'permission_denied') {
        onError(
          res.message ||
            'Microphone permission denied. Enable Microphone in Android Settings → Apps → NLS Attendance.'
        );
      } else if (res?.reason === 'no_service' || res?.reason === 'no_speech') {
        if (res.message) onError(res.message);
      }
      // Note: 'cancelled' means user pressed back/closed popup — stay quiet cleanly.
    } catch (err: any) {
      onListeningChange(false);
      onPartial?.('');
      onError(
        err?.message
          ? `Mic error: ${err.message}. You can also tap the mic icon on your keyboard.`
          : 'Could not open microphone. Please allow Microphone permission and try again.'
      );
    }
    return null;
  }

  // 2) Web browser path (Chrome / Edge / Safari / Desktop)
  const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!SpeechRec) {
    onError('Voice typing is not supported in this browser — use your phone keyboard mic icon.');
    return null;
  }

  try {
    const rec = new SpeechRec();
    let stoppedByUser = false;
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (event: any) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          finalChunk += `${transcript} `;
        } else {
          interim += transcript;
        }
      }
      if (finalChunk.trim()) onFinal(finalChunk.trim());
      onPartial?.(interim.trim());
    };

    rec.onerror = (event: any) => {
      const code = event?.error || '';
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        stoppedByUser = true;
        onError('Microphone access was blocked. Allow mic permission in browser settings and reload.');
      } else if (code === 'audio-capture') {
        stoppedByUser = true;
        onError('No microphone detected on this device.');
      } else if (code === 'network') {
        onError('Internet required for voice typing. Check your connection.');
      } else if (code === 'no-speech') {
        return;
      }
      if (stoppedByUser) {
        onPartial?.('');
        onListeningChange(false);
      }
    };

    rec.onend = () => {
      onPartial?.('');
      onListeningChange(false);
    };

    rec.start();
    onListeningChange(true);

    return {
      stop: async () => {
        stoppedByUser = true;
        try {
          rec.stop();
        } catch {
          // ignore
        }
        onPartial?.('');
        onListeningChange(false);
      },
    };
  } catch (err: any) {
    onListeningChange(false);
    onError(err?.message || 'Microphone could not start. Please allow mic permission.');
    return null;
  }
}

export async function openMicrophoneSettings(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await NativeVoice.openAppSettings();
    } catch {
      // ignore
    }
  }
}
