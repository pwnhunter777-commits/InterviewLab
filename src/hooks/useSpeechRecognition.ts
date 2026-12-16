import { useRef, useState } from 'react';
import { InterviewLanguage } from '../types/interview';

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function useSpeechRecognition() {
  const speechRecRef = useRef<SpeechRecognitionInstance | null>(null);
  const committedRef = useRef<string>('');
  const liveTextRef = useRef<string>('');
  const fatalErrorRef = useRef<boolean>(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  const stop = () => {
    if (speechRecRef.current) {
      const activeRec = speechRecRef.current;
      speechRecRef.current = null;
      activeRec.onend = null;
      try {
        activeRec.stop();
      } catch {
        // ignore
      }
    }
  };

  const resetText = () => {
    committedRef.current = '';
    liveTextRef.current = '';
    fatalErrorRef.current = false;
    setSpeechNotice(null);
  };

  const start = (options: {
    enabled: boolean;
    language: InterviewLanguage;
    isStillRecording: () => boolean;
    onTranscriptUpdate: (text: string) => void;
  }) => {
    const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
    if (!options.enabled || isAndroid) return;

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setSpeechNotice('Live browser captions unavailable here; Gemini will transcribe after you stop.');
      return;
    }

    fatalErrorRef.current = false;
    committedRef.current = '';
    liveTextRef.current = '';
    setSpeechNotice(null);
    let restartCount = 0;

    const spawn = () => {
      if (!options.isStillRecording() || fatalErrorRef.current) return;
      try {
        const rec = new SpeechRec() as SpeechRecognitionInstance;
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = options.language === 'ta' ? 'ta-IN' : navigator.language || 'en-US';

        let sessionFinalText = '';

        rec.onresult = (event) => {
          let finals = '';
          let interim = '';
          for (let i = 0; i < event.results.length; i++) {
            const chunk = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finals += chunk + ' ';
            } else {
              interim += chunk + ' ';
            }
          }
          sessionFinalText = finals.trim();
          const combined = [committedRef.current, sessionFinalText, interim.trim()]
            .filter(Boolean)
            .join(' ')
            .trim();
          liveTextRef.current = combined;
          options.onTranscriptUpdate(combined);
        };

        rec.onerror = (ev) => {
          const errCode = ev?.error || '';
          if (
            errCode === 'not-allowed' ||
            errCode === 'service-not-allowed' ||
            errCode === 'audio-capture' ||
            errCode === 'aborted' ||
            errCode === 'network'
          ) {
            fatalErrorRef.current = true;
            setSpeechNotice(
              'Live speech captions paused by browser; full audio is still recording for Gemini transcription.'
            );
          }
        };

        rec.onend = () => {
          if (sessionFinalText) {
            committedRef.current = [committedRef.current, sessionFinalText]
              .filter(Boolean)
              .join(' ')
              .trim();
          }
          if (options.isStillRecording() && !fatalErrorRef.current && restartCount < 3) {
            restartCount += 1;
            spawn();
          }
        };

        rec.start();
        speechRecRef.current = rec;
      } catch {
        setSpeechNotice('Live captions unavailable; Gemini will transcribe your recorded audio.');
      }
    };

    spawn();
  };

  return {
    start,
    stop,
    resetText,
    liveTextRef,
    speechNotice,
  };
}
