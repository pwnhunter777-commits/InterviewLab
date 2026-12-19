import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  KeyRound,
  Loader2,
  PlusCircle,
  RefreshCw,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import {
  GdJoinRequest,
  GdResult,
  GdRoom,
  GdRoomCodeLookup,
  UserProfile,
} from '../../types/interview';
import {
  CreateGdRoomParams,
  isValidGdRoomCode,
  normalizeGdRoomCode,
} from '../../services/gdService';

interface GdLobbyViewProps {
  profile: UserProfile;
  livekitConfigured: boolean | null;
  initialJoinCode?: string | null;
  recentRooms: GdRoom[];
  pastResults: GdResult[];
  loadingHistory: boolean;
  creatingRoom: boolean;
  lookingUpCode: boolean;
  submittingJoin: boolean;
  waitingRoomLookup: GdRoomCodeLookup | null;
  joinRequestState: GdJoinRequest | null;
  errorMessage: string | null;
  onClearError: () => void;
  onCreateRoom: (params: CreateGdRoomParams) => Promise<void>;
  onLookupRoom: (code: string) => Promise<GdRoomCodeLookup | null>;
  onRequestJoin: (lookup: GdRoomCodeLookup, displayName: string) => Promise<void>;
  onCancelWaiting: () => Promise<void>;
  onRetryJoin: (lookup: GdRoomCodeLookup, displayName: string) => Promise<void>;
  onReenterRoom: (room: GdRoom) => void;
  onOpenResult: (result: GdResult) => void;
}

