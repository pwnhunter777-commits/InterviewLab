import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { getAuthHeaders } from './interviewApi';
import {
  GdCategoryScores,
  GdEvaluationBasis,
  GdJoinRequest,
  GdMessage,
  GdParticipant,
  GdRoom,
  GdRoomCodeLookup,
  GdRoomStatus,
  GdResult,
  InterviewLanguage,
} from '../types/interview';

export class GdApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code = 'GD_ERROR', status = 400) {
    super(message);
    this.name = 'GdApiError';
    this.code = code;
    this.status = status;
  }
}

export function normalizeGdRoomCode(raw: string): string {
  return (raw || '').trim().toUpperCase().replace(/\s+/g, '');
}

export function isValidGdRoomCode(raw: string): boolean {
  return /^GD-[A-Z2-9]{6}$/.test(normalizeGdRoomCode(raw));
}

export function buildGdInvitationUrl(roomCode: string): string {
  const cleanCode = normalizeGdRoomCode(roomCode);
  if (typeof window === 'undefined') return `?gdRoom=${encodeURIComponent(cleanCode)}#/gd-arena`;
  const url = new URL(window.location.href);
  url.searchParams.set('gdRoom', cleanCode);
  url.hash = '#/gd-arena';
  return url.toString();
}

export function extractGdRoomCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const url = new URL(window.location.href);
  const fromQuery = url.searchParams.get('gdRoom');
  if (fromQuery && isValidGdRoomCode(fromQuery)) {
    return normalizeGdRoomCode(fromQuery);
  }
  const hash = window.location.hash || '';
  const match = /[?&]gdRoom=(GD-[A-Z2-9]{6})/i.exec(hash);
  if (match && isValidGdRoomCode(match[1])) {
    return normalizeGdRoomCode(match[1]);
  }
  return null;
}

async function gdFetchJson<T>(url: string, init: RequestInit): Promise<T> {
  const { headers, hasFirebaseUser } = await getAuthHeaders(false);
  if (!hasFirebaseUser) {
    throw new GdApiError(
      'Verified Google Sign-In is required to use Group Discussion Arena.',
      'GOOGLE_AUTH_REQUIRED',
      403
    );
  }

  let res = await fetch(url, {
    ...init,
    headers: {
      ...headers,
      ...(init.headers || {}),
    },
  });

  if (res.status === 401) {
    const refreshed = await getAuthHeaders(true);
    if (refreshed.hasFirebaseUser) {
      res = await fetch(url, {
        ...init,
        headers: {
          ...refreshed.headers,
          ...(init.headers || {}),
        },
      });
    }
  }

  const rawText = await res.text();
  let parsed: Record<string, unknown> = {};
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  }

  if (!res.ok) {
    const message =
      typeof parsed.error === 'string' && parsed.error.trim()
        ? parsed.error
        : `Group Discussion server request failed (HTTP ${res.status}).`;
    const code = typeof parsed.code === 'string' ? parsed.code : 'GD_API_ERROR';
    throw new GdApiError(message, code, res.status);
  }

  return parsed as T;
}

export async function fetchGdServerStatus(): Promise<{
  serverNowMs: number;
  livekitConfigured: boolean;
}> {
  return gdFetchJson('/api/gd/time', { method: 'GET' });
}

export interface CreateGdRoomParams {
  topic: string;
  description: string;
  maxParticipants: number;
  duration: 5 | 10 | 15 | 20;
  preparationTime: 0 | 30 | 60 | 120 | 180;
  hostName: string;
}

interface ServerCreateRoomResponse {
  roomId: string;
  roomCode: string;
  hostId: string;
  hostName: string;
  topic: string;
  description: string;
  maxParticipants: number;
  duration: number;
  preparationTime: number;
  serverExpiresAtMs: number;
  roomSeal: string;
  hostAccessGrant: string;
  serverNowMs: number;
  livekitConfigured: boolean;
}

