import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ConnectionQuality,
  ConnectionState,
  LocalVideoTrack,
  RemoteAudioTrack,
  RemoteVideoTrack,
  Room,
  RoomEvent,
  Track,
} from 'livekit-client';
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  Edit3,
  Hand,
  Loader2,
  Lock,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Play,
  RefreshCw,
  Send,
  Share2,
  Sparkles,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  Video,
  VideoOff,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  GdJoinRequest,
  GdMessage,
  GdParticipant,
  GdRoom,
  InterviewLanguage,
  UserProfile,
} from '../../types/interview';
import {
  approveGdJoinRequest,
  buildGdInvitationUrl,
  EvaluateGdResponse,
  evaluateGdPerformance,
  fetchLiveKitTokenForRoom,
  hostEditGdRoomTopic,
  hostMuteGdParticipant,
  hostRemoveGdParticipant,
  hostToggleGdRoomLock,
  hostTransitionGdPhase,
  leaveGdRoom,
  rejectGdJoinRequest,
  saveGdEvaluationResult,
  sendGdChatMessage,
  subscribeToGdJoinRequests,
  subscribeToGdMessages,
  subscribeToGdParticipants,
  subscribeToGdRoom,
  syncHostRoomMembership,
  updateSelfGdParticipantState,
} from '../../services/gdService';
import { GdVideoTile } from './GdVideoTile';
import { GdResult } from '../../types/interview';

