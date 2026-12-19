import crypto from "crypto";
import { clampScore } from "./interviewSecurity.ts";

export const GD_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 unambiguous chars
export const GD_ROOM_CODE_REGEX = /^GD-[A-Z2-9]{6}$/;
export const GD_ALLOWED_DURATIONS = [5, 10, 15, 20] as const;
export const GD_ALLOWED_PREP_TIMES = [0, 30, 60, 120, 180] as const;
export const GD_MAX_PARTICIPANTS_MIN = 2;
export const GD_MAX_PARTICIPANTS_MAX = 8;

export type GdRoomStatus = "waiting" | "preparing" | "active" | "ended";
export type GdEvaluationBasis = "voice_and_chat" | "voice_only" | "text_only" | "insufficient_data";

export interface GdSealPayload {
  roomId: string;
  roomCode: string;
  hostId: string;
  maxParticipants: number;
  duration: number;
  preparationTime: number;
  serverExpiresAtMs: number;
}

export interface GdRoomRuntimeState extends GdSealPayload {
  topic: string;
  status: GdRoomStatus;
  isLocked: boolean;
  approvedUserIds: Set<string>;
  revokedUserIds: Set<string>;
  prepStartedAtMs: number | null;
  prepEndsAtMs: number | null;
  startedAtMs: number | null;
  discussionEndsAtMs: number | null;
  endedAtMs: number | null;
  lastActivityAtMs: number;
}

export interface ValidatedCreateRoomInput {
  topic: string;
  description: string;
  maxParticipants: number;
  duration: 5 | 10 | 15 | 20;
  preparationTime: 0 | 30 | 60 | 120 | 180;
  hostName: string;
}

export function resolveGdServerSecret(envSecret = process.env.GD_SERVER_SECRET): string {
  const trimmed = (envSecret || "").trim();
  if (trimmed.length >= 16) {
    return trimmed;
  }
  if (!cachedEphemeralSecret) {
    cachedEphemeralSecret = crypto.randomBytes(32).toString("hex");
  }
  return cachedEphemeralSecret;
}

let cachedEphemeralSecret: string | null = null;