export async function createPrivateGdRoom(params: CreateGdRoomParams): Promise<{
  room: GdRoom;
  serverNowMs: number;
  livekitConfigured: boolean;
}> {
  const created = await gdFetchJson<ServerCreateRoomResponse>('/api/gd/rooms/create', {
    method: 'POST',
    body: JSON.stringify(params),
  });

  const expiresAtTs = Timestamp.fromMillis(created.serverExpiresAtMs);

  // Batch 1: commit parent gdRooms/{roomId} and gdRoomCodes/{roomCode} first so Master Gate exists() succeeds
  const batch1 = writeBatch(db);
  const roomRef = doc(db, 'gdRooms', created.roomId);
  const codeRef = doc(db, 'gdRoomCodes', created.roomCode);

  batch1.set(roomRef, {
    roomId: created.roomId,
    roomCode: created.roomCode,
    hostId: created.hostId,
    hostName: created.hostName,
    topic: created.topic,
    description: created.description,
    maxParticipants: created.maxParticipants,
    duration: created.duration,
    preparationTime: created.preparationTime,
    status: 'waiting',
    isLocked: false,
    participantIds: [created.hostId],
    roomSeal: created.roomSeal,
    serverExpiresAtMs: created.serverExpiresAtMs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    expiresAt: expiresAtTs,
  });

  batch1.set(codeRef, {
    roomId: created.roomId,
    roomCode: created.roomCode,
    hostId: created.hostId,
    hostName: created.hostName,
    topic: created.topic,
    description: created.description,
    maxParticipants: created.maxParticipants,
    activeParticipantCount: 1,
    duration: created.duration,
    preparationTime: created.preparationTime,
    status: 'waiting',
    isLocked: false,
    roomSeal: created.roomSeal,
    serverExpiresAtMs: created.serverExpiresAtMs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    expiresAt: expiresAtTs,
  });

  try {
    await batch1.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gdRooms/${created.roomId}`);
  }

  // Step 2: create host's own participant doc (parent room is now committed)
  const hostParticipantRef = doc(
    db,
    'gdRooms',
    created.roomId,
    'participants',
    created.hostId
  );
  try {
    await setDoc(hostParticipantRef, {
      userId: created.hostId,
      displayName: created.hostName,
      role: 'host',
      status: 'approved',
      isMuted: false,
      isCameraOn: true,
      handRaised: false,
      accessGrant: created.hostAccessGrant,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `gdRooms/${created.roomId}/participants/${created.hostId}`
    );
  }

  return {
    room: {
      roomId: created.roomId,
      roomCode: created.roomCode,
      hostId: created.hostId,
      hostName: created.hostName,
      topic: created.topic,
      description: created.description,
      maxParticipants: created.maxParticipants,
      duration: created.duration,
      preparationTime: created.preparationTime,
      status: 'waiting',
      isLocked: false,
      participantIds: [created.hostId],
      roomSeal: created.roomSeal,
      serverExpiresAtMs: created.serverExpiresAtMs,
    },
    serverNowMs: created.serverNowMs,
    livekitConfigured: created.livekitConfigured,
  };
}

export async function lookupGdRoomByCode(roomCodeRaw: string): Promise<{
  lookup: GdRoomCodeLookup;
  serverNowMs: number;
}> {
  const normalizedCode = normalizeGdRoomCode(roomCodeRaw);
  const validation = await gdFetchJson<{
    validFormat: boolean;
    normalizedCode: string;
    serverNowMs: number;
  }>('/api/gd/rooms/validate-code', {
    method: 'POST',
    body: JSON.stringify({ roomCode: normalizedCode }),
  });

  const codeRef = doc(db, 'gdRoomCodes', validation.normalizedCode);
  let snap;
  try {
    snap = await getDoc(codeRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `gdRoomCodes/${validation.normalizedCode}`);
  }

  if (!snap.exists()) {
    throw new GdApiError(
      'Room not found. Double-check the room code or ask the host for a fresh invite.',
      'ROOM_NOT_FOUND',
      404
    );
  }

  const data = snap.data() as GdRoomCodeLookup;
  if (data.status === 'ended') {
    throw new GdApiError('This Group Discussion meeting has already ended.', 'ROOM_ENDED', 410);
  }
  if (validation.serverNowMs >= data.serverExpiresAtMs) {
    throw new GdApiError('This Group Discussion room has expired.', 'ROOM_EXPIRED', 410);
  }
  if (data.isLocked) {
    throw new GdApiError(
      'This room is currently locked by the host and not accepting new participants.',
      'ROOM_LOCKED',
      423
    );
  }
  if (data.activeParticipantCount >= data.maxParticipants) {
    throw new GdApiError(
      `This room is full (${data.activeParticipantCount}/${data.maxParticipants} participants).`,
      'ROOM_FULL',
      409
    );
  }

  return {
    lookup: data,
    serverNowMs: validation.serverNowMs,
  };
}

export async function requestToJoinGdRoom(
  lookup: GdRoomCodeLookup,
  userId: string,
  displayName: string
): Promise<'already_approved' | 'pending'> {
  const cleanName = (displayName || 'Participant').trim().slice(0, 100) || 'Participant';

  // Check existing participant status first
  const participantRef = doc(db, 'gdRooms', lookup.roomId, 'participants', userId);
  try {
    const pSnap = await getDoc(participantRef);
    if (pSnap.exists()) {
      const pData = pSnap.data() as GdParticipant;
      if (pData.status === 'removed') {
        throw new GdApiError(
          'You were removed from this Group Discussion room by the host.',
          'PARTICIPANT_REMOVED',
          403
        );
      }
      if (pData.status === 'approved') {
        return 'already_approved';
      }
    }
  } catch (err) {
    if (err instanceof GdApiError) throw err;
    // Ignore permission error if not readable yet; joinRequest gate will enforce access
  }

  const reqRef = doc(db, 'gdRooms', lookup.roomId, 'joinRequests', userId);
  try {
    const existingReq = await getDoc(reqRef);
    if (existingReq.exists()) {
      const reqData = existingReq.data() as GdJoinRequest;
      if (reqData.status === 'pending') {
        return 'pending';
      }
      await updateDoc(reqRef, {
        status: 'pending',
        displayName: cleanName,
        updatedAt: serverTimestamp(),
      });
      return 'pending';
    }

    await setDoc(reqRef, {
      userId,
      displayName: cleanName,
      status: 'pending',
      requestedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return 'pending';
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gdRooms/${lookup.roomId}/joinRequests/${userId}`);
  }
}

