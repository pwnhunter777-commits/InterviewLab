import React from 'react';
import { Camera, Eye, Mic, MicOff, Video, VideoOff } from 'lucide-react';
import { LiveAudioSnapshot, LiveVisualSnapshot } from '../../services/mediaAnalysis';

interface LiveSensorMonitorProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  hasVideoTrack: boolean;
  hasAudioTrack: boolean;
  cameraMuted?: boolean;
  micMuted?: boolean;
  onToggleCamera?: () => void;
  onToggleMic?: () => void;
  isRecording: boolean;
  isPaused?: boolean;
  elapsedRecordingSec: number;
  audioSnap: LiveAudioSnapshot;
  visualSnap: LiveVisualSnapshot;
  formatTimer: (sec: number) => string;
}

export const LiveSensorMonitor: React.FC<LiveSensorMonitorProps> = ({
  videoRef,
  hasVideoTrack,
  hasAudioTrack,
  cameraMuted = false,
  micMuted = false,
  onToggleCamera,
  onToggleMic,
  isRecording,
  isPaused = false,
  elapsedRecordingSec,
  audioSnap,
  visualSnap,
  formatTimer,
}) => {
  const effectiveVideoOn = hasVideoTrack && !cameraMuted;
  const effectiveMicOn = hasAudioTrack && !micMuted;

  return (
    <div className="bg-surface border border-line rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">
          Webcam &amp; Sensor Monitor
        </h3>
        {isRecording ? (
          isPaused ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted font-mono tabular-nums">
              Paused ({formatTimer(elapsedRecordingSec)})
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent font-mono tabular-nums">
              Recording ({formatTimer(elapsedRecordingSec)})
            </span>
          )
        ) : (
          <span className="text-xs text-muted">Standby</span>
        )}
      </div>

      <div className="aspect-video bg-canvas border border-line rounded-lg overflow-hidden relative flex items-center justify-center">
        {effectiveVideoOn ? (
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="w-full h-full object-cover scale-x-[-1]"
          />
        ) : (
          <div className="text-center text-muted px-4">
            <VideoOff className="w-8 h-8 mx-auto mb-2" />
            <p className="text-xs">
              {cameraMuted
                ? 'Camera temporarily paused by candidate'
                : 'Camera off — Visual telemetry unavailable'}
            </p>
          </div>
        )}
      </div>

      {/* Live Device Controls */}
      {(hasAudioTrack || hasVideoTrack) && (onToggleMic || onToggleCamera) && (
        <div className="grid grid-cols-2 gap-2.5">
          {onToggleMic && (
            <button
              type="button"
              disabled={!hasAudioTrack}
              onClick={onToggleMic}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                micMuted
                  ? 'bg-canvas border-ink/40 text-ink hover:bg-surface'
                  : 'bg-canvas border-line text-ink hover:border-accent/50'
              }`}
            >
              {micMuted ? (
                <MicOff className="w-3.5 h-3.5 text-muted" />
              ) : (
                <Mic className="w-3.5 h-3.5 text-accent" />
              )}
              <span>{micMuted ? 'Mic Muted' : 'Mic Active'}</span>
            </button>
          )}
          {onToggleCamera && (
            <button
              type="button"
              disabled={!hasVideoTrack}
              onClick={onToggleCamera}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                cameraMuted
                  ? 'bg-canvas border-ink/40 text-ink hover:bg-surface'
                  : 'bg-canvas border-line text-ink hover:border-accent/50'
              }`}
            >
              {cameraMuted ? (
                <VideoOff className="w-3.5 h-3.5 text-muted" />
              ) : (
                <Video className="w-3.5 h-3.5 text-accent" />
              )}
              <span>{cameraMuted ? 'Cam Off' : 'Cam Active'}</span>
            </button>
          )}
        </div>
      )}

      {/* Live Audio Meter */}
      <div className="space-y-2 pt-2 border-t border-line">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            {effectiveMicOn ? (
              <Mic className="w-3.5 h-3.5 text-accent" />
            ) : (
              <MicOff className="w-3.5 h-3.5 text-muted" />
            )}
            Voice Level
          </span>
          <span className="font-mono tabular-nums text-muted">
            {!hasAudioTrack
              ? 'Unavailable'
              : micMuted
              ? 'Muted'
              : `${audioSnap.clarityLabel} (${audioSnap.db} dBFS)`}
          </span>
        </div>
        <div className="w-full h-2 bg-canvas border border-line rounded-full overflow-hidden">
          <div
            className="h-full bg-brand-bar transition-all duration-100 rounded-full"
            style={{
              width: `${isRecording && !isPaused && effectiveMicOn ? audioSnap.rmsNormalized : 0}%`,
            }}
          />
        </div>
        <div className="flex items-center justify-between text-xs text-muted">
          <span>Detected Pauses (&gt;1.2s)</span>
          <span className="font-mono tabular-nums text-ink">
            {audioSnap.pauseCount}
          </span>
        </div>
      </div>

      {/* Live MediaPipe Visual Cues */}
      <div className="space-y-2 pt-3 border-t border-line">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            {effectiveVideoOn ? (
              <Eye className="w-3.5 h-3.5 text-accent" />
            ) : (
              <Camera className="w-3.5 h-3.5 text-muted" />
            )}
            Face Position (Approx. Cue)
          </span>
          <span className="font-mono tabular-nums text-muted">
            {!effectiveVideoOn
              ? 'Paused / Off'
              : visualSnap.eyeContactRatio >= 0
              ? `${visualSnap.eyeContactRatio}% centered`
              : 'Unavailable'}
          </span>
        </div>
        <div className="flex items-center justify-between text-xs text-muted">
          <span>Measurement Source</span>
          <span className="text-ink">{visualSnap.status}</span>
        </div>
        {effectiveVideoOn && isRecording && !isPaused && visualSnap.status === 'Measured (MediaPipe)' && (
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Frame Status</span>
            <span
              className={
                visualSnap.centeredGaze
                  ? 'text-accent font-medium'
                  : 'text-ink font-medium'
              }
            >
              {visualSnap.faceDetected
                ? visualSnap.centeredGaze
                  ? 'Face Centered'
                  : 'Center Face in Frame'
                : 'Face Not Centered'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