export function normalizeGdRoomCode(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

export function isValidGdRoomCodeFormat(raw: unknown): boolean {
  const normalized = normalizeGdRoomCode(raw);
  return GD_ROOM_CODE_REGEX.test(normalized);
}

export function generateGdRoomCode(existingCodes?: { has: (code: string) => boolean }): string {
  for (let attempt = 0; attempt < 24; attempt++) {
    const bytes = crypto.randomBytes(6);
    let suffix = "";
    for (let i = 0; i < 6; i++) {
      // 256 is evenly divisible by 32, so modulo introduces zero modulo bias
      suffix += GD_CODE_ALPHABET[bytes[i] % GD_CODE_ALPHABET.length];
    }
    const candidate = `GD-${suffix}`;
    if (!existingCodes || !existingCodes.has(candidate)) {
      return candidate;
    }
  }
  throw new Error("Unable to allocate unique Group Discussion room code.");
}

export function generateGdRoomId(nowMs = Date.now()): string {
  return `gd_${nowMs.toString(36)}_${crypto.randomBytes(6).toString("hex")}`;
}

export function signRoomSeal(payload: GdSealPayload, secret = resolveGdServerSecret()): string {
  const serialized = [
    "roomSeal",
    payload.roomId,
    payload.roomCode,
    payload.hostId,
    String(payload.maxParticipants),
    String(payload.duration),
    String(payload.preparationTime),
    String(payload.serverExpiresAtMs),
  ].join("|");
  return crypto.createHmac("sha256", secret).update(serialized).digest("hex");
}

export function verifyRoomSeal(
  seal: unknown,
  payload: GdSealPayload,
  secret = resolveGdServerSecret()
): boolean {
  if (typeof seal !== "string" || !/^[a-f0-9]{64}$/i.test(seal.trim())) {
    return false;
  }
  const expected = signRoomSeal(payload, secret);
  try {
    return crypto.timingSafeEqual(Buffer.from(seal.trim(), "hex"), Buffer.from(expected, "hex"));
  } catch {
    return false;
  }
}

export function signAccessGrant(
  roomId: string,
  userId: string,
  serverExpiresAtMs: number,
  secret = resolveGdServerSecret()
): string {
  const serialized = ["accessGrant", roomId, userId, String(serverExpiresAtMs)].join("|");
  return crypto.createHmac("sha256", secret).update(serialized).digest("hex");
}

export function verifyAccessGrant(
  grant: unknown,
  roomId: string,
  userId: string,
  serverExpiresAtMs: number,
  secret = resolveGdServerSecret()
): boolean {
  if (typeof grant !== "string" || !/^[a-f0-9]{64}$/i.test(grant.trim())) {
    return false;
  }
  const expected = signAccessGrant(roomId, userId, serverExpiresAtMs, secret);
  try {
    return crypto.timingSafeEqual(Buffer.from(grant.trim(), "hex"), Buffer.from(expected, "hex"));
  } catch {
    return false;
  }
}

export function validateCreateRoomInput(
  raw: unknown
): { ok: true; data: ValidatedCreateRoomInput } | { ok: false; error: string } {
  const body = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const topic = typeof body.topic === "string" ? body.topic.trim() : "";
  if (topic.length < 3 || topic.length > 200) {
    return { ok: false, error: "Discussion topic must be between 3 and 200 characters." };
  }
  const description =
    typeof body.description === "string" ? body.description.trim().slice(0, 600) : "";

  const maxParticipants = Number(body.maxParticipants);
  if (
    !Number.isInteger(maxParticipants) ||
    maxParticipants < GD_MAX_PARTICIPANTS_MIN ||
    maxParticipants > GD_MAX_PARTICIPANTS_MAX
  ) {
    return {
      ok: false,
      error: `maxParticipants must be an integer between ${GD_MAX_PARTICIPANTS_MIN} and ${GD_MAX_PARTICIPANTS_MAX}.`,
    };
  }

  const duration = Number(body.duration);
  if (!GD_ALLOWED_DURATIONS.includes(duration as (typeof GD_ALLOWED_DURATIONS)[number])) {
    return { ok: false, error: "duration must be 5, 10, 15, or 20 minutes." };
  }

  const preparationTime =
    body.preparationTime === undefined ? 60 : Number(body.preparationTime);
  if (
    !GD_ALLOWED_PREP_TIMES.includes(
      preparationTime as (typeof GD_ALLOWED_PREP_TIMES)[number]
    )
  ) {
    return { ok: false, error: "preparationTime must be 0, 30, 60, 120, or 180 seconds." };
  }

  const rawHostName = typeof body.hostName === "string" ? body.hostName.trim() : "";
  const hostName = (rawHostName || "Host").slice(0, 100);

  return {
    ok: true,
    data: {
      topic,
      description,
      maxParticipants,
      duration: duration as 5 | 10 | 15 | 20,
      preparationTime: preparationTime as 0 | 30 | 60 | 120 | 180,
      hostName,
    },
  };
}

export function computeRoomExpiryMs(durationMin: number, prepSec: number, nowMs = Date.now()): number {
  const sessionSpanMs = durationMin * 60_000 + prepSec * 1000 + 2 * 3600_000;
  return nowMs + Math.max(sessionSpanMs, 3 * 3600_000);
}

export function getLiveKitRestUrl(wsUrl: string): string {
  const trimmed = wsUrl.trim();
  if (/^wss:\/\//i.test(trimmed)) {
    return trimmed.replace(/^wss:\/\//i, "https://");
  }
  if (/^ws:\/\//i.test(trimmed)) {
    return trimmed.replace(/^ws:\/\//i, "http://");
  }
  return trimmed;
}

export function getLiveKitServerConfig(): {
  configured: boolean;
  url: string;
  restUrl: string;
  apiKey: string;
  apiSecret: string;
} {
  const url = (process.env.LIVEKIT_URL || "").trim();
  const apiKey = (process.env.LIVEKIT_API_KEY || "").trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET || "").trim();
  const configured = Boolean(url && apiKey && apiSecret && /^wss?:\/\//i.test(url));
  return {
    configured,
    url,
    restUrl: configured ? getLiveKitRestUrl(url) : "",
    apiKey,
    apiSecret,
  };
}

export function reconcileGdScores(raw: Record<string, unknown>, basis: GdEvaluationBasis) {
  const cs = (raw.categoryScores && typeof raw.categoryScores === "object"
    ? raw.categoryScores
    : {}) as Record<string, unknown>;

  const communication = clampScore(cs.communication, 0, 100);
  const contentRelevance = clampScore(cs.contentRelevance, 0, 100);
  const clarity = clampScore(cs.clarity, 0, 100);
  const participation = clampScore(cs.participation, 0, 100);
  const leadership = clampScore(cs.leadership, 0, 100);
  const teamwork = clampScore(cs.teamwork, 0, 100);
  const listeningAndInteraction = clampScore(cs.listeningAndInteraction, 0, 100);

  const avg = Math.round(
    (communication +
      contentRelevance +
      clarity +
      participation +
      leadership +
      teamwork +
      listeningAndInteraction) /
      7
  );
  const rawOverall = clampScore(raw.overallScore, 0, 100);
  const overallScore =
    basis === "insufficient_data"
      ? 0
      : Math.abs(rawOverall - avg) > 15
      ? avg
      : rawOverall;

  return {
    overallScore,
    categoryScores: {
      communication,
      contentRelevance,
      clarity,
      participation,
      leadership,
      teamwork,
      listeningAndInteraction,
    },
  };
}

export class GdRoomRegistry {
  private readonly rooms = new Map<string, GdRoomRuntimeState>();
  private readonly codeToRoomId = new Map<string, string>();

  createRoomRecord(params: {
    roomId?: string;
    roomCode?: string;
    hostId: string;
    topic: string;
    maxParticipants: number;
    duration: number;
    preparationTime: number;
    nowMs?: number;
  }): GdRoomRuntimeState {
    const nowMs = params.nowMs ?? Date.now();
    const roomId = params.roomId || generateGdRoomId(nowMs);
    const roomCode = params.roomCode || generateGdRoomCode(this.codeToRoomId);
    const serverExpiresAtMs = computeRoomExpiryMs(params.duration, params.preparationTime, nowMs);

    const record: GdRoomRuntimeState = {
      roomId,
      roomCode,
      hostId: params.hostId,
      topic: params.topic,
      maxParticipants: params.maxParticipants,
      duration: params.duration,
      preparationTime: params.preparationTime,
      serverExpiresAtMs,
      status: "waiting",
      isLocked: false,
      approvedUserIds: new Set([params.hostId]),
      revokedUserIds: new Set(),
      prepStartedAtMs: null,
      prepEndsAtMs: null,
      startedAtMs: null,
      discussionEndsAtMs: null,
      endedAtMs: null,
      lastActivityAtMs: nowMs,
    };

    this.rooms.set(roomId, record);
    this.codeToRoomId.set(roomCode, roomId);
    return record;
  }

  getByRoomId(roomId: string): GdRoomRuntimeState | undefined {
    return this.rooms.get(roomId);
  }

  getByRoomCode(roomCode: string): GdRoomRuntimeState | undefined {
    const normalized = normalizeGdRoomCode(roomCode);
    const id = this.codeToRoomId.get(normalized);
    return id ? this.rooms.get(id) : undefined;
  }

  markApproved(roomId: string, userId: string, nowMs = Date.now()): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.revokedUserIds.delete(userId);
    room.approvedUserIds.add(userId);
    room.lastActivityAtMs = nowMs;
  }

  revokeParticipant(roomId: string, userId: string, nowMs = Date.now()): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.approvedUserIds.delete(userId);
    room.revokedUserIds.add(userId);
    room.lastActivityAtMs = nowMs;
  }

  isRevoked(roomId: string, userId: string): boolean {
    const room = this.rooms.get(roomId);
    return room ? room.revokedUserIds.has(userId) : false;
  }

  setLocked(roomId: string, isLocked: boolean, nowMs = Date.now()): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.isLocked = isLocked;
    room.lastActivityAtMs = nowMs;
  }

  transitionPhase(
    roomId: string,
    targetStatus: GdRoomStatus,
    nowMs = Date.now()
  ): {
    status: GdRoomStatus;
    prepStartedAtMs: number | null;
    prepEndsAtMs: number | null;
    startedAtMs: number | null;
    discussionEndsAtMs: number | null;
    endedAtMs: number | null;
  } | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    if (room.status === "ended" && targetStatus !== "ended") {
      return null;
    }

    if (targetStatus === "preparing") {
      const prepSec = room.preparationTime > 0 ? room.preparationTime : 60;
      room.status = "preparing";
      room.prepStartedAtMs = nowMs;
      room.prepEndsAtMs = nowMs + prepSec * 1000;
    } else if (targetStatus === "active") {
      room.status = "active";
      room.startedAtMs = nowMs;
      room.discussionEndsAtMs = nowMs + room.duration * 60_000;
    } else if (targetStatus === "ended") {
      room.status = "ended";
      room.endedAtMs = nowMs;
    } else {
      room.status = "waiting";
    }
    room.lastActivityAtMs = nowMs;
    return {
      status: room.status,
      prepStartedAtMs: room.prepStartedAtMs,
      prepEndsAtMs: room.prepEndsAtMs,
      startedAtMs: room.startedAtMs,
      discussionEndsAtMs: room.discussionEndsAtMs,
      endedAtMs: room.endedAtMs,
    };
  }

  cleanupExpired(nowMs = Date.now()): string[] {
    const removed: string[] = [];
    for (const [roomId, room] of this.rooms.entries()) {
      const endedRetentionExceeded =
        room.status === "ended" && room.endedAtMs !== null && nowMs - room.endedAtMs > 6 * 3600_000;
      if (nowMs >= room.serverExpiresAtMs || endedRetentionExceeded) {
        this.rooms.delete(roomId);
        if (this.codeToRoomId.get(room.roomCode) === roomId) {
          this.codeToRoomId.delete(room.roomCode);
        }
        removed.push(roomId);
      }
    }
    return removed;
  }

  size(): number {
    return this.rooms.size;
  }
}
