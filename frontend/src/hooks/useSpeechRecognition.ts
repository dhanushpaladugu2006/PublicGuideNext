import { useCallback, useEffect, useRef, useState } from 'react';
import { Language } from '../types';

export type SpeechLangCode = 'en-IN' | 'te-IN';

export type SpeechStatus =
  | 'idle'
  | 'requesting-permission'
  | 'listening'
  | 'voice-detected'
  | 'transcribing'
  | 'completed'
  | 'error';

export type SpeechErrorCode =
  | 'unsupported-browser'
  | 'insecure-context'
  | 'permission-denied'
  | 'audio-capture'
  | 'no-speech'
  | 'no-match'
  | 'network'
  | 'language-not-supported'
  | 'aborted'
  | 'unknown';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultListLike extends never
    ? never
    : SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: ((ev: Event) => void) | null;
  onaudiostart: ((ev: Event) => void) | null;
  onsoundstart: ((ev: Event) => void) | null;
  onspeechstart: ((ev: Event) => void) | null;
  onspeechend: ((ev: Event) => void) | null;
  onaudioend: ((ev: Event) => void) | null;
  onnomatch: ((ev: Event) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: ((ev: Event) => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export interface StartListeningOptions {
  baseText?: string;
  continuous?: boolean;
  onTranscriptUpdate?: (combinedText: string, hasInterim: boolean) => void;
  onFinalStop?: (finalSessionText: string, combinedText: string) => void;
  onCancel?: (restoredBaseText: string) => void;
}

export interface UseSpeechRecognitionResult {
  isSupported: boolean;
  isSecureContext: boolean;
  isListening: boolean;
  status: SpeechStatus;
  speechLang: SpeechLangCode;
  setSpeechLang: (lang: SpeechLangCode) => void;
  micLabel: string | null;
  interimText: string;
  error: string | null;
  errorCode: SpeechErrorCode | null;
  clearError: () => void;
  startListening: (options?: StartListeningOptions) => void;
  stopListening: () => void;
  cancelListening: () => void;
}

function mergeSegments(baseText: string, spokenText: string): string {
  const base = baseText.trimEnd();
  const spoken = spokenText.trim();
  if (!spoken) return baseText;
  if (!base) return spoken;
  const needsSpace = !/\s$/.test(baseText);
  return needsSpace ? `${base} ${spoken}` : `${base}${spoken}`;
}

interface MappedSpeechError {
  code: SpeechErrorCode;
  message: string;
}

function mapRecognitionError(
  rawCode: string,
  speechLang: SpeechLangCode,
  context: {
    audioStarted: boolean;
    speechStarted: boolean;
    micLabel: string | null;
    trackMuted: boolean;
  }
): MappedSpeechError {
  const langLabel = speechLang === 'te-IN' ? 'Telugu (te-IN)' : 'English (en-IN)';
  const micSuffix = context.micLabel ? ` (Active input: "${context.micLabel}")` : '';

  switch (rawCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return {
        code: 'permission-denied',
        message:
          'Microphone permission is blocked or denied. Click the site settings icon next to the browser address bar to allow Microphone access (and verify Windows Privacy → Microphone), then try again.',
      };
    case 'audio-capture':
      return {
        code: 'audio-capture',
        message:
          `No active microphone signal could be captured${micSuffix}. Verify your microphone is connected, unmuted, and set as the default input in Windows Sound Settings.`,
      };
    case 'no-speech':
      if (!context.audioStarted) {
        return {
          code: 'no-speech',
          message:
            `Microphone audio stream did not start${micSuffix}. Check that your mic is not muted, disconnected, or locked by another application, then try again.`,
        };
      }
      if (context.trackMuted) {
        return {
          code: 'no-speech',
          message:
            `Microphone appears muted at hardware or OS level${micSuffix}. Unmute your microphone and try speaking again.`,
        };
      }
      return {
        code: 'no-speech',
        message:
          `No speech was detected on your microphone${micSuffix}. Speak clearly close to the mic, confirm the right Windows input device is selected, or click Retry.`,
      };
    case 'network':
      return {
        code: 'network',
        message:
          'Browser speech recognition could not reach its online speech service. Check your internet connection or try Google Chrome with an active connection, or type directly below.',
      };
    case 'language-not-supported':
      return {
        code: 'language-not-supported',
        message:
          `Voice recognition for ${langLabel} is not supported by this browser or OS speech engine. Switch language if needed or type your question directly.`,
      };
    case 'aborted':
      return {
        code: 'aborted',
        message: 'Voice recording stopped before capturing speech. Click the microphone to try again.',
      };
    default:
      return {
        code: 'unknown',
        message: `Voice recognition encountered an error (${rawCode}). Please try again or type your question.`,
      };
  }
}

function mapMediaDeviceError(err: unknown): MappedSpeechError {
  const name = err instanceof DOMException || err instanceof Error ? err.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return {
        code: 'permission-denied',
        message:
          'Microphone permission was denied. Allow microphone access in your browser site settings and Windows Privacy settings, then click the microphone again.',
      };
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return {
        code: 'audio-capture',
        message:
          'No microphone device was found. Connect or enable an audio input device in Windows Sound Settings and try again.',
      };
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return {
        code: 'audio-capture',
        message:
          'Microphone could not be opened because it is in use by another app or unavailable. Close other calling/recording apps and try again.',
      };
    default:
      return {
        code: 'audio-capture',
        message:
          'Unable to access your microphone device. Verify microphone permissions and audio settings, then retry.',
      };
  }
}

function detachHandlers(rec: SpeechRecognitionLike | null): void {
  if (!rec) return;
  rec.onstart = null;
  rec.onaudiostart = null;
  rec.onsoundstart = null;
  rec.onspeechstart = null;
  rec.onspeechend = null;
  rec.onaudioend = null;
  rec.onnomatch = null;
  rec.onresult = null;
  rec.onerror = null;
  rec.onend = null;
}

export function useSpeechRecognition(appLanguage: Language): UseSpeechRecognitionResult {
  const isSupported = getSpeechRecognitionConstructor() !== null;
  const isSecureContext =
    typeof window !== 'undefined' ? window.isSecureContext !== false : true;

  const [status, setStatus] = useState<SpeechStatus>('idle');
  const [overrideLang, setOverrideLang] = useState<{
    forAppLang: Language;
    lang: SpeechLangCode;
  } | null>(null);
  const defaultLang: SpeechLangCode = appLanguage === 'te' ? 'te-IN' : 'en-IN';
  const speechLang: SpeechLangCode =
    overrideLang && overrideLang.forAppLang === appLanguage ? overrideLang.lang : defaultLang;
  const [micLabel, setMicLabel] = useState<string | null>(null);
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<SpeechErrorCode | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const sessionIdRef = useRef<number>(0);

  const baseTextRef = useRef<string>('');
  const finalTranscriptRef = useRef<string>('');
  const hadTranscriptOutputRef = useRef<boolean>(false);
  const optionsRef = useRef<StartListeningOptions>({});
  const cancelledRef = useRef<boolean>(false);
  const stoppedByUserRef = useRef<boolean>(false);
  const errorOccurredRef = useRef<boolean>(false);
  const audioStartedRef = useRef<boolean>(false);
  const speechStartedRef = useRef<boolean>(false);
  const trackMutedRef = useRef<boolean>(false);
  const micLabelRef = useRef<string | null>(null);

  const isListening =
    status === 'requesting-permission' ||
    status === 'listening' ||
    status === 'voice-detected' ||
    status === 'transcribing';

  const stopProbeStream = useCallback(() => {
    const stream = activeStreamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      activeStreamRef.current = null;
    }
  }, []);

  const releaseRecognition = useCallback(() => {
    const rec = recognitionRef.current;
    if (rec) {
      detachHandlers(rec);
      recognitionRef.current = null;
    }
  }, []);

  const setSpeechLang = useCallback(
    (nextLang: SpeechLangCode) => {
      setOverrideLang({ forAppLang: appLanguage, lang: nextLang });
    },
    [appLanguage]
  );

  // Cleanup active speech session and probe streams on unmount
  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      cancelledRef.current = true;
      stopProbeStream();
      const rec = recognitionRef.current;
      if (rec) {
        detachHandlers(rec);
        try {
          rec.abort();
        } catch {
          // Ignore cleanup errors
        }
        recognitionRef.current = null;
      }
    };
  }, [stopProbeStream]);

  const clearError = useCallback(() => {
    setError(null);
    setErrorCode(null);
    setStatus((prev) => (prev === 'error' || prev === 'completed' ? 'idle' : prev));
  }, []);

  const cancelListening = useCallback(() => {
    sessionIdRef.current += 1;
    cancelledRef.current = true;
    stoppedByUserRef.current = true;
    stopProbeStream();

    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.abort();
      } catch {
        // Ignore abort errors
      }
      releaseRecognition();
    }

    setStatus('idle');
    setInterimText('');
    setError(null);
    setErrorCode(null);
    optionsRef.current.onCancel?.(baseTextRef.current);
  }, [releaseRecognition, stopProbeStream]);

  const stopListening = useCallback(() => {
    stoppedByUserRef.current = true;
    stopProbeStream();

    const rec = recognitionRef.current;
    if (!rec) {
      // Stopped while still requesting permission before SpeechRecognition started
      sessionIdRef.current += 1;
      setStatus('idle');
      setInterimText('');
      return;
    }

    try {
      rec.stop();
    } catch {
      releaseRecognition();
      setStatus('idle');
      setInterimText('');
    }
  }, [releaseRecognition, stopProbeStream]);

  const startListening = useCallback(
    (options: StartListeningOptions = {}) => {
      const Ctor = getSpeechRecognitionConstructor();
      if (!Ctor) {
        setStatus('error');
        setErrorCode('unsupported-browser');
        setError(
          'Voice-to-text requires Web Speech API support (recommended: Google Chrome or Microsoft Edge). You can type your question directly.'
        );
        return;
      }

      if (!isSecureContext) {
        setStatus('error');
        setErrorCode('insecure-context');
        setError(
          'Microphone voice input requires HTTPS or localhost. Open PublicGuide via localhost or HTTPS to enable voice recognition.'
        );
        return;
      }

      // Cleanly tear down any existing recognition session before starting a fresh one
      sessionIdRef.current += 1;
      const mySessionId = sessionIdRef.current;

      stopProbeStream();
      if (recognitionRef.current) {
        try {
          detachHandlers(recognitionRef.current);
          recognitionRef.current.abort();
        } catch {
          // Ignore stale abort error
        }
        recognitionRef.current = null;
      }

      optionsRef.current = options;
      baseTextRef.current = options.baseText ?? '';
      finalTranscriptRef.current = '';
      hadTranscriptOutputRef.current = false;
      cancelledRef.current = false;
      stoppedByUserRef.current = false;
      errorOccurredRef.current = false;
      audioStartedRef.current = false;
      speechStartedRef.current = false;
      trackMutedRef.current = false;

      setError(null);
      setErrorCode(null);
      setInterimText('');
      setStatus('requesting-permission');

      const launchSpeechRecognizer = () => {
        if (mySessionId !== sessionIdRef.current || cancelledRef.current) {
          return;
        }

        const rec = new Ctor();
        rec.lang = speechLang;
        rec.continuous = options.continuous ?? true;
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        recognitionRef.current = rec;

        rec.onstart = () => {
          if (mySessionId !== sessionIdRef.current || cancelledRef.current) return;
          setStatus('listening');
        };

        rec.onaudiostart = () => {
          if (mySessionId !== sessionIdRef.current || cancelledRef.current) return;
          audioStartedRef.current = true;
          setStatus((prev) => (prev === 'requesting-permission' ? 'listening' : prev));
        };

        rec.onsoundstart = () => {
          if (mySessionId !== sessionIdRef.current || cancelledRef.current) return;
          setStatus((prev) => (prev === 'transcribing' ? prev : 'voice-detected'));
        };

        rec.onspeechstart = () => {
          if (mySessionId !== sessionIdRef.current || cancelledRef.current) return;
          speechStartedRef.current = true;
          setStatus((prev) => (prev === 'transcribing' ? prev : 'voice-detected'));
        };

        rec.onspeechend = () => {
          if (mySessionId !== sessionIdRef.current || cancelledRef.current) return;
          setInterimText('');
        };

        rec.onaudioend = () => {
          // Finalization happens in onend once all results flush
        };

        rec.onnomatch = () => {
          if (mySessionId !== sessionIdRef.current || cancelledRef.current) return;
          errorOccurredRef.current = true;
          setErrorCode('no-match');
          setError(
            'Speech was detected, but the words could not be matched. Try speaking clearly closer to the microphone.'
          );
          setStatus('error');
        };

        rec.onresult = (event: SpeechRecognitionEventLike) => {
          if (mySessionId !== sessionIdRef.current || cancelledRef.current) return;

          let finalChunk = '';
          let interimChunk = '';

          for (let i = 0; i < event.results.length; i += 1) {
            const res = event.results[i];
            const transcript = res?.[0]?.transcript ?? '';
            if (!transcript) continue;
            if (res.isFinal) {
              finalChunk += `${finalChunk ? ' ' : ''}${transcript.trim()}`;
            } else {
              interimChunk += `${interimChunk ? ' ' : ''}${transcript.trim()}`;
            }
          }

          finalTranscriptRef.current = finalChunk.trim();
          const trimmedInterim = interimChunk.trim();
          setInterimText(trimmedInterim);

          const spokenText = `${finalTranscriptRef.current}${
            trimmedInterim ? `${finalTranscriptRef.current ? ' ' : ''}${trimmedInterim}` : ''
          }`.trim();

          if (spokenText) {
            hadTranscriptOutputRef.current = true;
            setError(null);
            setErrorCode(null);
            setStatus(trimmedInterim ? 'transcribing' : 'voice-detected');
            const combined = mergeSegments(baseTextRef.current, spokenText);
            optionsRef.current.onTranscriptUpdate?.(combined, Boolean(trimmedInterim));
          }
        };

        rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
          if (mySessionId !== sessionIdRef.current || cancelledRef.current) return;

          // If user explicitly stopped and got aborted, let onend finalize normally
          if (event.error === 'aborted' && stoppedByUserRef.current) {
            return;
          }

          // In continuous mode, a silence timeout *after* real final words were already captured
          // should complete cleanly with the captured speech instead of claiming "no speech detected"
          if (event.error === 'no-speech' && finalTranscriptRef.current.trim().length > 0) {
            return;
          }

          errorOccurredRef.current = true;
          const mapped = mapRecognitionError(event.error, speechLang, {
            audioStarted: audioStartedRef.current,
            speechStarted: speechStartedRef.current,
            micLabel: micLabelRef.current,
            trackMuted: trackMutedRef.current,
          });
          setErrorCode(mapped.code);
          setError(mapped.message);
          setInterimText('');
          setStatus('error');
        };

        rec.onend = () => {
          if (mySessionId !== sessionIdRef.current) return;

          releaseRecognition();
          setInterimText('');

          if (cancelledRef.current) {
            setStatus('idle');
            optionsRef.current.onCancel?.(baseTextRef.current);
            return;
          }

          const finalSession = finalTranscriptRef.current.trim();
          if (finalSession) {
            const combinedFinal = mergeSegments(baseTextRef.current, finalSession);
            optionsRef.current.onTranscriptUpdate?.(combinedFinal, false);
            if (!errorOccurredRef.current) {
              setStatus('completed');
            }
            optionsRef.current.onFinalStop?.(finalSession, combinedFinal);
          } else if (errorOccurredRef.current) {
            // Preserve user's existing or manually typed text; do not overwrite composer
            setStatus('error');
          } else {
            setStatus('idle');
          }
        };

        try {
          rec.start();
        } catch (err: unknown) {
          if (mySessionId !== sessionIdRef.current) return;
          releaseRecognition();
          errorOccurredRef.current = true;
          setStatus('error');
          setErrorCode('unknown');
          setError(
            err instanceof Error
              ? `Could not start voice recognition: ${err.message}`
              : 'Could not start voice recognition.'
          );
        }
      };

      const preflightAndStart = async () => {
        if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
          try {
            const stream = await navigator.mediaDevices.getUserMedia({
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
            });

            if (mySessionId !== sessionIdRef.current || cancelledRef.current) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }

            activeStreamRef.current = stream;
            const tracks = stream.getAudioTracks();
            if (tracks.length === 0) {
              stopProbeStream();
              errorOccurredRef.current = true;
              setStatus('error');
              setErrorCode('audio-capture');
              setError(
                'Microphone stream opened with zero active audio channels. Check Windows Sound Settings.'
              );
              return;
            }

            const primaryTrack = tracks[0];
            trackMutedRef.current = primaryTrack.muted === true;
            let detectedLabel = primaryTrack.label?.trim() || null;

            if (!detectedLabel && navigator.mediaDevices.enumerateDevices) {
              try {
                const devices = await navigator.mediaDevices.enumerateDevices();
                const inputs = devices.filter((d) => d.kind === 'audioinput');
                detectedLabel = inputs[0]?.label?.trim() || (inputs.length > 0 ? 'Default Microphone' : null);
              } catch {
                // Ignore enumerateDevices errors
              }
            }

            if (mySessionId !== sessionIdRef.current || cancelledRef.current) {
              stopProbeStream();
              return;
            }

            micLabelRef.current = detectedLabel;
            setMicLabel(detectedLabel);

            // Release probe MediaStream immediately before starting SpeechRecognition
            // so Windows audio drivers do not block exclusive/shared capture access.
            stopProbeStream();
          } catch (err: unknown) {
            if (mySessionId !== sessionIdRef.current || cancelledRef.current) return;
            stopProbeStream();
            errorOccurredRef.current = true;
            const mapped = mapMediaDeviceError(err);
            setStatus('error');
            setErrorCode(mapped.code);
            setError(mapped.message);
            return;
          }
        }

        launchSpeechRecognizer();
      };

      void preflightAndStart();
    },
    [isSecureContext, releaseRecognition, speechLang, stopProbeStream]
  );

  return {
    isSupported,
    isSecureContext,
    isListening,
    status,
    speechLang,
    setSpeechLang,
    micLabel,
    interimText,
    error,
    errorCode,
    clearError,
    startListening,
    stopListening,
    cancelListening,
  };
}