export async function cancelJoinRequest(roomId: string, userId: string): Promise<void> {
  const reqRef = doc(db, 'gdRooms', roomId, 'joinRequests', userId);
  try {
    await setDoc(
      reqRef,
      {
        userId,
        displayName: 'Withdrawn',
        status: 'rejected',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Best-effort cleanup
  }
}

function buildSealBody(room: GdRoom) {
  return {
    roomCode: room.roomCode,
    hostId: room.hostId,
    maxParticipants: room.maxParticipants,
    duration: room.duration,
    preparationTime: room.preparationTime,
    serverExpiresAtMs: room.serverExpiresAtMs,
    roomSeal: room.roomSeal,
  };
}

export async function approveGdJoinRequest(
  room: GdRoom,
  joinReq: GdJoinRequest,
  activeApprovedIds: string[]
): Promise<void> {
  const authResult = await gdFetchJson<{
    accessGrant: string;
    targetUserId: string;
    serverNowMs: number;
  }>(`/api/gd/rooms/${encodeURIComponent(room.roomId)}/authorize-participant`, {
    method: 'POST',
    body: JSON.stringify({
      ...buildSealBody(room),
      targetUserId: joinReq.userId,
      currentApprovedCount: activeApprovedIds.filter((id) => id !== joinReq.userId).length,
    }),
  });

  const participantRef = doc(db, 'gdRooms', room.roomId, 'participants', joinReq.userId);
  const existingParticipantSnap = await getDoc(participantRef);

  const nextParticipantIds = Array.from(
    new Set([...activeApprovedIds, joinReq.userId])
  ).slice(0, room.maxParticipants);

  const batch = writeBatch(db);
  const reqRef = doc(db, 'gdRooms', room.roomId, 'joinRequests', joinReq.userId);
  const roomRef = doc(db, 'gdRooms', room.roomId);
  const codeRef = doc(db, 'gdRoomCodes', room.roomCode);

  batch.update(reqRef, {
    status: 'approved',
    updatedAt: serverTimestamp(),
  });

  if (existingParticipantSnap.exists()) {
    batch.update(participantRef, {
      displayName: joinReq.displayName,
      status: 'approved',
      isMuted: true,
      handRaised: false,
      accessGrant: authResult.accessGrant,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(participantRef, {
      userId: joinReq.userId,
      displayName: joinReq.displayName,
      role: 'participant',
      status: 'approved',
      isMuted: true,
      isCameraOn: false,
      handRaised: false,
      accessGrant: authResult.accessGrant,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(roomRef, {
    participantIds: nextParticipantIds,
    updatedAt: serverTimestamp(),
  });

  batch.update(codeRef, {
    activeParticipantCount: nextParticipantIds.length,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gdRooms/${room.roomId}`);
  }
}

export async function rejectGdJoinRequest(roomId: string, targetUserId: string): Promise<void> {
  const reqRef = doc(db, 'gdRooms', roomId, 'joinRequests', targetUserId);
  try {
    await updateDoc(reqRef, {
      status: 'rejected',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `gdRooms/${roomId}/joinRequests/${targetUserId}`
    );
  }
}

export async function hostMuteGdParticipant(room: GdRoom, targetUserId: string): Promise<void> {
  await gdFetchJson(`/api/gd/rooms/${encodeURIComponent(room.roomId)}/moderate`, {
    method: 'POST',
    body: JSON.stringify({
      ...buildSealBody(room),
      action: 'muteParticipant',
      targetUserId,
    }),
  });

  const pRef = doc(db, 'gdRooms', room.roomId, 'participants', targetUserId);
  try {
    await updateDoc(pRef, {
      isMuted: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `gdRooms/${room.roomId}/participants/${targetUserId}`
    );
  }
}

export async function hostRemoveGdParticipant(
  room: GdRoom,
  targetUserId: string,
  remainingApprovedIds: string[]
): Promise<void> {
  await gdFetchJson(`/api/gd/rooms/${encodeURIComponent(room.roomId)}/moderate`, {
    method: 'POST',
    body: JSON.stringify({
      ...buildSealBody(room),
      action: 'removeParticipant',
      targetUserId,
    }),
  });

  const nextIds = Array.from(
    new Set([room.hostId, ...remainingApprovedIds.filter((id) => id !== targetUserId)])
  ).slice(0, room.maxParticipants);

  const batch = writeBatch(db);
  batch.update(doc(db, 'gdRooms', room.roomId, 'participants', targetUserId), {
    status: 'removed',
    isMuted: true,
    handRaised: false,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'gdRooms', room.roomId), {
    participantIds: nextIds,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'gdRoomCodes', room.roomCode), {
    activeParticipantCount: nextIds.length,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gdRooms/${room.roomId}`);
  }
}

export async function hostToggleGdRoomLock(room: GdRoom, lock: boolean): Promise<void> {
  await gdFetchJson(`/api/gd/rooms/${encodeURIComponent(room.roomId)}/moderate`, {
    method: 'POST',
    body: JSON.stringify({
      ...buildSealBody(room),
      action: lock ? 'lockRoom' : 'unlockRoom',
    }),
  });

  const batch = writeBatch(db);
  batch.update(doc(db, 'gdRooms', room.roomId), {
    isLocked: lock,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'gdRoomCodes', room.roomCode), {
    isLocked: lock,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gdRooms/${room.roomId}`);
  }
}

export async function hostEditGdRoomTopic(
  room: GdRoom,
  topic: string,
  description: string
): Promise<void> {
  const cleanTopic = topic.trim().slice(0, 200);
  const cleanDesc = description.trim().slice(0, 600);
  if (cleanTopic.length < 3) {
    throw new GdApiError('Topic must be at least 3 characters.', 'INVALID_TOPIC', 400);
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'gdRooms', room.roomId), {
    topic: cleanTopic,
    description: cleanDesc,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'gdRoomCodes', room.roomCode), {
    topic: cleanTopic,
    description: cleanDesc,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gdRooms/${room.roomId}`);
  }
}

export async function hostTransitionGdPhase(
  room: GdRoom,
  targetStatus: GdRoomStatus
): Promise<{
  prepStartedAtMs: number | null;
  prepEndsAtMs: number | null;
  startedAtMs: number | null;
  discussionEndsAtMs: number | null;
  endedAtMs: number | null;
  serverNowMs: number;
}> {
  const phase = await gdFetchJson<{
    status: GdRoomStatus;
    prepStartedAtMs: number | null;
    prepEndsAtMs: number | null;
    startedAtMs: number | null;
    discussionEndsAtMs: number | null;
    endedAtMs: number | null;
    serverNowMs: number;
  }>(`/api/gd/rooms/${encodeURIComponent(room.roomId)}/phase`, {
    method: 'POST',
    body: JSON.stringify({
      ...buildSealBody(room),
      targetStatus,
    }),
  });

  const batch = writeBatch(db);
  const roomPatch: Record<string, unknown> = {
    status: targetStatus,
    prepStartedAtMs: phase.prepStartedAtMs,
    prepEndsAtMs: phase.prepEndsAtMs,
    startedAtMs: phase.startedAtMs,
    discussionEndsAtMs: phase.discussionEndsAtMs,
    endedAtMs: phase.endedAtMs,
    updatedAt: serverTimestamp(),
  };
  if (targetStatus === 'active') {
    roomPatch.startedAt = serverTimestamp();
  }
  if (targetStatus === 'ended') {
    roomPatch.endedAt = serverTimestamp();
  }

  batch.update(doc(db, 'gdRooms', room.roomId), roomPatch);
  batch.update(doc(db, 'gdRoomCodes', room.roomCode), {
    status: targetStatus,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gdRooms/${room.roomId}`);
  }

  return phase;
}

export async function syncHostRoomMembership(
  room: GdRoom,
  approvedIds: string[]
): Promise<void> {
  const nextIds = Array.from(new Set([room.hostId, ...approvedIds])).slice(
    0,
    room.maxParticipants
  );
  const batch = writeBatch(db);
  batch.update(doc(db, 'gdRooms', room.roomId), {
    participantIds: nextIds,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'gdRoomCodes', room.roomCode), {
    activeParticipantCount: nextIds.length,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch {
    // Non-fatal background sync
  }
}

export async function updateSelfGdParticipantState(
  roomId: string,
  userId: string,
  patch: Partial<Pick<GdParticipant, 'isMuted' | 'isCameraOn' | 'handRaised' | 'displayName'>>
): Promise<void> {
  const pRef = doc(db, 'gdRooms', roomId, 'participants', userId);
  try {
    await updateDoc(pRef, {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `gdRooms/${roomId}/participants/${userId}`);
  }
}

export async function leaveGdRoom(roomId: string, userId: string): Promise<void> {
  const pRef = doc(db, 'gdRooms', roomId, 'participants', userId);
  try {
    await updateDoc(pRef, {
      status: 'left',
      isMuted: true,
      isCameraOn: false,
      handRaised: false,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `gdRooms/${roomId}/participants/${userId}`);
  }
}

const chatTimestamps: number[] = [];

export async function sendGdChatMessage(
  roomId: string,
  senderId: string,
  senderName: string,
  rawMessage: string
): Promise<void> {
  const message = rawMessage.trim().slice(0, 500);
  if (!message) return;

  const now = Date.now();
  while (chatTimestamps.length > 0 && now - chatTimestamps[0] > 10_000) {
    chatTimestamps.shift();
  }
  const lastSent = chatTimestamps[chatTimestamps.length - 1] ?? 0;
  if (now - lastSent < 900) {
    throw new GdApiError('Please wait a moment before sending another message.', 'CHAT_COOLDOWN', 429);
  }
  if (chatTimestamps.length >= 6) {
    throw new GdApiError('Chat rate limit reached. Slow down briefly.', 'CHAT_RATE_LIMIT', 429);
  }
  chatTimestamps.push(now);

  const messageId = `msg_${now}_${Math.random().toString(36).slice(2, 8)}`;
  const msgRef = doc(db, 'gdRooms', roomId, 'messages', messageId);

  try {
    await setDoc(msgRef, {
      messageId,
      senderId,
      senderName: (senderName || 'Participant').trim().slice(0, 100) || 'Participant',
      message,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gdRooms/${roomId}/messages/${messageId}`);
  }
}

export async function fetchLiveKitTokenForRoom(params: {
  room: GdRoom;
  accessGrant: string;
  displayName: string;
}): Promise<{
  token: string;
  livekitUrl: string;
  identity: string;
  isHost: boolean;
  expiresInSec: number;
  serverNowMs: number;
}> {
  return gdFetchJson(`/api/gd/rooms/${encodeURIComponent(params.room.roomId)}/livekit-token`, {
    method: 'POST',
    body: JSON.stringify({
      ...buildSealBody(params.room),
      accessGrant: params.accessGrant,
      displayName: params.displayName,
    }),
  });
}

export interface EvaluateGdRequest {
  roomId: string;
  roomCode: string;
  topic: string;
  description: string;
  duration: number;
  participantName: string;
  spokenTranscript: string;
  speakingDurationSec: number;
  turnCount: number;
  totalParticipants: number;
  language: InterviewLanguage;
  chatMessages: Array<{
    senderName: string;
    message: string;
    isSelf: boolean;
  }>;
}

export interface EvaluateGdResponse {
  overallScore: number;
  categoryScores: GdCategoryScores;
  strengths: string[];
  weaknesses: string[];
  improvements: string[];
  summary: string;
  evaluationBasis: GdEvaluationBasis;
  evaluationNote: string;
  speakingDurationSec: number;
  chatMessageCount: number;
}

export async function evaluateGdPerformance(
  payload: EvaluateGdRequest
): Promise<EvaluateGdResponse> {
  return gdFetchJson<EvaluateGdResponse>('/api/gd/evaluate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function saveGdEvaluationResult(params: {
  userId: string;
  roomId: string;
  roomCode: string;
  topic: string;
  evaluation: EvaluateGdResponse;
}): Promise<GdResult> {
  const resultId = `gdr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const ref = doc(db, 'gdResults', resultId);
  const record = {
    userId: params.userId,
    roomId: params.roomId,
    roomCode: params.roomCode,
    topic: params.topic.slice(0, 200),
    overallScore: params.evaluation.overallScore,
    categoryScores: params.evaluation.categoryScores,
    strengths: params.evaluation.strengths.slice(0, 6),
    weaknesses: params.evaluation.weaknesses.slice(0, 6),
    improvements: params.evaluation.improvements.slice(0, 6),
    summary: params.evaluation.summary.slice(0, 1500),
    evaluationBasis: params.evaluation.evaluationBasis,
    evaluationNote: params.evaluation.evaluationNote.slice(0, 600),
    speakingDurationSec: params.evaluation.speakingDurationSec,
    chatMessageCount: params.evaluation.chatMessageCount,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, record);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gdResults/${resultId}`);
  }

  return {
    id: resultId,
    ...record,
    createdAt: new Date().toISOString(),
  };
}

function toMillisSafe(val: unknown): number {
  if (!val) return 0;
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'object' && 'seconds' in val && typeof (val as { seconds: number }).seconds === 'number') {
    return (val as { seconds: number }).seconds * 1000;
  }
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export async function listUserGdResults(userId: string): Promise<GdResult[]> {
  if (!userId || userId.startsWith('local_')) return [];
  const q = query(collection(db, 'gdResults'), where('userId', '==', userId), limit(25));
  try {
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<GdResult, 'id'>),
      }))
      .sort((a, b) => toMillisSafe(b.createdAt) - toMillisSafe(a.createdAt))
      .slice(0, 20);
  } catch {
    return [];
  }
}

export async function listRecentUserGdRooms(userId: string): Promise<GdRoom[]> {
  if (!userId || userId.startsWith('local_')) return [];
  const q = query(
    collection(db, 'gdRooms'),
    where('participantIds', 'array-contains', userId),
    limit(15)
  );
  try {
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as GdRoom)
      .sort((a, b) => toMillisSafe(b.createdAt) - toMillisSafe(a.createdAt))
      .slice(0, 8);
  } catch {
    return [];
  }
}

