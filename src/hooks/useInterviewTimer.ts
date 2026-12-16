import { useCallback, useEffect, useRef, useState } from 'react';

export function useInterviewTimer(options: {
  active: boolean;
  durationSec: number;
  onExpire: () => void;
}) {
  const [secondsLeft, setSecondsLeft] = useState(options.durationSec);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const accumulatedMsRef = useRef<number>(0);
  const runStartMsRef = useRef<number | null>(null);
  const lastAnnouncedRef = useRef<number | null>(null);
  const expiredRef = useRef<boolean>(false);
  const onExpireRef = useRef(options.onExpire);
  onExpireRef.current = options.onExpire;

  const reset = useCallback(
    (nextDurationSec = options.durationSec) => {
      accumulatedMsRef.current = 0;
      runStartMsRef.current = null;
      lastAnnouncedRef.current = null;
      expiredRef.current = false;
      setIsPaused(false);
      setElapsedSec(0);
      setSecondsLeft(nextDurationSec);
      setAnnouncement('');
    },
    [options.durationSec]
  );

  const pause = useCallback(() => {
    if (!options.active || isPaused) return;
    if (runStartMsRef.current !== null) {
      accumulatedMsRef.current += Date.now() - runStartMsRef.current;
      runStartMsRef.current = null;
    }
    setIsPaused(true);
  }, [options.active, isPaused]);

  const resume = useCallback(() => {
    if (!options.active || !isPaused) return;
    runStartMsRef.current = Date.now();
    setIsPaused(false);
  }, [options.active, isPaused]);

  useEffect(() => {
    if (!options.active) {
      if (runStartMsRef.current !== null) {
        accumulatedMsRef.current += Date.now() - runStartMsRef.current;
        runStartMsRef.current = null;
      }
      return;
    }

    if (isPaused) {
      return;
    }

    if (runStartMsRef.current === null) {
      runStartMsRef.current = Date.now();
    }

    const interval = window.setInterval(() => {
      const currentRunMs = runStartMsRef.current !== null ? Date.now() - runStartMsRef.current : 0;
      const totalMs = accumulatedMsRef.current + currentRunMs;
      const elapsed = Math.floor(totalMs / 1000);
      setElapsedSec(elapsed);

      const remaining = Math.max(0, options.durationSec - elapsed);
      setSecondsLeft(remaining);

      if ((remaining === 30 || remaining === 10) && lastAnnouncedRef.current !== remaining) {
        lastAnnouncedRef.current = remaining;
        setAnnouncement(`${remaining} seconds remaining`);
      }

      if (remaining <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        onExpireRef.current();
      }
    }, 250);

    return () => clearInterval(interval);
  }, [options.active, options.durationSec, isPaused]);

  return {
    secondsLeft,
    elapsedSec,
    isPaused,
    announcement,
    setAnnouncement,
    pause,
    resume,
    reset,
  };
}
