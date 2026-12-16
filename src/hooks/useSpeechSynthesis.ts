import { useCallback, useEffect, useState } from 'react';
import { InterviewLanguage } from '../types/interview';

export function useSpeechSynthesis(language: InterviewLanguage = 'en') {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>('');

  useEffect(() => {
    if (!supported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(list);
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      window.speechSynthesis.cancel();
    };
  }, [supported]);

  const stop = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [supported]);

  const speak = useCallback(
    (text: string, force = false) => {
      if (!supported || !text.trim()) return;
      if (muted && !force) return;

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const targetPrefix = language === 'ta' ? 'ta' : 'en';
      utterance.lang = language === 'ta' ? 'ta-IN' : 'en-US';

      const chosen =
        voices.find((v) => v.voiceURI === selectedVoiceUri) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix));
      if (chosen) {
        utterance.voice = chosen;
      }

      utterance.rate = 1.0;
      utterance.onstart = () => setSpeaking(true);
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utterance);
    },
    [supported, muted, language, voices, selectedVoiceUri]
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (next) stop();
      return next;
    });
  }, [stop]);

  const matchingVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(language === 'ta' ? 'ta' : 'en')
  );

  return {
    supported,
    muted,
    speaking,
    voices: matchingVoices.length > 0 ? matchingVoices : voices,
    selectedVoiceUri,
    setSelectedVoiceUri,
    speak,
    stop,
    toggleMute,
  };
}
