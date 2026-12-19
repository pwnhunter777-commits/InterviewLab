import React, { useEffect, useRef } from 'react';
import {
  ConnectionQuality,
  LocalVideoTrack,
  RemoteAudioTrack,
  RemoteVideoTrack,
} from 'livekit-client';
import {
  Hand,
  Mic,
  MicOff,
  Shield,
  UserX,
  VideoOff,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { GdParticipant } from '../../types/interview';

interface GdVideoTileProps {
  participant: GdParticipant;
  isSelf: boolean;
  isViewerHost: boolean;
  isTileHost: boolean;
  videoTrack: RemoteVideoTrack | LocalVideoTrack | null;
  audioTrack: RemoteAudioTrack | null;
  isActiveSpeaker: boolean;
  connectionQuality?: ConnectionQuality;
  moderatingUid?: string | null;
  onHostMute?: (userId: string) => void;
  onHostRemove?: (userId: string) => void;
}

function getInitials(name: string): string {
  const parts = (name || 'U').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

function QualityIndicator({ quality }: { quality?: ConnectionQuality }) {
  if (!quality || quality === ConnectionQuality.Unknown) return null;
  if (quality === ConnectionQuality.Lost) {
    return (
      <span
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-surface/90 border border-line text-[10px] font-medium text-red-500"
        title="Connection lost"
      >
        <WifiOff className="w-3 h-3" />
      </span>
    );
  }
  const colorClass =
    quality === ConnectionQuality.Excellent
      ? 'text-emerald-500'
      : quality === ConnectionQuality.Good
      ? 'text-accent'
      : 'text-amber-500';
  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-surface/90 border border-line text-[10px] font-medium ${colorClass}`}
      title={`Connection quality: ${quality}`}
    >
      <Wifi className="w-3 h-3" />
    </span>
  );
}

export const GdVideoTile: React.FC<GdVideoTileProps> = ({
  participant,
  isSelf,
  isViewerHost,
  isTileHost,
  videoTrack,
  audioTrack,
  isActiveSpeaker,
  connectionQuality,
  moderatingUid,
  onHostMute,
  onHostRemove,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !videoTrack) return;
    videoTrack.attach(el);
    return () => {
      videoTrack.detach(el);
    };
  }, [videoTrack]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !audioTrack || isSelf) return;
    audioTrack.attach(el);
    return () => {
      audioTrack.detach(el);
    };
  }, [audioTrack, isSelf]);

  const showVideo = Boolean(videoTrack) && participant.isCameraOn;
  const isBusy = moderatingUid === participant.userId;

  return (
    <div
      className={`relative aspect-video rounded-xl overflow-hidden bg-surface border transition-all flex flex-col justify-between ${
        isActiveSpeaker
          ? 'border-accent ring-2 ring-accent/70 shadow-md'
          : 'border-line'
      }`}
    >
      {/* Hidden audio output for remote participant */}
      {!isSelf && <audio ref={audioRef} autoPlay playsInline />}

      {/* Video surface or avatar fallback */}
      {showVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isSelf}
          className={`absolute inset-0 w-full h-full object-cover ${
            isSelf ? '-scale-x-100' : ''
          }`}
        />
      ) : (
        <div className="absolute inset-0 bg-canvas flex flex-col items-center justify-center gap-2 p-4">
          <div
            className={`w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center text-lg sm:text-xl font-bold font-display border-2 transition-all ${
              isActiveSpeaker
                ? 'btn-brand-primary border-transparent scale-105'
                : 'bg-surface text-ink border-line'
            }`}
          >
            {getInitials(participant.displayName)}
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-muted">
            <VideoOff className="w-3 h-3" />
            <span>Camera off</span>
          </span>
        </div>
      )}

      {/* Subtle gradient overlay for readable controls */}
      <div className="relative z-10 flex items-start justify-between p-2.5 gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          {isTileHost && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md btn-brand-primary text-[11px] font-semibold shadow-sm">
              <Shield className="w-3 h-3" />
              <span>Host</span>
            </span>
          )}
          {participant.handRaised && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500 text-white text-[11px] font-semibold shadow-sm"
              title="Hand raised"
            >
              <Hand className="w-3 h-3" />
              <span>Raised</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <QualityIndicator quality={connectionQuality} />
          {isViewerHost && !isSelf && (
            <div className="flex items-center gap-1">
              {!participant.isMuted && onHostMute && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onHostMute(participant.userId)}
                  title={`Mute ${participant.displayName}`}
                  aria-label={`Mute ${participant.displayName}`}
                  className="p-1.5 rounded-md bg-surface/90 border border-line text-ink hover:text-accent hover:border-accent/60 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <MicOff className="w-3.5 h-3.5" />
                </button>
              )}
              {onHostRemove && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onHostRemove(participant.userId)}
                  title={`Remove ${participant.displayName}`}
                  aria-label={`Remove ${participant.displayName}`}
                  className="p-1.5 rounded-md bg-surface/90 border border-line text-red-500 hover:bg-red-500 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  <UserX className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="relative z-10 p-2.5 flex items-center justify-between gap-2 bg-gradient-to-t from-black/60 via-black/25 to-transparent">
        <div className="min-w-0 flex items-center gap-1.5">
          <span className="text-xs sm:text-sm font-semibold text-white truncate drop-shadow-sm">
            {participant.displayName}
            {isSelf ? ' (You)' : ''}
          </span>
        </div>

        <span
          className={`inline-flex items-center justify-center w-7 h-7 rounded-md shrink-0 ${
            participant.isMuted
              ? 'bg-red-500/90 text-white'
              : isActiveSpeaker
              ? 'btn-brand-primary'
              : 'bg-black/50 text-white'
          }`}
          title={participant.isMuted ? 'Microphone muted' : 'Microphone active'}
        >
          {participant.isMuted ? (
            <MicOff className="w-3.5 h-3.5" />
          ) : (
            <Mic className="w-3.5 h-3.5" />
          )}
        </span>
      </div>
    </div>
  );
};
