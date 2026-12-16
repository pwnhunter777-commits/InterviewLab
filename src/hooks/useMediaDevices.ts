import { useCallback, useEffect, useRef, useState } from 'react';
import { LiveVisualSnapshot, VisualCueTracker } from '../services/mediaAnalysis';

export function useMediaDevices(options: {
  enableCamera: boolean;
  enableMic: boolean;
  visualTrackerRef: React.MutableRefObject<VisualCueTracker>;
  onAudioUnavailable: () => void;
  onCleanupExtras?: () => void;
}) {
  const [hasAudioTrack, setHasAudioTrack] = useState(false);
  const [hasVideoTrack, setHasVideoTrack] = useState(options.enableCamera);
  const [cameraMuted, setCameraMuted] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [attemptKey, setAttemptKey] = useState(0);
  const [mediaWarning, setMediaWarning] = useState<string | null>(null);
  const [visualInitSnap, setVisualInitSnap] = useState<LiveVisualSnapshot>({
    status: options.enableCamera ? 'Initializing MediaPipe...' : 'Unavailable (Camera Off)',
    faceDetected: false,
    centeredGaze: false,
    eyeContactRatio: -1,
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const retryDevices = useCallback(() => {
    setAttemptKey((k) => k + 1);
  }, []);

  const toggleCameraMuted = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) return;
    const videoTracks = stream.getVideoTracks();
    if (videoTracks.length === 0) return;

    setCameraMuted((prev) => {
      const next = !prev;
      videoTracks.forEach((t) => {
        t.enabled = !next;
      });
      return next;
    });
  }, []);

  const toggleMicMuted = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) return;
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) return;

    setMicMuted((prev) => {
      const next = !prev;
      audioTracks.forEach((t) => {
        t.enabled = !next;
      });
      return next;
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setHasAudioTrack(false);
      setHasVideoTrack(false);
      setCameraMuted(false);
      setMicMuted(false);
      setMediaWarning(null);

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      if (!options.enableCamera && !options.enableMic) {
        options.onAudioUnavailable();
        setMediaWarning(
          'Camera and microphone are disabled. Enter or paste your answer in the transcript panel.'
        );
        setVisualInitSnap({
          status: 'Unavailable (Camera Off)',
          faceDetected: false,
          centeredGaze: false,
          eyeContactRatio: -1,
        });
        return;
      }

      const attachStream = async (stream: MediaStream, warning: string | null) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const vTracks = stream.getVideoTracks().length > 0;
        const aTracks = stream.getAudioTracks().length > 0;
        setHasVideoTrack(vTracks);
        setHasAudioTrack(aTracks);
        setMediaWarning(warning);

        if (vTracks) {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => {});
          }
          options.visualTrackerRef.current.init().catch(() => {});
          setVisualInitSnap({
            status: 'Ready (MediaPipe)',
            faceDetected: false,
            centeredGaze: false,
            eyeContactRatio: -1,
          });
        } else {
          setVisualInitSnap({
            status: 'Unavailable (Camera Off)',
            faceDetected: false,
            centeredGaze: false,
            eyeContactRatio: -1,
          });
        }

        if (!aTracks) {
          options.onAudioUnavailable();
        }
      };

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        options.onAudioUnavailable();
        setMediaWarning(
          'Camera and microphone APIs require HTTPS. Continue by typing your answer in the transcript box.'
        );
        setVisualInitSnap({
          status: 'Unavailable (Camera Off)',
          faceDetected: false,
          centeredGaze: false,
          eyeContactRatio: -1,
        });
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: options.enableCamera
              ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }
              : false,
            audio: options.enableMic ? { echoCancellation: true, noiseSuppression: true } : false,
          });
        } catch (firstErr) {
          const errName = firstErr instanceof DOMException ? firstErr.name : '';
          if (errName === 'OverconstrainedError' || errName === 'ConstraintNotSatisfiedError') {
            stream = await navigator.mediaDevices.getUserMedia({
              video: options.enableCamera ? { facingMode: 'user' } : false,
              audio: options.enableMic ? true : false,
            });
          } else {
            throw firstErr;
          }
        }
        await attachStream(stream, null);
      } catch (err) {
        if (options.enableCamera && options.enableMic) {
          try {
            const audioStream = await navigator.mediaDevices.getUserMedia({
              video: false,
              audio: { echoCancellation: true, noiseSuppression: true },
            });
            await attachStream(
              audioStream,
              'Camera unavailable or blocked. Continuing with microphone audio only — visual cues are disabled.'
            );
            return;
          } catch (audioErr) {
            const audioMsg = audioErr instanceof Error ? audioErr.message : 'Microphone unavailable.';
            const isDenied =
              (audioErr instanceof DOMException &&
                (audioErr.name === 'NotAllowedError' || audioErr.name === 'PermissionDeniedError')) ||
              /denied/i.test(audioMsg);
            if (!cancelled) {
              options.onAudioUnavailable();
              setHasAudioTrack(false);
              setHasVideoTrack(false);
              setVisualInitSnap({
                status: 'Unavailable (Camera Off)',
                faceDetected: false,
                centeredGaze: false,
                eyeContactRatio: -1,
              });
              setMediaWarning(
                isDenied
                  ? 'Camera and microphone permission was denied in Chrome. Allow Camera & Microphone in Chrome site settings (or open the app in its own tab), then click Retry Permissions.'
                  : `Camera and microphone unavailable (${audioMsg}). Type your response below.`
              );
            }
            return;
          }
        }

        const msg = err instanceof Error ? err.message : 'Device access unavailable.';
        const isDenied =
          (err instanceof DOMException &&
            (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) ||
          /denied/i.test(msg);
        if (!cancelled) {
          options.onAudioUnavailable();
          setHasAudioTrack(false);
          setHasVideoTrack(false);
          setVisualInitSnap({
            status: 'Unavailable (Camera Off)',
            faceDetected: false,
            centeredGaze: false,
            eyeContactRatio: -1,
          });
          setMediaWarning(
            isDenied
              ? 'Media permission denied in Chrome. Allow Camera & Microphone in Chrome site settings, then click Retry Permissions.'
              : `Media access unavailable (${msg}). You may continue using the text response box.`
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      options.onCleanupExtras?.();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.enableCamera, options.enableMic, attemptKey]);

  useEffect(() => {
    if (hasVideoTrack && !cameraMuted && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      videoRef.current.play().catch(() => {});
    }
  }, [hasVideoTrack, cameraMuted]);

  return {
    videoRef,
    streamRef,
    hasAudioTrack,
    hasVideoTrack,
    cameraMuted,
    micMuted,
    mediaWarning,
    visualInitSnap,
    toggleCameraMuted,
    toggleMicMuted,
    retryDevices,
  };
}