interface SpeechRecLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface GdMeetingRoomViewProps {
  initialRoom: GdRoom;
  currentUid: string;
  profile: UserProfile;
  serverClockOffsetMs: number;
  onClockOffsetSync: (serverNowMs: number) => void;
  onExitToLobby: () => void;
  onReportGenerated: (result: GdResult) => void;
  onNotify: (msg: string) => void;
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const GdMeetingRoomView: React.FC<GdMeetingRoomViewProps> = ({
  initialRoom,
  currentUid,
  profile,
  serverClockOffsetMs,
  onClockOffsetSync,
  onExitToLobby,
  onReportGenerated,
  onNotify,
}) => {
  const [room, setRoom] = useState<GdRoom>(initialRoom);
  const [participants, setParticipants] = useState<GdParticipant[]>([]);
  const [joinRequests, setJoinRequests] = useState<GdJoinRequest[]>([]);
  const [messages, setMessages] = useState<GdMessage[]>([]);

  const isHost = room.hostId === currentUid;

  // LiveKit state
  const lkRoomRef = useRef<Room | null>(null);
  const [lkConnectionState, setLkConnectionState] = useState<ConnectionState>(
    ConnectionState.Disconnected
  );
  const [lkConnecting, setLkConnecting] = useState(false);
  const [lkUnavailableMsg, setLkUnavailableMsg] = useState<string | null>(null);
  const [mediaErrorMsg, setMediaErrorMsg] = useState<string | null>(null);
  const [mediaVersion, setMediaVersion] = useState(0);
  const [activeSpeakerIds, setActiveSpeakerIds] = useState<Set<string>>(new Set());
  const [qualityByUid, setQualityByUid] = useState<Map<string, ConnectionQuality>>(new Map());
  const [localScreenSharing, setLocalScreenSharing] = useState(false);

  // Local A/V desired states
  const [micEnabled, setMicEnabled] = useState(isHost);
  const [camEnabled, setCamEnabled] = useState(isHost);
  const [handRaised, setHandRaised] = useState(false);

  // UI Drawer & Invite states
  const [sideTab, setSideTab] = useState<'chat' | 'people' | null>(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const lastSeenMsgCountRef = useRef(0);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  // Host moderation/edit states
  const [moderatingUid, setModeratingUid] = useState<string | null>(null);
  const [processingRequestUid, setProcessingRequestUid] = useState<string | null>(null);
  const [togglingLock, setTogglingLock] = useState(false);
  const [transitioningPhase, setTransitioningPhase] = useState(false);
  const [editingTopic, setEditingTopic] = useState(false);
  const [topicDraft, setTopicDraft] = useState(initialRoom.topic);
  const [descDraft, setDescDraft] = useState(initialRoom.description || '');
  const [savingTopic, setSavingTopic] = useState(false);

  // Timer & phase notices
  const [nowServerMs, setNowServerMs] = useState(() => Date.now() + serverClockOffsetMs);
  const prevStatusRef = useRef(initialRoom.status);
  const warnedOneMinRef = useRef(false);
  const warnedTimeUpRef = useRef(false);
  const autoStartedFromPrepRef = useRef(false);

  // Consent-based speech transcript & speaking duration tracking
  const [voiceConsent, setVoiceConsent] = useState(false);
  const [spokenTranscript, setSpokenTranscript] = useState('');
  const [speakingDurationSec, setSpeakingDurationSec] = useState(0);
  const [turnCount, setTurnCount] = useState(0);
  const recognitionRef = useRef<SpeechRecLike | null>(null);
  const [speechSupported] = useState(() => {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  });

  // Post-meeting AI evaluation
  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);

  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const prevSelfMutedRef = useRef<boolean | null>(null);
  const selfMutedActionRef = useRef(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const selfParticipant = useMemo(
    () => participants.find((p) => p.userId === currentUid) || null,
    [participants, currentUid]
  );

  const approvedParticipants = useMemo(
    () => participants.filter((p) => p.status === 'approved'),
    [participants]
  );

  const pendingJoinRequests = useMemo(
    () => joinRequests.filter((r) => r.status === 'pending'),
    [joinRequests]
  );

  const isRemovedByHost = selfParticipant?.status === 'removed';

  // Firestore real-time subscriptions
  useEffect(() => {
    const unsubRoom = subscribeToGdRoom(
      initialRoom.roomId,
      (updated) => {
        if (updated) {
          setRoom(updated);
        }
      },
      (err) => console.error('Room listener error:', err)
    );

    const unsubParticipants = subscribeToGdParticipants(
      initialRoom.roomId,
      (list) => setParticipants(list),
      (err) => console.error('Participants listener error:', err)
    );

    const unsubMessages = subscribeToGdMessages(
      initialRoom.roomId,
      (list) => setMessages(list),
      (err) => console.error('Messages listener error:', err)
    );

    let unsubRequests: (() => void) | undefined;
    if (initialRoom.hostId === currentUid) {
      unsubRequests = subscribeToGdJoinRequests(
        initialRoom.roomId,
        (reqs) => setJoinRequests(reqs),
        (err) => console.error('Join requests listener error:', err)
      );
    }

    return () => {
      unsubRoom();
      unsubParticipants();
      unsubMessages();
      if (unsubRequests) unsubRequests();
    };
  }, [initialRoom.roomId, initialRoom.hostId, currentUid]);

  // Keep unread chat counter updated
  useEffect(() => {
    if (sideTab === 'chat') {
      lastSeenMsgCountRef.current = messages.length;
      setUnreadChatCount(0);
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else if (messages.length > lastSeenMsgCountRef.current) {
      const added = messages.slice(lastSeenMsgCountRef.current).filter((m) => m.senderId !== currentUid);
      if (added.length > 0) {
        setUnreadChatCount((prev) => prev + added.length);
      }
      lastSeenMsgCountRef.current = messages.length;
    }
  }, [messages, sideTab, currentUid]);

  // Host background membership sync when participants voluntarily leave
  useEffect(() => {
    if (!isHost || room.status === 'ended' || participants.length === 0) return;
    const activeIds = Array.from(
      new Set([room.hostId, ...approvedParticipants.map((p) => p.userId)])
    ).slice(0, room.maxParticipants);
    const currentSorted = [...(room.participantIds || [])].sort().join(',');
    const nextSorted = [...activeIds].sort().join(',');
    if (currentSorted !== nextSorted) {
      void syncHostRoomMembership(room, activeIds);
    }
  }, [isHost, room, approvedParticipants, participants.length]);

  // Synchronized countdown clock tick
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowServerMs(Date.now() + serverClockOffsetMs);
    }, 500);
    return () => window.clearInterval(id);
  }, [serverClockOffsetMs]);

  const prepRemainingSec = useMemo(() => {
    if (room.status !== 'preparing' || !room.prepEndsAtMs) return 0;
    return Math.max(0, Math.ceil((room.prepEndsAtMs - nowServerMs) / 1000));
  }, [room.status, room.prepEndsAtMs, nowServerMs]);

  const discussionRemainingSec = useMemo(() => {
    if (room.status !== 'active' || !room.discussionEndsAtMs) return 0;
    return Math.max(0, Math.ceil((room.discussionEndsAtMs - nowServerMs) / 1000));
  }, [room.status, room.discussionEndsAtMs, nowServerMs]);

  // Auto-transition from preparing -> active by host when prep finishes
  useEffect(() => {
    if (
      isHost &&
      room.status === 'preparing' &&
      room.prepEndsAtMs &&
      prepRemainingSec <= 0 &&
      !autoStartedFromPrepRef.current
    ) {
      autoStartedFromPrepRef.current = true;
      void hostTransitionGdPhase(room, 'active')
        .then((res) => onClockOffsetSync(res.serverNowMs))
        .catch(() => {
          autoStartedFromPrepRef.current = false;
        });
    }
  }, [isHost, room, prepRemainingSec, onClockOffsetSync]);

  // Phase & countdown alerts
  useEffect(() => {
    if (prevStatusRef.current !== room.status) {
      if (room.status === 'preparing') {
        onNotify('Preparation timer started.');
      } else if (room.status === 'active') {
        onNotify('Group Discussion started!');
        warnedOneMinRef.current = false;
        warnedTimeUpRef.current = false;
      } else if (room.status === 'ended') {
        onNotify('Discussion meeting has ended.');
      }
      prevStatusRef.current = room.status;
    }
  }, [room.status, onNotify]);

  useEffect(() => {
    if (room.status === 'active' && room.discussionEndsAtMs) {
      if (discussionRemainingSec <= 60 && discussionRemainingSec > 0 && !warnedOneMinRef.current) {
        warnedOneMinRef.current = true;
        onNotify('1 minute remaining in Group Discussion.');
      }
      if (discussionRemainingSec === 0 && !warnedTimeUpRef.current) {
        warnedTimeUpRef.current = true;
        onNotify('Discussion time completed.');
      }
    }
  }, [room.status, room.discussionEndsAtMs, discussionRemainingSec, onNotify]);

  // Track active speaking duration while unmuted during active discussion
  useEffect(() => {
    if (room.status !== 'active' || !micEnabled || isRemovedByHost) return;
    const id = window.setInterval(() => {
      setSpeakingDurationSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [room.status, micEnabled, isRemovedByHost]);

  // Consented Web Speech API live transcription (strictly opt-in)
  useEffect(() => {
    const canCapture =
      voiceConsent &&
      speechSupported &&
      micEnabled &&
      room.status === 'active' &&
      !isRemovedByHost;

    if (!canCapture) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecLike;
      webkitSpeechRecognition?: new () => SpeechRecLike;
    };
    const SpeechCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechCtor) return;

    let active = true;
    const rec = new SpeechCtor();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = profile.preferredLanguage === 'ta' ? 'ta-IN' : 'en-US';

    rec.onresult = (event) => {
      let chunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          chunk += ` ${event.results[i][0].transcript}`;
        }
      }
      const clean = chunk.trim();
      if (clean) {
        setTurnCount((t) => t + 1);
        setSpokenTranscript((prev) => `${prev} ${clean}`.trim().slice(0, 15000));
      }
    };

    rec.onerror = () => {
      // Non-fatal; speech recognition restarts or falls back cleanly
    };

    rec.onend = () => {
      if (active) {
        try {
          rec.start();
        } catch {
          // ignore restart errors if permission blocked
        }
      }
    };

    try {
      rec.start();
      recognitionRef.current = rec;
    } catch {
      recognitionRef.current = null;
    }

    return () => {
      active = false;
      try {
        rec.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    };
  }, [voiceConsent, speechSupported, micEnabled, room.status, isRemovedByHost, profile.preferredLanguage]);

  // Disconnect helper
  const disconnectLiveKit = useCallback(async () => {
    const current = lkRoomRef.current;
    if (current) {
      lkRoomRef.current = null;
      try {
        await current.disconnect();
      } catch {
        // ignore disconnect errors
      }
    }
    setLkConnectionState(ConnectionState.Disconnected);
    setLocalScreenSharing(false);
  }, []);

  // Connect to LiveKit when approved & room is not ended
  const connectToLiveKit = useCallback(async () => {
    if (!selfParticipant || selfParticipant.status !== 'approved' || room.status === 'ended') {
      return;
    }
    if (lkRoomRef.current && lkRoomRef.current.state !== ConnectionState.Disconnected) {
      return;
    }

    setLkConnecting(true);
    setLkUnavailableMsg(null);
    setMediaErrorMsg(null);

    try {
      const tokenResp = await fetchLiveKitTokenForRoom({
        room,
        accessGrant: selfParticipant.accessGrant,
        displayName: selfParticipant.displayName,
      });
      onClockOffsetSync(tokenResp.serverNowMs);

      const lkRoom = new Room({
        adaptiveStream: true,
        dynacast: true,
      });

      const bumpMedia = () => setMediaVersion((v) => v + 1);

      lkRoom
        .on(RoomEvent.ConnectionStateChanged, (state) => {
          setLkConnectionState(state);
          bumpMedia();
        })
        .on(RoomEvent.TrackSubscribed, bumpMedia)
        .on(RoomEvent.TrackUnsubscribed, bumpMedia)
        .on(RoomEvent.TrackPublished, bumpMedia)
        .on(RoomEvent.TrackUnpublished, bumpMedia)
        .on(RoomEvent.LocalTrackPublished, bumpMedia)
        .on(RoomEvent.LocalTrackUnpublished, bumpMedia)
        .on(RoomEvent.TrackMuted, bumpMedia)
        .on(RoomEvent.TrackUnmuted, bumpMedia)
        .on(RoomEvent.ParticipantConnected, bumpMedia)
        .on(RoomEvent.ParticipantDisconnected, bumpMedia)
        .on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
          setActiveSpeakerIds(new Set(speakers.map((s) => s.identity)));
        })
        .on(RoomEvent.ConnectionQualityChanged, (quality, participant) => {
          setQualityByUid((prev) => {
            const next = new Map(prev);
            next.set(participant.identity, quality);
            return next;
          });
        })
        .on(RoomEvent.Disconnected, () => {
          setLkConnectionState(ConnectionState.Disconnected);
          setLocalScreenSharing(false);
          bumpMedia();
        });

      await lkRoom.connect(tokenResp.livekitUrl, tokenResp.token);
      lkRoomRef.current = lkRoom;
      setLkConnectionState(lkRoom.state);

      // Publish initial mic/cam gracefully
      const wantMic = !selfParticipant.isMuted;
      const wantCam = selfParticipant.isCameraOn;
      setMicEnabled(wantMic);
      setCamEnabled(wantCam);

      if (wantCam) {
        try {
          await lkRoom.localParticipant.setCameraEnabled(true);
        } catch (err) {
          setCamEnabled(false);
          setMediaErrorMsg(
            err instanceof Error
              ? `Camera access issue: ${err.message}`
              : 'Camera permission denied or device unavailable.'
          );
          void updateSelfGdParticipantState(room.roomId, currentUid, { isCameraOn: false });
        }
      }

      if (wantMic) {
        try {
          await lkRoom.localParticipant.setMicrophoneEnabled(true);
        } catch (err) {
          setMicEnabled(false);
          setMediaErrorMsg(
            err instanceof Error
              ? `Microphone access issue: ${err.message}`
              : 'Microphone permission denied or device unavailable.'
          );
          void updateSelfGdParticipantState(room.roomId, currentUid, { isMuted: true });
        }
      }

      bumpMedia();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const message =
        err instanceof Error ? err.message : 'Unable to connect to video meeting server.';
      if (code === 'LIVEKIT_NOT_CONFIGURED') {
        setLkUnavailableMsg(message);
      } else {
        setMediaErrorMsg(message);
      }
    } finally {
      setLkConnecting(false);
    }
  }, [selfParticipant, room, currentUid, onClockOffsetSync]);

  useEffect(() => {
    if (
      selfParticipant?.status === 'approved' &&
      room.status !== 'ended' &&
      !isRemovedByHost &&
      !lkRoomRef.current &&
      !lkConnecting &&
      !lkUnavailableMsg
    ) {
      void connectToLiveKit();
    }
  }, [
    selfParticipant?.status,
    room.status,
    isRemovedByHost,
    lkConnecting,
    lkUnavailableMsg,
    connectToLiveKit,
  ]);

  useEffect(() => {
    if (room.status === 'ended' || isRemovedByHost) {
      void disconnectLiveKit();
    }
  }, [room.status, isRemovedByHost, disconnectLiveKit]);

  useEffect(() => {
    return () => {
      void disconnectLiveKit();
    };
  }, [disconnectLiveKit]);

  // Enforce remote host mute immediately on local LiveKit participant
  useEffect(() => {
    if (!selfParticipant) return;
    const prevMuted = prevSelfMutedRef.current;
    prevSelfMutedRef.current = selfParticipant.isMuted;

    if (
      prevMuted === false &&
      selfParticipant.isMuted === true &&
      !selfMutedActionRef.current
    ) {
      setMicEnabled(false);
      if (lkRoomRef.current) {
        void lkRoomRef.current.localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
      }
      onNotify('Your microphone was muted by the host.');
    }
    selfMutedActionRef.current = false;
  }, [selfParticipant, onNotify]);

  // Derive track lookup per participant UID + active screen share track
  const { videoTrackByUid, audioTrackByUid, activeScreenShare } = useMemo(() => {
    void mediaVersion;
    const vMap = new Map<string, RemoteVideoTrack | LocalVideoTrack>();
    const aMap = new Map<string, RemoteAudioTrack>();
    let screen: {
      track: RemoteVideoTrack | LocalVideoTrack;
      ownerName: string;
      isSelf: boolean;
    } | null = null;

    const lk = lkRoomRef.current;
    if (!lk) {
      return { videoTrackByUid: vMap, audioTrackByUid: aMap, activeScreenShare: screen };
    }

    const lp = lk.localParticipant;
    const camPub = lp.getTrackPublication(Track.Source.Camera);
    if (camPub?.videoTrack) {
      vMap.set(lp.identity, camPub.videoTrack as LocalVideoTrack);
    }
    const localScreenPub = lp.getTrackPublication(Track.Source.ScreenShare);
    if (localScreenPub?.videoTrack) {
      screen = {
        track: localScreenPub.videoTrack as LocalVideoTrack,
        ownerName: lp.name || selfParticipant?.displayName || 'You',
        isSelf: true,
      };
    }

    lk.remoteParticipants.forEach((rp) => {
      const rCam = rp.getTrackPublication(Track.Source.Camera);
      if (rCam?.isSubscribed && rCam.videoTrack) {
        vMap.set(rp.identity, rCam.videoTrack as RemoteVideoTrack);
      }
      const rMic = rp.getTrackPublication(Track.Source.Microphone);
      if (rMic?.isSubscribed && rMic.audioTrack) {
        aMap.set(rp.identity, rMic.audioTrack as RemoteAudioTrack);
      }
      const rScreen = rp.getTrackPublication(Track.Source.ScreenShare);
      if (!screen && rScreen?.isSubscribed && rScreen.videoTrack) {
        screen = {
          track: rScreen.videoTrack as RemoteVideoTrack,
          ownerName: rp.name || 'Participant',
          isSelf: false,
        };
      }
    });

    return { videoTrackByUid: vMap, audioTrackByUid: aMap, activeScreenShare: screen };
  }, [mediaVersion, selfParticipant?.displayName]);

  useEffect(() => {
    const el = screenVideoRef.current;
    if (!el || !activeScreenShare) return;
    activeScreenShare.track.attach(el);
    return () => {
      activeScreenShare.track.detach(el);
    };
  }, [activeScreenShare]);

  // Self A/V toggles
  const handleToggleMic = async () => {
    const nextMuted = micEnabled;
    selfMutedActionRef.current = true;
    setMicEnabled(!nextMuted);
    setMediaErrorMsg(null);

    if (lkRoomRef.current) {
      try {
        await lkRoomRef.current.localParticipant.setMicrophoneEnabled(!nextMuted);
      } catch (err) {
        setMicEnabled(false);
        setMediaErrorMsg(
          err instanceof Error
            ? `Could not enable microphone: ${err.message}`
            : 'Microphone access denied.'
        );
        await updateSelfGdParticipantState(room.roomId, currentUid, { isMuted: true });
        return;
      }
    }
    await updateSelfGdParticipantState(room.roomId, currentUid, { isMuted: nextMuted });
  };

  const handleToggleCamera = async () => {
    const nextCamOn = !camEnabled;
    setCamEnabled(nextCamOn);
    setMediaErrorMsg(null);

    if (lkRoomRef.current) {
      try {
        await lkRoomRef.current.localParticipant.setCameraEnabled(nextCamOn);
      } catch (err) {
        setCamEnabled(false);
        setMediaErrorMsg(
          err instanceof Error ? `Could not enable camera: ${err.message}` : 'Camera access denied.'
        );
        await updateSelfGdParticipantState(room.roomId, currentUid, { isCameraOn: false });
        return;
      }
    }
    await updateSelfGdParticipantState(room.roomId, currentUid, { isCameraOn: nextCamOn });
  };

  const handleToggleScreenShare = async () => {
    if (!lkRoomRef.current) {
      onNotify('Connect to LiveKit media server first to share your screen.');
      return;
    }
    const next = !localScreenSharing;
    try {
      await lkRoomRef.current.localParticipant.setScreenShareEnabled(next);
      setLocalScreenSharing(next);
    } catch (err) {
      setLocalScreenSharing(false);
      onNotify(err instanceof Error ? err.message : 'Screen sharing cancelled.');
    }
  };

  const handleToggleHand = async () => {
    const next = !handRaised;
    setHandRaised(next);
    await updateSelfGdParticipantState(room.roomId, currentUid, { handRaised: next });
  };

  // Invite copy / share actions
  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopiedType('code');
      onNotify(`Copied room code ${room.roomCode}`);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      onNotify('Copy failed — copy the code manually.');
    }
  };

  const handleCopyLink = async () => {
    const url = buildGdInvitationUrl(room.roomCode);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedType('link');
      onNotify('Copied invitation link.');
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      onNotify('Copy failed — share the room code manually.');
    }
  };

  const handleShareInvite = async () => {
    const url = buildGdInvitationUrl(room.roomCode);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Join InterviewLab GD: ${room.topic}`,
          text: `Join my private Group Discussion "${room.topic}" with code ${room.roomCode}`,
          url,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await handleCopyLink();
  };

  // Host moderation handlers
  const handleApproveRequest = async (reqItem: GdJoinRequest) => {
    if (approvedParticipants.length >= room.maxParticipants) {
      onNotify(`Room is at capacity (${room.maxParticipants}).`);
      return;
    }
    setProcessingRequestUid(reqItem.userId);
    try {
      await approveGdJoinRequest(
        room,
        reqItem,
        approvedParticipants.map((p) => p.userId)
      );
      onNotify(`${reqItem.displayName} joined the discussion.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to approve participant.');
    } finally {
      setProcessingRequestUid(null);
    }
  };

  const handleRejectRequest = async (reqItem: GdJoinRequest) => {
    setProcessingRequestUid(reqItem.userId);
    try {
      await rejectGdJoinRequest(room.roomId, reqItem.userId);
      onNotify(`Declined request from ${reqItem.displayName}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to decline request.');
    } finally {
      setProcessingRequestUid(null);
    }
  };

  const handleHostMute = async (targetUid: string) => {
    setModeratingUid(targetUid);
    try {
      await hostMuteGdParticipant(room, targetUid);
      onNotify('Participant muted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to mute participant.');
    } finally {
      setModeratingUid(null);
    }
  };

  const handleHostRemove = async (targetUid: string) => {
    setModeratingUid(targetUid);
    try {
      await hostRemoveGdParticipant(
        room,
        targetUid,
        approvedParticipants.map((p) => p.userId)
      );
      onNotify('Participant removed from room.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to remove participant.');
    } finally {
      setModeratingUid(null);
    }
  };

  const handleToggleLock = async () => {
    setTogglingLock(true);
    try {
      await hostToggleGdRoomLock(room, !room.isLocked);
      onNotify(!room.isLocked ? 'Room locked — no new joiners.' : 'Room unlocked.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to toggle room lock.');
    } finally {
      setTogglingLock(false);
    }
  };

  const handlePhaseChange = async (target: 'preparing' | 'active' | 'ended') => {
    setTransitioningPhase(true);
    try {
      const res = await hostTransitionGdPhase(room, target);
      onClockOffsetSync(res.serverNowMs);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update discussion phase.');
    } finally {
      setTransitioningPhase(false);
    }
  };

  const handleSaveTopicEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTopic(true);
    try {
      await hostEditGdRoomTopic(room, topicDraft, descDraft);
      setEditingTopic(false);
      onNotify('Topic updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update topic.');
    } finally {
      setSavingTopic(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatInput.trim();
    if (!clean || sendingChat) return;
    setSendingChat(true);
    setChatError(null);
    try {
      await sendGdChatMessage(
        room.roomId,
        currentUid,
        selfParticipant?.displayName || profile.displayName || 'Participant',
        clean
      );
      setChatInput('');
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSendingChat(false);
    }
  };

  const handleLeaveParticipant = async () => {
    await disconnectLiveKit();
    try {
      await leaveGdRoom(room.roomId, currentUid);
    } catch {
      // ignore if already ended
    }
    onExitToLobby();
  };

  const handleGenerateEvaluation = async () => {
    setEvaluating(true);
    setEvalError(null);
    try {
      const evalResp: EvaluateGdResponse = await evaluateGdPerformance({
        roomId: room.roomId,
        roomCode: room.roomCode,
        topic: room.topic,
        description: room.description,
        duration: room.duration,
        participantName: selfParticipant?.displayName || profile.displayName || 'Participant',
        spokenTranscript,
        speakingDurationSec,
        turnCount,
        totalParticipants: Math.max(1, approvedParticipants.length),
        language: (profile.preferredLanguage || 'en') as InterviewLanguage,
        chatMessages: messages.map((m) => ({
          senderName: m.senderName,
          message: m.message,
          isSelf: m.senderId === currentUid,
        })),
      });

      const saved = await saveGdEvaluationResult({
        userId: currentUid,
        roomId: room.roomId,
        roomCode: room.roomCode,
        topic: room.topic,
        evaluation: evalResp,
      });

      onReportGenerated(saved);
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'Failed to generate GD evaluation.');
    } finally {
      setEvaluating(false);
    }
  };

  // Removed screen
  if (isRemovedByHost) {
    return (
      <div className="max-w-lg mx-auto py-12">
        <div className="bg-surface border border-line rounded-2xl p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center">
            <UserX className="w-7 h-7 text-red-500" />
          </div>
          <h2 className="text-xl font-bold text-ink font-display">Removed from Room</h2>
          <p className="text-sm text-muted">
            The host removed you from <span className="font-mono text-ink">{room.roomCode}</span>.
          </p>
          <button
            type="button"
            onClick={onExitToLobby}
            className="inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] text-sm font-semibold btn-brand-primary rounded-xl hover:opacity-90 cursor-pointer"
          >
            Back to Group Discussion Arena
          </button>
        </div>
      </div>
    );
  }

  // Ended meeting screen with AI evaluation option
  if (room.status === 'ended') {
    const selfChatCount = messages.filter((m) => m.senderId === currentUid).length;
    return (
      <div className="max-w-xl mx-auto py-10">
        <div className="bg-surface border border-line rounded-2xl p-6 sm:p-8 space-y-6 text-center">
          <div className="space-y-2">
            <h2 className="text-xl sm:text-2xl font-bold text-ink font-display">{room.topic}</h2>
          </div>

          <div className="grid grid-cols-2 gap-3 text-left p-4 rounded-xl bg-canvas border border-line text-xs">
            <div>
              <div className="text-muted">Speaking Time</div>
              <div className="font-bold text-ink tabular-nums">{speakingDurationSec}s</div>
            </div>
            <div>
              <div className="text-muted">Your Chat Messages</div>
              <div className="font-bold text-ink tabular-nums">{selfChatCount}</div>
            </div>
            <div className="col-span-2">
              <div className="text-muted">Voice Transcript Status</div>
              <div className="font-medium text-ink">
                {spokenTranscript.trim()
                  ? `${spokenTranscript.split(/\s+/).length} words captured`
                  : voiceConsent
                  ? 'Consent enabled, no speech transcribed'
                  : 'Off (voice consent was not enabled — chat-only evaluation if messages exist)'}
              </div>
            </div>
          </div>

          {evalError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-ink text-left">
              {evalError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={evaluating}
              onClick={handleGenerateEvaluation}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold btn-brand-primary rounded-xl hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              {evaluating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating AI Report...</span>
                </>
              ) : (
                <span>Generate AI GD Evaluation</span>
              )}
            </button>
            <button
              type="button"
              onClick={onExitToLobby}
              className="inline-flex items-center justify-center px-4 py-2.5 min-h-[44px] text-sm font-semibold text-ink bg-canvas border border-line rounded-xl hover:border-accent/50 cursor-pointer"
            >
              Return to Lobby
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Grid responsiveness based on count (1..8)
  const tileCount = Math.max(1, approvedParticipants.length);
  const gridColsClass =
    tileCount === 1
      ? 'grid-cols-1 max-w-2xl mx-auto'
      : tileCount === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : tileCount <= 4
      ? 'grid-cols-1 sm:grid-cols-2'
      : tileCount <= 6
      ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

  const canEditTopic = isHost && (room.status === 'waiting' || room.status === 'preparing');

  return (
    <div className="flex flex-col gap-4 pb-6">
      {/* Top Meeting Header Bar */}
      <div className="bg-surface border border-line rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={handleCopyCode}
              title="Copy room code"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-canvas border border-line font-mono font-semibold text-accent hover:border-accent/60 cursor-pointer"
            >
              <span>{room.roomCode}</span>
              {copiedType === 'code' ? (
                <Check className="w-3 h-3" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
            </button>

            <span className="text-muted">•</span>
            <span className="font-semibold text-ink uppercase tracking-wide text-[11px]">
              {room.status === 'waiting'
                ? 'Lobby'
                : room.status === 'preparing'
                ? 'Preparation'
                : 'Discussion Live'}
            </span>

            {room.isLocked && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-500">
                <Lock className="w-3 h-3" />
                <span>Locked</span>
              </span>
            )}

            <span className="inline-flex items-center gap-1 text-[11px] text-muted">
              {lkConnectionState === ConnectionState.Connected ? (
                <>
                  <Wifi className="w-3.5 h-3.5 text-emerald-500" />
                  <span>WebRTC Connected</span>
                </>
              ) : lkConnecting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                  <span>Connecting Media...</span>
                </>
              ) : lkUnavailableMsg ? (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-500" />
                  <span>Media Unconfigured</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-500" />
                  <span>Media Disconnected</span>
                </>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <h1 className="text-base sm:text-lg font-bold text-ink font-display truncate">
              {room.topic}
            </h1>
            {canEditTopic && (
              <button
                type="button"
                onClick={() => {
                  setTopicDraft(room.topic);
                  setDescDraft(room.description || '');
                  setEditingTopic(true);
                }}
                title="Edit topic before discussion starts"
                className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-canvas cursor-pointer shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {room.description && (
            <p className="text-xs text-muted line-clamp-2">{room.description}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Countdown Timer */}
          {room.status === 'preparing' && (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs font-semibold text-ink tabular-nums">
              <Clock className="w-4 h-4 text-amber-500" />
              <span>Prep: {formatCountdown(prepRemainingSec)}</span>
            </div>
          )}

          {room.status === 'active' && (
            <div
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold tabular-nums ${
                discussionRemainingSec <= 60
                  ? 'bg-red-500/15 border-red-500/40 text-red-500'
                  : 'bg-accent/15 border-accent/40 text-accent'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>Time Left: {formatCountdown(discussionRemainingSec)}</span>
            </div>
          )}

          {/* Share / Copy Invite */}
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold text-ink bg-canvas border border-line rounded-xl hover:border-accent/50 cursor-pointer"
          >
            {copiedType === 'link' ? (
              <Check className="w-3.5 h-3.5 text-accent" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-accent" />
            )}
            <span>Copy Link</span>
          </button>

          <button
            type="button"
            onClick={handleShareInvite}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold text-ink bg-canvas border border-line rounded-xl hover:border-accent/50 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5 text-accent" />
            <span>Share</span>
          </button>

          {/* Host Start Controls */}
          {isHost && room.status === 'waiting' && room.preparationTime > 0 && (
            <button
              type="button"
              disabled={transitioningPhase}
              onClick={() => handlePhaseChange('preparing')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-ink bg-canvas border border-accent/60 rounded-xl hover:bg-accent/10 cursor-pointer disabled:opacity-50"
            >
              <Clock className="w-3.5 h-3.5 text-accent" />
              <span>Start Prep ({room.preparationTime}s)</span>
            </button>
          )}

          {isHost && (room.status === 'waiting' || room.status === 'preparing') && (
            <button
              type="button"
              disabled={transitioningPhase}
              onClick={() => handlePhaseChange('active')}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold btn-brand-primary rounded-xl hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Start Discussion</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Edit Topic Form */}
      {editingTopic && canEditTopic && (
        <form
          onSubmit={handleSaveTopicEdit}
          className="bg-surface border border-accent/50 rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink">Edit Topic (Before Discussion Starts)</span>
            <button
              type="button"
              onClick={() => setEditingTopic(false)}
              className="p-1 text-muted hover:text-ink cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <input
            type="text"
            required
            minLength={3}
            maxLength={200}
            value={topicDraft}
            onChange={(e) => setTopicDraft(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-sm text-ink focus:border-accent focus:outline-none"
          />
          <input
            type="text"
            maxLength={600}
            value={descDraft}
            onChange={(e) => setDescDraft(e.target.value)}
            placeholder="Optional description"
            className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink focus:border-accent focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingTopic(false)}
              className="px-3 py-1.5 text-xs font-semibold text-muted hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingTopic || topicDraft.trim().length < 3}
              className="px-4 py-1.5 text-xs font-semibold btn-brand-primary rounded-lg hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              {savingTopic ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

      {/* Alerts: Media, 1-min warning, Pending Host Approval */}
      {room.status === 'active' && discussionRemainingSec <= 60 && discussionRemainingSec > 0 && (
        <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center gap-2.5 text-xs font-semibold text-ink">
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
          <span>1-Minute Warning: {discussionRemainingSec}s remaining — begin wrapping up your key takeaways.</span>
        </div>
      )}

      {isHost && pendingJoinRequests.length > 0 && (
        <div className="p-3.5 rounded-xl bg-accent/10 border border-accent/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 font-semibold text-ink">
            <UserPlus className="w-4 h-4 text-accent shrink-0" />
            <span>
              {pendingJoinRequests.length} participant
              {pendingJoinRequests.length > 1 ? 's' : ''} waiting for host approval (
              {pendingJoinRequests.map((r) => r.displayName).join(', ')})
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {pendingJoinRequests.slice(0, 2).map((reqItem) => (
              <div key={reqItem.userId} className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={processingRequestUid === reqItem.userId}
                  onClick={() => handleApproveRequest(reqItem)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg btn-brand-primary font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Admit {reqItem.displayName}</span>
                </button>
                <button
                  type="button"
                  disabled={processingRequestUid === reqItem.userId}
                  onClick={() => handleRejectRequest(reqItem)}
                  className="px-2.5 py-1.5 rounded-lg bg-surface border border-line text-muted hover:text-red-500 cursor-pointer disabled:opacity-50"
                >
                  Decline
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setSideTab('people')}
              className="px-2.5 py-1.5 rounded-lg bg-surface border border-line text-ink hover:border-accent/50 cursor-pointer"
            >
              Manage All
            </button>
          </div>
        </div>
      )}

      {(lkUnavailableMsg || mediaErrorMsg) && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5 text-ink">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                {lkUnavailableMsg ? 'Live Video Server Not Configured' : 'Media / Connection Notice'}
              </p>
              <p className="text-muted mt-0.5">{lkUnavailableMsg || mediaErrorMsg}</p>
            </div>
          </div>
          {!lkUnavailableMsg && (
            <button
              type="button"
              onClick={() => void connectToLiveKit()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-line text-ink font-semibold hover:border-accent/50 cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Media</span>
            </button>
          )}
        </div>
      )}

      {/* Main Workspace: Video Grid (+ Screen Share) & Side Panel */}
      <div className="flex flex-col lg:flex-row gap-4 items-start">
        <div className="flex-1 w-full min-w-0 space-y-4">
          {activeScreenShare && (
            <div className="bg-surface border border-accent/60 rounded-2xl overflow-hidden">
              <div className="px-4 py-2 bg-canvas border-b border-line flex items-center justify-between text-xs">
                <span className="font-semibold text-ink inline-flex items-center gap-2">
                  <MonitorUp className="w-4 h-4 text-accent" />
                  <span>{activeScreenShare.ownerName} is presenting their screen</span>
                </span>
              </div>
              <div className="aspect-video bg-black">
                <video
                  ref={screenVideoRef}
                  autoPlay
                  playsInline
                  muted={activeScreenShare.isSelf}
                  className="w-full h-full object-contain"
                />
              </div>
            </div>
          )}

          <div className={`grid gap-3 ${gridColsClass}`}>
            {approvedParticipants.length > 0 ? (
              approvedParticipants.map((p) => (
                <GdVideoTile
                  key={p.userId}
                  participant={p}
                  isSelf={p.userId === currentUid}
                  isViewerHost={isHost}
                  isTileHost={p.userId === room.hostId}
                  videoTrack={videoTrackByUid.get(p.userId) || null}
                  audioTrack={audioTrackByUid.get(p.userId) || null}
                  isActiveSpeaker={activeSpeakerIds.has(p.userId)}
                  connectionQuality={qualityByUid.get(p.userId)}
                  moderatingUid={moderatingUid}
                  onHostMute={handleHostMute}
                  onHostRemove={handleHostRemove}
                />
              ))
            ) : (
              <div className="col-span-full py-16 bg-surface border border-line rounded-2xl text-center text-sm text-muted">
                Connecting room participants...
              </div>
            )}
          </div>
        </div>

        {/* Collapsible Side Drawer (Chat & People/Host Controls) */}
        {sideTab && (
          <aside className="w-full lg:w-80 xl:w-96 bg-surface border border-line rounded-2xl flex flex-col max-h-[600px] lg:h-[560px] shrink-0 overflow-hidden">
            <div className="p-2 border-b border-line flex items-center justify-between gap-2 bg-canvas">
              <div className="flex items-center gap-1 flex-1">
                <button
                  type="button"
                  onClick={() => setSideTab('chat')}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    sideTab === 'chat' ? 'btn-brand-primary' : 'text-muted hover:text-ink'
                  }`}
                >
                  Chat ({messages.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab('people')}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    sideTab === 'people'
                      ? 'btn-brand-primary'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  People ({approvedParticipants.length}/{room.maxParticipants})
                </button>
              </div>
              <button
                type="button"
                aria-label="Close panel"
                onClick={() => setSideTab(null)}
                className="p-2 rounded-lg text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {sideTab === 'chat' ? (
              <>
                <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                  {messages.length === 0 ? (
                    <div className="text-center py-10 text-xs text-muted">
                      No messages yet. Share structured points or questions here!
                    </div>
                  ) : (
                    messages.map((m) => {
                      const isMine = m.senderId === currentUid;
                      return (
                        <div
                          key={m.messageId}
                          className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          <div className="text-[10px] text-muted mb-0.5 px-1">
                            {isMine ? 'You' : m.senderName}
                          </div>
                          <div
                            className={`max-w-[85%] px-3 py-2 rounded-xl text-xs break-words ${
                              isMine
                                ? 'btn-brand-primary'
                                : 'bg-canvas border border-line text-ink'
                            }`}
                          >
                            {m.message}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                {chatError && (
                  <div className="px-3.5 py-1.5 text-[11px] text-red-500 bg-red-500/10 border-t border-red-500/20">
                    {chatError}
                  </div>
                )}

                <form
                  onSubmit={handleSendChat}
                  className="p-3 border-t border-line flex items-center gap-2 bg-canvas"
                >
                  <input
                    type="text"
                    maxLength={500}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Send a message (max 500 chars)..."
                    className="flex-1 px-3 py-2 min-h-[40px] rounded-xl bg-surface border border-line text-xs text-ink focus:border-accent focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingChat || !chatInput.trim()}
                    aria-label="Send chat message"
                    className="p-2.5 min-h-[40px] min-w-[40px] rounded-xl btn-brand-primary disabled:opacity-50 cursor-pointer flex items-center justify-center"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
                {/* Host Controls */}
                {isHost && (
                  <div className="p-3 rounded-xl bg-canvas border border-line space-y-2.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
                      Host Controls
                    </div>
                    <button
                      type="button"
                      disabled={togglingLock}
                      onClick={handleToggleLock}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-surface border border-line text-xs font-semibold text-ink hover:border-accent/50 cursor-pointer disabled:opacity-50"
                    >
                      <span className="inline-flex items-center gap-2">
                        {room.isLocked ? (
                          <Unlock className="w-3.5 h-3.5 text-accent" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-amber-500" />
                        )}
                        <span>{room.isLocked ? 'Unlock Room' : 'Lock Room'}</span>
                      </span>
                      <span className="text-[11px] text-muted">
                        {room.isLocked ? 'Locked' : 'Open'}
                      </span>
                    </button>
                  </div>
                )}

                {/* Pending Requests */}
                {isHost && pendingJoinRequests.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-accent">
                      Waiting Room ({pendingJoinRequests.length})
                    </div>
                    {pendingJoinRequests.map((reqItem) => (
                      <div
                        key={reqItem.userId}
                        className="p-2.5 rounded-xl bg-canvas border border-line flex items-center justify-between gap-2"
                      >
                        <span className="text-xs font-semibold text-ink truncate">
                          {reqItem.displayName}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={processingRequestUid === reqItem.userId}
                            onClick={() => handleApproveRequest(reqItem)}
                            className="px-2.5 py-1 rounded-md btn-brand-primary text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Admit
                          </button>
                          <button
                            type="button"
                            disabled={processingRequestUid === reqItem.userId}
                            onClick={() => handleRejectRequest(reqItem)}
                            className="px-2 py-1 rounded-md bg-surface border border-line text-[11px] text-muted hover:text-red-500 cursor-pointer disabled:opacity-50"
                          >
                            Deny
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Active Participants */}
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
                    In Meeting ({approvedParticipants.length})
                  </div>
                  {approvedParticipants.map((p) => (
                    <div
                      key={p.userId}
                      className="p-2.5 rounded-xl bg-canvas border border-line flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="text-xs font-semibold text-ink truncate">
                          {p.displayName}
                          {p.userId === currentUid ? ' (You)' : ''}
                        </span>
                        {p.userId === room.hostId && (
                          <span className="text-[10px] font-semibold text-accent">Host</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {p.handRaised && <Hand className="w-3.5 h-3.5 text-amber-500" />}
                        {p.isMuted ? (
                          <MicOff className="w-3.5 h-3.5 text-red-500" />
                        ) : (
                          <Mic className="w-3.5 h-3.5 text-emerald-500" />
                        )}
                        {isHost && p.userId !== currentUid && (
                          <>
                            {!p.isMuted && (
                              <button
                                type="button"
                                disabled={moderatingUid === p.userId}
                                onClick={() => handleHostMute(p.userId)}
                                title="Mute"
                                className="p-1 rounded bg-surface border border-line text-ink hover:text-accent cursor-pointer"
                              >
                                <MicOff className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={moderatingUid === p.userId}
                              onClick={() => handleHostRemove(p.userId)}
                              title="Remove"
                              className="p-1 rounded bg-surface border border-line text-red-500 hover:bg-red-500 hover:text-white cursor-pointer"
                            >
                              <UserX className="w-3 h-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Google Meet-style Bottom Control Dock */}
      <div className="bg-surface border border-line rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
        {/* Consent Speech Capture Toggle */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!speechSupported) {
                onNotify('Live speech-to-text requires Chrome, Edge, or Safari Web Speech support.');
                return;
              }
              setVoiceConsent((v) => !v);
            }}
            className={`inline-flex items-center gap-2 px-3 py-2 min-h-[44px] rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
              voiceConsent
                ? 'bg-accent/15 border-accent text-accent'
                : 'bg-canvas border-line text-muted hover:text-ink'
            }`}
            title="Optional: transcribe your own unmuted speech locally for post-meeting AI GD evaluation"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {voiceConsent ? 'AI Voice Eval Consent: ON' : 'AI Voice Eval Consent: OFF'}
            </span>
          </button>
        </div>

        {/* Center Media Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleMic}
            aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
              micEnabled
                ? 'bg-canvas border-line text-ink hover:border-accent/60'
                : 'bg-red-500 text-white border-red-500 hover:opacity-90'
            }`}
          >
            {micEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            <span className="hidden sm:inline">{micEnabled ? 'Mute' : 'Unmute'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleCamera}
            aria-label={camEnabled ? 'Turn camera off' : 'Turn camera on'}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
              camEnabled
                ? 'bg-canvas border-line text-ink hover:border-accent/60'
                : 'bg-red-500 text-white border-red-500 hover:opacity-90'
            }`}
          >
            {camEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
            <span className="hidden sm:inline">{camEnabled ? 'Stop Cam' : 'Start Cam'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleScreenShare}
            aria-label={localScreenSharing ? 'Stop screen share' : 'Share screen'}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
              localScreenSharing
                ? 'btn-brand-primary border-transparent'
                : 'bg-canvas border-line text-ink hover:border-accent/60'
            }`}
          >
            <MonitorUp className="w-4 h-4" />
            <span className="hidden sm:inline">
              {localScreenSharing ? 'Stop Share' : 'Present'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleHand}
            aria-label={handRaised ? 'Lower hand' : 'Raise hand'}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
              handRaised
                ? 'bg-amber-500 text-white border-amber-500'
                : 'bg-canvas border-line text-ink hover:border-accent/60'
            }`}
          >
            <Hand className="w-4 h-4" />
            <span className="hidden sm:inline">{handRaised ? 'Lower Hand' : 'Raise Hand'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSideTab((prev) => (prev === 'chat' ? null : 'chat'))}
            aria-label="Toggle meeting chat"
            className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
              sideTab === 'chat'
                ? 'btn-brand-primary border-transparent'
                : 'bg-canvas border-line text-ink hover:border-accent/60'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span className="hidden sm:inline">Chat</span>
            {unreadChatCount > 0 && sideTab !== 'chat' && (
              <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold tabular-nums">
                {unreadChatCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSideTab((prev) => (prev === 'people' ? null : 'people'))}
            aria-label="Toggle participants panel"
            className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
              sideTab === 'people'
                ? 'btn-brand-primary border-transparent'
                : 'bg-canvas border-line text-ink hover:border-accent/60'
            }`}
          >
            <Users className="w-4 h-4" />
            <span className="hidden sm:inline">People ({approvedParticipants.length})</span>
            {isHost && pendingJoinRequests.length > 0 && sideTab !== 'people' && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold tabular-nums">
                {pendingJoinRequests.length}
              </span>
            )}
          </button>
        </div>

        {/* Right Leave / End Action */}
        <div className="flex items-center gap-2">
          {isHost ? (
            <button
              type="button"
              disabled={transitioningPhase}
              onClick={() => handlePhaseChange('ended')}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[44px] rounded-xl bg-red-500 text-white text-xs font-semibold hover:bg-red-600 transition-colors cursor-pointer disabled:opacity-50"
            >
              <PhoneOff className="w-4 h-4" />
              <span>End Meeting</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLeaveParticipant}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[44px] rounded-xl bg-red-500 text-white text-xs font-semibold hover:bg-red-600 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Leave</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