export function subscribeToGdRoom(
  roomId: string,
  onData: (room: GdRoom | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const ref = doc(db, 'gdRooms', roomId);
  return onSnapshot(
    ref,
    (snap) => {
      onData(snap.exists() ? (snap.data() as GdRoom) : null);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.GET, `gdRooms/${roomId}`);
    }
  );
}

export function subscribeToGdJoinRequest(
  roomId: string,
  userId: string,
  onData: (req: GdJoinRequest | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const ref = doc(db, 'gdRooms', roomId, 'joinRequests', userId);
  return onSnapshot(
    ref,
    (snap) => {
      onData(snap.exists() ? (snap.data() as GdJoinRequest) : null);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.GET, `gdRooms/${roomId}/joinRequests/${userId}`);
    }
  );
}

export function subscribeToGdJoinRequests(
  roomId: string,
  onData: (requests: GdJoinRequest[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'gdRooms', roomId, 'joinRequests'),
    orderBy('requestedAt', 'asc'),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as GdJoinRequest));
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, `gdRooms/${roomId}/joinRequests`);
    }
  );
}

export function subscribeToGdParticipants(
  roomId: string,
  onData: (participants: GdParticipant[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'gdRooms', roomId, 'participants'),
    orderBy('joinedAt', 'asc'),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as GdParticipant));
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, `gdRooms/${roomId}/participants`);
    }
  );
}

export function subscribeToSelfGdParticipant(
  roomId: string,
  userId: string,
  onData: (participant: GdParticipant | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const ref = doc(db, 'gdRooms', roomId, 'participants', userId);
  return onSnapshot(
    ref,
    (snap) => {
      onData(snap.exists() ? (snap.data() as GdParticipant) : null);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.GET, `gdRooms/${roomId}/participants/${userId}`);
    }
  );
}

export function subscribeToGdMessages(
  roomId: string,
  onData: (messages: GdMessage[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'gdRooms', roomId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as GdMessage));
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, `gdRooms/${roomId}/messages`);
    }
  );
}