export const GdLobbyView: React.FC<GdLobbyViewProps> = ({
  profile,
  livekitConfigured,
  initialJoinCode,
  recentRooms,
  pastResults,
  loadingHistory,
  creatingRoom,
  lookingUpCode,
  submittingJoin,
  waitingRoomLookup,
  joinRequestState,
  errorMessage,
  onClearError,
  onCreateRoom,
  onLookupRoom,
  onRequestJoin,
  onCancelWaiting,
  onRetryJoin,
  onReenterRoom,
  onOpenResult,
}) => {
  const [activeTab, setActiveTab] = useState<'create' | 'join'>(
    initialJoinCode ? 'join' : 'create'
  );

  // Create form state
  const [topic, setTopic] = useState('');
  const [maxParticipants, setMaxParticipants] = useState(6);
  const [duration, setDuration] = useState<5 | 10 | 15 | 20>(10);
  const [preparationTime, setPreparationTime] = useState<0 | 30 | 60 | 120 | 180>(60);
  const [hostName, setHostName] = useState(profile.displayName || 'Host');

  // Join form state
  const [roomCodeInput, setRoomCodeInput] = useState(initialJoinCode || '');
  const [joinDisplayName, setJoinDisplayName] = useState(profile.displayName || 'Participant');
  const [foundLookup, setFoundLookup] = useState<GdRoomCodeLookup | null>(null);

  useEffect(() => {
    if (profile.displayName) {
      setHostName((prev) => prev || profile.displayName);
      setJoinDisplayName((prev) => prev || profile.displayName);
    }
  }, [profile.displayName]);

  useEffect(() => {
    if (initialJoinCode) {
      setActiveTab('join');
      setRoomCodeInput(initialJoinCode);
      void onLookupRoom(initialJoinCode).then((res) => {
        if (res) setFoundLookup(res);
      });
    }
  }, [initialJoinCode, onLookupRoom]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onClearError();
    await onCreateRoom({
      topic: topic.trim(),
      description: '',
      maxParticipants,
      duration,
      preparationTime,
      hostName: hostName.trim() || profile.displayName || 'Host',
    });
  };

  const handleFindRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    onClearError();
    setFoundLookup(null);
    const normalized = normalizeGdRoomCode(roomCodeInput);
    setRoomCodeInput(normalized);
    const res = await onLookupRoom(normalized);
    if (res) setFoundLookup(res);
  };

  // Waiting room overlay view
  if (waitingRoomLookup) {
    const isRejected = joinRequestState?.status === 'rejected';
    return (
      <div className="max-w-xl mx-auto py-8">
        <div className="bg-surface border border-line rounded-2xl p-6 sm:p-8 space-y-6 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-canvas border border-line flex items-center justify-center">
            {isRejected ? (
              <XCircle className="w-7 h-7 text-red-500" />
            ) : (
              <Loader2 className="w-7 h-7 text-accent animate-spin" />
            )}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-mono text-muted">{waitingRoomLookup.roomCode}</div>
            <h2 className="text-xl font-bold text-ink font-display">
              {isRejected ? 'Join Request Declined' : 'Waiting Room — Awaiting Host Approval'}
            </h2>
            <p className="text-sm text-ink font-medium">{waitingRoomLookup.topic}</p>
            <p className="text-xs text-muted">
              {isRejected
                ? `${waitingRoomLookup.hostName} declined this request. You can update your name and request again or join another room.`
                : `Your request has been sent to host ${waitingRoomLookup.hostName}. Keep this page open — you will enter the live video room automatically once approved.`}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-canvas border border-line text-left grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="text-muted">Host</div>
              <div className="font-semibold text-ink truncate">{waitingRoomLookup.hostName}</div>
            </div>
            <div>
              <div className="text-muted">Discussion Duration</div>
              <div className="font-semibold text-ink tabular-nums">
                {waitingRoomLookup.duration} min
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {isRejected && (
              <button
                type="button"
                disabled={submittingJoin}
                onClick={() =>
                  onRetryJoin(
                    waitingRoomLookup,
                    joinDisplayName.trim() || profile.displayName || 'Participant'
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold btn-brand-primary rounded-xl hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Request Again</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCancelWaiting}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold text-ink bg-canvas border border-line rounded-xl hover:border-accent/50 cursor-pointer"
            >
              <span>{isRejected ? 'Back to Join Room' : 'Leave Waiting Room'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeJoinableRooms = recentRooms.filter((r) => r.status !== 'ended');

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-line pb-5">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold text-ink font-display tracking-tight">
            Group Discussion Arena
          </h1>
        </div>

        <div className="flex items-center gap-2 bg-surface border border-line rounded-xl p-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClearError();
              setActiveTab('create');
            }}
            className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'create'
                ? 'btn-brand-primary'
                : 'text-muted hover:text-ink'
            }`}
          >
            Create Private Room
          </button>
          <button
            type="button"
            onClick={() => {
              onClearError();
              setActiveTab('join');
            }}
            className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'join'
                ? 'btn-brand-primary'
                : 'text-muted hover:text-ink'
            }`}
          >
            Join Room
          </button>
        </div>
      </div>

      {livekitConfigured === false && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-xs">
          <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-ink">
              LiveKit WebRTC Credentials Not Configured Yet
            </p>
            <p className="text-muted">
              Rooms, waiting-room approval, synchronized countdown timers, live meeting chat, and AI
              evaluation work right now. To stream live multi-user WebRTC video/audio, add{' '}
              <code className="font-mono text-ink">LIVEKIT_URL</code>,{' '}
              <code className="font-mono text-ink">LIVEKIT_API_KEY</code>, and{' '}
              <code className="font-mono text-ink">LIVEKIT_API_SECRET</code> to your server
              environment.
            </p>
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start gap-2.5 text-xs text-ink">
          <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
          <div className="flex-1">{errorMessage}</div>
        </div>
      )}

      {/* Main Action Card */}
      {activeTab === 'create' ? (
        <form
          onSubmit={handleCreateSubmit}
          className="bg-surface border border-line rounded-2xl p-6 space-y-5"
        >
          <div className="flex items-center gap-2">
            <PlusCircle className="w-5 h-5 text-accent" />
            <h2 className="text-lg font-bold text-ink font-display">Create Private GD Room</h2>
          </div>

          <div className="space-y-2">
            <label htmlFor="gd-topic" className="block text-xs font-semibold text-ink">
              Group Discussion Topic <span className="text-red-500">*</span>
            </label>
            <input
              id="gd-topic"
              type="text"
              required
              minLength={3}
              maxLength={200}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Should AI Regulation Slow Down Frontier Model Releases?"
              className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-canvas border border-line text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="gd-max" className="block text-xs font-semibold text-ink">
                Max Participants (2–8)
              </label>
              <select
                id="gd-max"
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(Number(e.target.value))}
                className="w-full px-3 py-2.5 min-h-[44px] rounded-xl bg-canvas border border-line text-sm text-ink focus:border-accent focus:outline-none"
              >
                {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n} value={n}>
                    {n} Participants
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="gd-duration" className="block text-xs font-semibold text-ink">
                Discussion Duration
              </label>
              <select
                id="gd-duration"
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value) as 5 | 10 | 15 | 20)}
                className="w-full px-3 py-2.5 min-h-[44px] rounded-xl bg-canvas border border-line text-sm text-ink focus:border-accent focus:outline-none"
              >
                <option value={5}>5 minutes</option>
                <option value={10}>10 minutes</option>
                <option value={15}>15 minutes</option>
                <option value={20}>20 minutes</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="gd-prep" className="block text-xs font-semibold text-ink">
                Preparation Time
              </label>
              <select
                id="gd-prep"
                value={preparationTime}
                onChange={(e) =>
                  setPreparationTime(Number(e.target.value) as 0 | 30 | 60 | 120 | 180)
                }
                className="w-full px-3 py-2.5 min-h-[44px] rounded-xl bg-canvas border border-line text-sm text-ink focus:border-accent focus:outline-none"
              >
                <option value={0}>No Prep (Direct Start)</option>
                <option value={30}>30 seconds</option>
                <option value={60}>1 minute</option>
                <option value={120}>2 minutes</option>
                <option value={180}>3 minutes</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="gd-host-name" className="block text-xs font-semibold text-ink">
                Your Host Name
              </label>
              <input
                id="gd-host-name"
                type="text"
                maxLength={100}
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                placeholder="Your name"
                className="w-full px-3 py-2.5 min-h-[44px] rounded-xl bg-canvas border border-line text-sm text-ink focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-3 pt-2 border-t border-line">
            <button
              type="submit"
              disabled={creatingRoom || topic.trim().length < 3}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold btn-brand-primary rounded-xl hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
            >
              {creatingRoom ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Creating Room...</span>
                </>
              ) : (
                <>
                  <span>Create Private GD Room</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>
      ) : (
        <div className="bg-surface border border-line rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-accent" />
            <h2 className="text-lg font-bold text-ink font-display">Join Private GD Room</h2>
          </div>

          <form onSubmit={handleFindRoom} className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <label htmlFor="gd-code-input" className="sr-only">
                Room Code
              </label>
              <input
                id="gd-code-input"
                type="text"
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                placeholder="Enter room code (e.g., GD-7K9P2M)"
                maxLength={12}
                className="w-full px-4 py-2.5 min-h-[44px] rounded-xl bg-canvas border border-line text-sm font-mono uppercase tracking-wider text-ink placeholder:text-muted placeholder:normal-case placeholder:tracking-normal focus:border-accent focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={lookingUpCode || !isValidGdRoomCode(roomCodeInput)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold btn-brand-primary rounded-xl hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {lookingUpCode ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Checking Room...</span>
                </>
              ) : (
                <span>Find Room</span>
              )}
            </button>
          </form>

          {foundLookup && (
            <div className="p-5 rounded-xl bg-canvas border border-accent/40 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-mono text-accent font-semibold">
                    {foundLookup.roomCode} • Ready to Request Join
                  </div>
                  <h3 className="text-base font-bold text-ink font-display">{foundLookup.topic}</h3>
                  {foundLookup.description && (
                    <p className="text-xs text-muted">{foundLookup.description}</p>
                  )}
                </div>
                <div className="text-xs text-muted space-y-1 shrink-0 tabular-nums">
                  <div className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-accent" />
                    <span>
                      {foundLookup.activeParticipantCount} / {foundLookup.maxParticipants} members
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-accent" />
                    <span>{foundLookup.duration} min session</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-line">
                <div className="flex-1">
                  <label htmlFor="gd-join-name" className="block text-[11px] font-semibold text-muted mb-1">
                    Display Name in Meeting
                  </label>
                  <input
                    id="gd-join-name"
                    type="text"
                    maxLength={100}
                    value={joinDisplayName}
                    onChange={(e) => setJoinDisplayName(e.target.value)}
                    className="w-full px-3.5 py-2 min-h-[44px] rounded-xl bg-surface border border-line text-sm text-ink focus:border-accent focus:outline-none"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    disabled={submittingJoin}
                    onClick={() =>
                      onRequestJoin(
                        foundLookup,
                        joinDisplayName.trim() || profile.displayName || 'Participant'
                      )
                    }
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold btn-brand-primary rounded-xl hover:opacity-90 cursor-pointer disabled:opacity-50"
                  >
                    {submittingJoin ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Requesting...</span>
                      </>
                    ) : (
                      <>
                        <span>Request to Join Room</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Active Rooms + Past Reports */}
      {(activeJoinableRooms.length > 0 || pastResults.length > 0 || loadingHistory) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Active Rooms */}
          <div className="bg-surface border border-line rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-accent" />
                <h2 className="text-sm font-bold text-ink font-display">Active Private Rooms</h2>
              </div>
            </div>
            {loadingHistory ? (
              <div className="text-xs text-muted flex items-center gap-2 py-4">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Loading your rooms...</span>
              </div>
            ) : activeJoinableRooms.length === 0 ? (
              <p className="text-xs text-muted py-2">
                No active Group Discussion rooms right now. Create one or join with a code above.
              </p>
            ) : (
              <div className="space-y-2.5">
                {activeJoinableRooms.map((room) => (
                  <div
                    key={room.roomId}
                    className="p-3.5 rounded-xl bg-canvas border border-line flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono text-accent font-semibold">
                        {room.roomCode} • {room.status.toUpperCase()}
                      </div>
                      <div className="text-sm font-semibold text-ink truncate">{room.topic}</div>
                      <div className="text-[11px] text-muted tabular-nums">
                        {room.participantIds.length}/{room.maxParticipants} members • {room.duration}{' '}
                        min
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onReenterRoom(room)}
                      className="px-3.5 py-2 min-h-[40px] text-xs font-semibold btn-brand-primary rounded-lg hover:opacity-90 cursor-pointer shrink-0"
                    >
                      Enter
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Past GD Evaluations */}
          <div className="bg-surface border border-line rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-accent" />
              <h2 className="text-sm font-bold text-ink font-display">Past GD Evaluation Reports</h2>
            </div>
            {loadingHistory ? (
              <div className="text-xs text-muted flex items-center gap-2 py-4">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Loading past evaluations...</span>
              </div>
            ) : pastResults.length === 0 ? (
              <p className="text-xs text-muted py-2">
                Completed Group Discussion AI evaluations will appear here for review.
              </p>
            ) : (
              <div className="space-y-2.5">
                {pastResults.slice(0, 6).map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => onOpenResult(res)}
                    className="w-full text-left p-3.5 rounded-xl bg-canvas border border-line hover:border-accent/60 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono text-muted">{res.roomCode}</div>
                      <div className="text-sm font-semibold text-ink truncate">{res.topic}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-base font-bold text-accent tabular-nums font-display">
                        {res.overallScore}/100
                      </div>
                      <div className="text-[11px] text-muted">View Report</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
