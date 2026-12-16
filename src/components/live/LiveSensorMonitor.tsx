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
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Webcam &amp; Sensor Monitor
        </h3>
        {isRecording ? (
          isPaused ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 font-mono tabular-nums">
              Paused · {formatTimer(elapsedRecordingSec)}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 font-mono tabular-nums">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              Recording · {formatTimer(elapsedRecordingSec)}
            </span>
          )
        ) : (
          <span className="text-xs text-slate-500 dark:text-slate-400">Standby</span>
        )}
      </div>

      <div className="aspect-video bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden relative flex items-center justify-center">
        {effectiveVideoOn ? (
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="w-full h-full object-cover scale-x-[-1]"
          />
        ) : (
          <div className="text-center text-slate-400 px-4">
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
                  ? 'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-800 text-red-700 dark:text-red-200 hover:bg-red-100 dark:hover:bg-red-950'
                  : 'bg-slate-100 dark:bg-[#162033] border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {micMuted ? (
                <MicOff className="w-3.5 h-3.5" />
              ) : (
                <Mic className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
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
                  ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950'
                  : 'bg-slate-100 dark:bg-[#162033] border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {cameraMuted ? (
                <VideoOff className="w-3.5 h-3.5" />
              ) : (
                <Video className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              )}
              <span>{cameraMuted ? 'Cam Off' : 'Cam Active'}</span>
            </button>
          )}
        </div>
      )}

      {/* Live Audio Meter */}
      <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
            {effectiveMicOn ? (
              <Mic className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            ) : (
              <MicOff className="w-3.5 h-3.5 text-slate-500" />
            )}
            Voice Level
          </span>
          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
            {!hasAudioTrack
              ? 'Unavailable'
              : micMuted
              ? 'Muted'
              : `${audioSnap.clarityLabel} (${audioSnap.db} dBFS)`}
          </span>
        </div>
        <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-500 transition-all duration-100 rounded-full"
            style={{
              width: `${isRecording && !isPaused && effectiveMicOn ? audioSnap.rmsNormalized : 0}%`,
            }}
          />
        </div>
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>Detected Pauses (&gt;1.2s)</span>
          <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
            {audioSnap.pauseCount}
          </span>
        </div>
      </div>

      {/* Live MediaPipe Visual Cues */}
      <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
            {effectiveVideoOn ? (
              <Eye className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            ) : (
              <Camera className="w-3.5 h-3.5 text-slate-500" />
            )}
            Face Position (Approx. Cue)
          </span>
          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
            {!effectiveVideoOn
              ? 'Paused / Off'
              : visualSnap.eyeContactRatio >= 0
              ? `${visualSnap.eyeContactRatio}% centered`
              : 'Unavailable'}
          </span>
        </div>
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>Measurement Source</span>
          <span className="text-slate-800 dark:text-slate-200">{visualSnap.status}</span>
        </div>
        {effectiveVideoOn && isRecording && !isPaused && visualSnap.status === 'Measured (MediaPipe)' && (
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Frame Status</span>
            <span
              className={
                visualSnap.centeredGaze
                  ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                  : 'text-amber-600 dark:text-amber-400 font-medium'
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
