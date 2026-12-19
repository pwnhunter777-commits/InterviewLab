import React, { useCallback, useEffect, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { LogIn, ShieldCheck, Users } from 'lucide-react';
import { db } from '../lib/firebase';
import {
  GdJoinRequest,
  GdResult,
  GdRoom,
  GdRoomCodeLookup,
  UserProfile,
} from '../types/interview';
import {
  cancelJoinRequest,
  createPrivateGdRoom,
  CreateGdRoomParams,
  fetchGdServerStatus,
  listRecentUserGdRooms,
  listUserGdResults,
  lookupGdRoomByCode,
  requestToJoinGdRoom,
  subscribeToGdJoinRequest,
} from '../services/gdService';
import { GdLobbyView } from './gd/GdLobbyView';
import { GdMeetingRoomView } from './gd/GdMeetingRoomView';
import { GdReportView } from './gd/GdReportView';

interface GroupDiscussionArenaViewProps {
  profile: UserProfile;
  isFirebaseAuthenticated: boolean;
  signingIn: boolean;
  initialRoomCode?: string | null;
  onConsumeInitialRoomCode?: () => void;
  onGoogleSignIn: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const GroupDiscussionArenaView: React.FC<GroupDiscussionArenaViewProps> = ({
  profile,
  isFirebaseAuthenticated,
  signingIn,
  initialRoomCode,
  onConsumeInitialRoomCode,
  onGoogleSignIn,
  onNotify,
}) => {
  const [livekitConfigured, setLivekitConfigured] = useState<boolean | null>(null);
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState(0);

  const [recentRooms, setRecentRooms] = useState<GdRoom[]>([]);
  const [pastResults, setPastResults] = useState<GdResult[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [creatingRoom, setCreatingRoom] = useState(false);
  const [lookingUpCode, setLookingUpCode] = useState(false);
  const [submittingJoin, setSubmittingJoin] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [waitingRoomLookup, setWaitingRoomLookup] = useState<GdRoomCodeLookup | null>(null);
  const [joinRequestState, setJoinRequestState] = useState<GdJoinRequest | null>(null);

  const [activeRoom, setActiveRoom] = useState<GdRoom | null>(null);
  const [selectedReport, setSelectedReport] = useState<GdResult | null>(null);

  const consumedCodeRef = useRef<string | null>(null);

  const syncClockOffset = useCallback((serverNowMs: number) => {
    setServerClockOffsetMs(serverNowMs - Date.now());
  }, []);

  const refreshHistory = useCallback(async () => {
    if (!isFirebaseAuthenticated || !profile.uid || profile.uid.startsWith('local_')) {
      return;
    }
    setLoadingHistory(true);
    try {
      const [statusResp, rooms, results] = await Promise.all([
        fetchGdServerStatus().catch(() => null),
        listRecentUserGdRooms(profile.uid),
        listUserGdResults(profile.uid),
      ]);
      if (statusResp) {
        setLivekitConfigured(statusResp.livekitConfigured);
        syncClockOffset(statusResp.serverNowMs);
      }
      setRecentRooms(rooms);
      setPastResults(results);
    } finally {
      setLoadingHistory(false);
    }
  }, [isFirebaseAuthenticated, profile.uid, syncClockOffset]);

  useEffect(() => {
    void refreshHistory();
  }, [refreshHistory]);

  useEffect(() => {
    if (initialRoomCode && consumedCodeRef.current !== initialRoomCode) {
      consumedCodeRef.current = initialRoomCode;
      onConsumeInitialRoomCode?.();
    }
  }, [initialRoomCode, onConsumeInitialRoomCode]);

  // Listen to waiting room request approval and auto-enter room once approved
  useEffect(() => {
    if (!waitingRoomLookup || !isFirebaseAuthenticated || !profile.uid) {
      return;
    }
    const unsub = subscribeToGdJoinRequest(
      waitingRoomLookup.roomId,
      profile.uid,
      (reqData) => {
        setJoinRequestState(reqData);
        if (reqData?.status === 'approved') {
          void getDoc(doc(db, 'gdRooms', waitingRoomLookup.roomId))
            .then((snap) => {
              if (snap.exists()) {
                setWaitingRoomLookup(null);
                setJoinRequestState(null);
                setActiveRoom(snap.data() as GdRoom);
                onNotify('Host approved your request — entering live meeting room!');
              }
            })
            .catch(() => {
              setErrorMessage(
                'Approved by host, but room data could not be loaded yet. Try re-entering.'
              );
            });
        }
      },
      (err) => {
        console.error('Join request listener error:', err);
      }
    );
    return () => unsub();
  }, [waitingRoomLookup, isFirebaseAuthenticated, profile.uid, onNotify]);

  const handleCreateRoom = useCallback(
    async (params: CreateGdRoomParams) => {
      setErrorMessage(null);
      setCreatingRoom(true);
      try {
        const res = await createPrivateGdRoom(params);
        syncClockOffset(res.serverNowMs);
        setLivekitConfigured(res.livekitConfigured);
        setActiveRoom(res.room);
        onNotify(`Private room ${res.room.roomCode} created.`);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to create Group Discussion room.'
        );
      } finally {
        setCreatingRoom(false);
      }
    },
    [syncClockOffset, onNotify]
  );

  const handleLookupRoom = useCallback(
    async (code: string): Promise<GdRoomCodeLookup | null> => {
      setErrorMessage(null);
      setLookingUpCode(true);
      try {
        const res = await lookupGdRoomByCode(code);
        syncClockOffset(res.serverNowMs);
        return res.lookup;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Room lookup failed.');
        return null;
      } finally {
        setLookingUpCode(false);
      }
    },
    [syncClockOffset]
  );

  const handleRequestJoin = useCallback(
    async (lookup: GdRoomCodeLookup, displayName: string) => {
      setErrorMessage(null);
      setSubmittingJoin(true);
      try {
        const status = await requestToJoinGdRoom(lookup, profile.uid, displayName);
        if (status === 'already_approved') {
          const snap = await getDoc(doc(db, 'gdRooms', lookup.roomId));
          if (snap.exists()) {
            setActiveRoom(snap.data() as GdRoom);
            return;
          }
        }
        setWaitingRoomLookup(lookup);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Could not send join request.');
      } finally {
        setSubmittingJoin(false);
      }
    },
    [profile.uid]
  );

  const handleCancelWaiting = useCallback(async () => {
    if (waitingRoomLookup) {
      await cancelJoinRequest(waitingRoomLookup.roomId, profile.uid);
    }
    setWaitingRoomLookup(null);
    setJoinRequestState(null);
  }, [waitingRoomLookup, profile.uid]);

  const handleReenterRoom = useCallback(
    async (room: GdRoom) => {
      setErrorMessage(null);
      try {
        const pSnap = await getDoc(doc(db, 'gdRooms', room.roomId, 'participants', profile.uid));
        if (pSnap.exists()) {
          const pData = pSnap.data() as { status?: string };
          if (pData.status === 'removed') {
            setErrorMessage('You were removed from this room by the host.');
            return;
          }
          if (pData.status === 'left') {
            const lookupRes = await handleLookupRoom(room.roomCode);
            if (lookupRes) {
              await handleRequestJoin(lookupRes, profile.displayName || 'Participant');
            }
            return;
          }
        }
        const freshSnap = await getDoc(doc(db, 'gdRooms', room.roomId));
        if (!freshSnap.exists()) {
          setErrorMessage('Room no longer exists.');
          return;
        }
        setActiveRoom(freshSnap.data() as GdRoom);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to enter room.');
      }
    },
    [profile.uid, profile.displayName, handleLookupRoom, handleRequestJoin]
  );

  if (!isFirebaseAuthenticated) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <div className="bg-surface border border-line rounded-2xl p-8 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center">
            <Users className="w-7 h-7 text-accent" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl sm:text-2xl font-bold text-ink font-display">
              Group Discussion Arena
            </h1>
            <p className="text-sm text-muted">
              Sign in with Google to create private video meeting rooms, invite peers with unique GD
              codes, collaborate over live WebRTC video/audio, and receive AI GD evaluations.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-canvas border border-line text-xs text-muted flex items-center justify-center gap-2">
            <ShieldCheck className="w-4 h-4 text-accent shrink-0" />
            <span>Verified Google Sign-In protects waiting-room approvals and room privacy.</span>
          </div>
          <button
            type="button"
            disabled={signingIn}
            onClick={onGoogleSignIn}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-xl btn-brand-primary text-sm font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            <LogIn className="w-4 h-4" />
            <span>{signingIn ? 'Signing in...' : 'Sign in with Google to Enter Arena'}</span>
          </button>
        </div>
      </div>
    );
  }

  if (selectedReport) {
    return (
      <GdReportView
        result={selectedReport}
        onBackToArena={() => {
          setSelectedReport(null);
          void refreshHistory();
        }}
      />
    );
  }

  if (activeRoom) {
    return (
      <GdMeetingRoomView
        initialRoom={activeRoom}
        currentUid={profile.uid}
        profile={profile}
        serverClockOffsetMs={serverClockOffsetMs}
        onClockOffsetSync={syncClockOffset}
        onExitToLobby={() => {
          setActiveRoom(null);
          void refreshHistory();
        }}
        onReportGenerated={(res) => {
          setActiveRoom(null);
          setSelectedReport(res);
          void refreshHistory();
        }}
        onNotify={onNotify}
      />
    );
  }

  return (
    <GdLobbyView
      profile={profile}
      livekitConfigured={livekitConfigured}
      initialJoinCode={initialRoomCode}
      recentRooms={recentRooms}
      pastResults={pastResults}
      loadingHistory={loadingHistory}
      creatingRoom={creatingRoom}
      lookingUpCode={lookingUpCode}
      submittingJoin={submittingJoin}
      waitingRoomLookup={waitingRoomLookup}
      joinRequestState={joinRequestState}
      errorMessage={errorMessage}
      onClearError={() => setErrorMessage(null)}
      onCreateRoom={handleCreateRoom}
      onLookupRoom={handleLookupRoom}
      onRequestJoin={handleRequestJoin}
      onCancelWaiting={handleCancelWaiting}
      onRetryJoin={handleRequestJoin}
      onReenterRoom={handleReenterRoom}
      onOpenResult={(res) => setSelectedReport(res)}
    />
  );
};
