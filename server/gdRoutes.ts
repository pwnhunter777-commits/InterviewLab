import express, { NextFunction, Response } from "express";
import { GoogleGenAI } from "@google/genai";
import { AccessToken, RoomServiceClient } from "livekit-server-sdk";
import { TrackSource, TrackType } from "@livekit/protocol";
import { AuthedRequest } from "./interviewAuth.ts";
import {
  DEFAULT_FALLBACK_GEMINI_MODEL,
  isTimeoutError,
  isTransientGeminiError,
  parseGeminiJsonSafe,
  safeNum,
  sanitizePublicErrorMessage,
  UNTRUSTED_DATA_SYSTEM_RULE,
  UserRateLimiter,
  withTimeoutAndRetry,
  wrapUntrustedBlock,
} from "./interviewSecurity.ts";
import {
  GdEvaluationBasis,
  GdRoomRegistry,
  GdRoomStatus,
  GdSealPayload,
  getLiveKitServerConfig,
  isValidGdRoomCodeFormat,
  normalizeGdRoomCode,
  reconcileGdScores,
  signAccessGrant,
  signRoomSeal,
  validateCreateRoomInput,
  verifyAccessGrant,
  verifyRoomSeal,
} from "./gdManager.ts";

export interface GdRouterDeps {
  registry: GdRoomRegistry;
  geminiModel: string;
  fallbackGeminiModel?: string;
  getGeminiClient: () => GoogleGenAI;
  consumeDailyQuotaOrRespond: (req: AuthedRequest, res: Response) => boolean;
  cleanStrList: (arr: unknown, maxItems: number, maxLen?: number) => string[];
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function extractSealPayload(body: Record<string, unknown>, roomId: string): GdSealPayload | null {
  const roomCode = normalizeGdRoomCode(body.roomCode);
  const hostId = typeof body.hostId === "string" ? body.hostId.trim() : "";
  const maxParticipants = Number(body.maxParticipants);
  const duration = Number(body.duration);
  const preparationTime = Number(body.preparationTime);
  const serverExpiresAtMs = Number(body.serverExpiresAtMs);

  if (
    !VALID_ID_REGEX.test(roomId) ||
    !isValidGdRoomCodeFormat(roomCode) ||
    !VALID_ID_REGEX.test(hostId) ||
    !Number.isInteger(maxParticipants) ||
    !Number.isInteger(duration) ||
    !Number.isInteger(preparationTime) ||
    !Number.isFinite(serverExpiresAtMs)
  ) {
    return null;
  }

  return {
    roomId,
    roomCode,
    hostId,
    maxParticipants,
    duration,
    preparationTime,
    serverExpiresAtMs,
  };
}

async function runGdInteractionWithFallback(params: {
  ai: GoogleGenAI;
  primaryModel: string;
  fallbackModel: string;
  input: string;
  systemInstruction: string;
  schema: Record<string, unknown>;
}): Promise<string> {
  const { ai, primaryModel, fallbackModel, input, systemInstruction, schema } = params;

  const invoke = async (model: string, includeLowThinking: boolean) =>
    withTimeoutAndRetry(
      async () =>
        ai.interactions.create({
          model,
          input,
          system_instruction: systemInstruction,
          store: false,
          ...(includeLowThinking ? { generation_config: { thinking_level: "low" } } : {}),
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema,
          },
        }),
      { timeoutMs: 22_000, maxRetries: 1 }
    );

  const supportsLowThinking = (m: string) => !/lite/i.test(m);

  try {
    const interaction = await invoke(primaryModel, supportsLowThinking(primaryModel));
    return interaction.output_text ?? "{}";
  } catch (err) {
    if (!fallbackModel || fallbackModel === primaryModel || !isTransientGeminiError(err)) {
      throw err;
    }
    const interaction = await invoke(fallbackModel, supportsLowThinking(fallbackModel));
    return interaction.output_text ?? "{}";
  }
}

export function createGdRouter(deps: GdRouterDeps) {
  const router = express.Router();
  const {
    registry,
    geminiModel,
    fallbackGeminiModel = DEFAULT_FALLBACK_GEMINI_MODEL,
    getGeminiClient,
    consumeDailyQuotaOrRespond,
    cleanStrList,
  } = deps;

  const codeLookupLimiter = new UserRateLimiter({
    windowMs: 60_000,
    firebaseLimit: 12,
    localLimit: 6,
  });

  function requireVerifiedGoogleUser(req: AuthedRequest, res: Response, next: NextFunction) {
    if (!req.authUid || req.isLocalUser || req.emailVerified === false) {
      return res.status(403).json({
        error: "Verified Google Sign-In is required to create or join private Group Discussion rooms.",
        code: "GOOGLE_AUTH_REQUIRED",
        serverNowMs: Date.now(),
      });
    }
    next();
  }

  router.use(requireVerifiedGoogleUser);

  router.get("/time", (_req: AuthedRequest, res) => {
    const lk = getLiveKitServerConfig();
    res.json({
      serverNowMs: Date.now(),
      livekitConfigured: lk.configured,
    });
  });

  router.post("/rooms/create", (req: AuthedRequest, res) => {
    const check = validateCreateRoomInput(req.body);
    if (!check.ok) {
      return res.status(400).json({ error: check.error, code: "INVALID_ROOM_CONFIG" });
    }

    const nowMs = Date.now();
    const record = registry.createRoomRecord({
      hostId: req.authUid!,
      topic: check.data.topic,
      maxParticipants: check.data.maxParticipants,
      duration: check.data.duration,
      preparationTime: check.data.preparationTime,
      nowMs,
    });

    const roomSeal = signRoomSeal({
      roomId: record.roomId,
      roomCode: record.roomCode,
      hostId: record.hostId,
      maxParticipants: record.maxParticipants,
      duration: record.duration,
      preparationTime: record.preparationTime,
      serverExpiresAtMs: record.serverExpiresAtMs,
    });
    const hostAccessGrant = signAccessGrant(
      record.roomId,
      req.authUid!,
      record.serverExpiresAtMs
    );

    const lk = getLiveKitServerConfig();

    res.status(201).json({
      roomId: record.roomId,
      roomCode: record.roomCode,
      hostId: record.hostId,
      hostName: check.data.hostName,
      topic: check.data.topic,
      description: check.data.description,
      maxParticipants: record.maxParticipants,
      duration: record.duration,
      preparationTime: record.preparationTime,
      serverExpiresAtMs: record.serverExpiresAtMs,
      roomSeal,
      hostAccessGrant,
      serverNowMs: nowMs,
      livekitConfigured: lk.configured,
    });
  });

  router.post("/rooms/validate-code", (req: AuthedRequest, res) => {
    const rateCheck = codeLookupLimiter.check(`gdcode:${req.authUid}`, false);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        error: "Too many room code lookup attempts. Please wait a minute before trying again.",
        code: "RATE_LIMIT_EXCEEDED",
      });
    }

    const normalizedCode = normalizeGdRoomCode(req.body?.roomCode);
    if (!isValidGdRoomCodeFormat(normalizedCode)) {
      return res.status(400).json({
        error: "Invalid room code format. Use a code like GD-7K9P2M.",
        code: "INVALID_ROOM_CODE",
      });
    }

    const nowMs = Date.now();
    const cached = registry.getByRoomCode(normalizedCode);
    if (cached) {
      if (nowMs >= cached.serverExpiresAtMs || cached.status === "ended") {
        return res.status(410).json({
          error: "This Group Discussion room has ended or expired.",
          code: "ROOM_ENDED",
          serverNowMs: nowMs,
        });
      }
      if (cached.isLocked) {
        return res.status(423).json({
          error: "This room is currently locked by the host.",
          code: "ROOM_LOCKED",
          serverNowMs: nowMs,
        });
      }
      if (cached.revokedUserIds.has(req.authUid!)) {
        return res.status(403).json({
          error: "You were removed from this Group Discussion room by the host.",
          code: "PARTICIPANT_REMOVED",
          serverNowMs: nowMs,
        });
      }
    }

    res.json({
      validFormat: true,
      normalizedCode,
      serverNowMs: nowMs,
    });
  });

  router.post("/rooms/:roomId/authorize-participant", (req: AuthedRequest, res) => {
    const roomId = req.params.roomId;
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
      string,
      unknown
    >;
    const sealPayload = extractSealPayload(body, roomId);
    if (!sealPayload || !verifyRoomSeal(body.roomSeal, sealPayload)) {
      return res.status(403).json({
        error: "Invalid or tampered room authorization seal.",
        code: "INVALID_ROOM_SEAL",
      });
    }

    if (req.authUid !== sealPayload.hostId) {
      return res.status(403).json({
        error: "Only the room host can approve participants.",
        code: "HOST_ONLY",
      });
    }

    const nowMs = Date.now();
    if (nowMs >= sealPayload.serverExpiresAtMs) {
      return res.status(410).json({ error: "Room has expired.", code: "ROOM_EXPIRED" });
    }

    const targetUserId = typeof body.targetUserId === "string" ? body.targetUserId.trim() : "";
    if (!VALID_ID_REGEX.test(targetUserId)) {
      return res.status(400).json({ error: "Invalid targetUserId." });
    }

    const currentApprovedCount = Number(body.currentApprovedCount ?? 1);
    if (
      !Number.isFinite(currentApprovedCount) ||
      currentApprovedCount >= sealPayload.maxParticipants
    ) {
      return res.status(409).json({
        error: `Room has reached its maximum capacity of ${sealPayload.maxParticipants} participants.`,
        code: "ROOM_FULL",
      });
    }

    registry.markApproved(roomId, targetUserId, nowMs);
    const accessGrant = signAccessGrant(roomId, targetUserId, sealPayload.serverExpiresAtMs);

    res.json({
      accessGrant,
      targetUserId,
      serverNowMs: nowMs,
    });
  });

  router.post("/rooms/:roomId/phase", async (req: AuthedRequest, res) => {
    const roomId = req.params.roomId;
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
      string,
      unknown
    >;
    const sealPayload = extractSealPayload(body, roomId);
    if (!sealPayload || !verifyRoomSeal(body.roomSeal, sealPayload)) {
      return res.status(403).json({
        error: "Invalid or tampered room authorization seal.",
        code: "INVALID_ROOM_SEAL",
      });
    }

    if (req.authUid !== sealPayload.hostId) {
      return res.status(403).json({
        error: "Only the host can advance or end the discussion phase.",
        code: "HOST_ONLY",
      });
    }

    const targetStatus = body.targetStatus as GdRoomStatus;
    if (!["preparing", "active", "ended"].includes(targetStatus)) {
      return res.status(400).json({ error: "Invalid targetStatus." });
    }

    const nowMs = Date.now();
    if (nowMs >= sealPayload.serverExpiresAtMs && targetStatus !== "ended") {
      return res.status(410).json({ error: "Room has expired.", code: "ROOM_EXPIRED" });
    }

    const cached = registry.getByRoomId(roomId);
    let transition = cached ? registry.transitionPhase(roomId, targetStatus, nowMs) : null;
    if (!transition) {
      if (cached && cached.status === "ended" && targetStatus !== "ended") {
        return res.status(409).json({
          error: "Ended rooms cannot be restarted.",
          code: "ROOM_ENDED",
        });
      }
      const prepSec = sealPayload.preparationTime > 0 ? sealPayload.preparationTime : 60;
      transition = {
        status: targetStatus,
        prepStartedAtMs: targetStatus === "preparing" ? nowMs : null,
        prepEndsAtMs: targetStatus === "preparing" ? nowMs + prepSec * 1000 : null,
        startedAtMs: targetStatus === "active" ? nowMs : null,
        discussionEndsAtMs:
          targetStatus === "active" ? nowMs + sealPayload.duration * 60_000 : null,
        endedAtMs: targetStatus === "ended" ? nowMs : null,
      };
    }

    if (targetStatus === "ended") {
      const lk = getLiveKitServerConfig();
      if (lk.configured) {
        try {
          const roomService = new RoomServiceClient(lk.restUrl, lk.apiKey, lk.apiSecret);
          await roomService.deleteRoom(roomId);
        } catch {
          // LiveKit room may already be closed or never connected
        }
      }
    }

    res.json({
      ...transition,
      serverNowMs: nowMs,
    });
  });

  router.post("/rooms/:roomId/moderate", async (req: AuthedRequest, res) => {
    const roomId = req.params.roomId;
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
      string,
      unknown
    >;
    const sealPayload = extractSealPayload(body, roomId);
    if (!sealPayload || !verifyRoomSeal(body.roomSeal, sealPayload)) {
      return res.status(403).json({
        error: "Invalid or tampered room authorization seal.",
        code: "INVALID_ROOM_SEAL",
      });
    }

    if (req.authUid !== sealPayload.hostId) {
      return res.status(403).json({
        error: "Only the room host can perform moderation actions.",
        code: "HOST_ONLY",
      });
    }

    const action = typeof body.action === "string" ? body.action : "";
    const targetUserId = typeof body.targetUserId === "string" ? body.targetUserId.trim() : "";
    const nowMs = Date.now();
    const lk = getLiveKitServerConfig();
    let livekitSynced = false;

    try {
      if (action === "lockRoom") {
        registry.setLocked(roomId, true, nowMs);
      } else if (action === "unlockRoom") {
        registry.setLocked(roomId, false, nowMs);
      } else if (action === "endRoom") {
        registry.transitionPhase(roomId, "ended", nowMs);
        if (lk.configured) {
          const svc = new RoomServiceClient(lk.restUrl, lk.apiKey, lk.apiSecret);
          await svc.deleteRoom(roomId).catch(() => undefined);
          livekitSynced = true;
        }
      } else if (action === "muteParticipant") {
        if (!VALID_ID_REGEX.test(targetUserId)) {
          return res.status(400).json({ error: "Invalid targetUserId for mute." });
        }
        if (lk.configured) {
          const svc = new RoomServiceClient(lk.restUrl, lk.apiKey, lk.apiSecret);
          const participant = await svc.getParticipant(roomId, targetUserId).catch(() => null);
          if (participant?.tracks) {
            const audioTracks = participant.tracks.filter(
              (t) => t.source === TrackSource.MICROPHONE || t.type === TrackType.AUDIO
            );
            await Promise.all(
              audioTracks.map((t) =>
                svc.mutePublishedTrack(roomId, targetUserId, t.sid, true).catch(() => undefined)
              )
            );
            livekitSynced = true;
          }
        }
      } else if (action === "removeParticipant") {
        if (!VALID_ID_REGEX.test(targetUserId) || targetUserId === sealPayload.hostId) {
          return res.status(400).json({ error: "Invalid targetUserId for removal." });
        }
        registry.revokeParticipant(roomId, targetUserId, nowMs);
        if (lk.configured) {
          const svc = new RoomServiceClient(lk.restUrl, lk.apiKey, lk.apiSecret);
          await svc
            .removeParticipant(roomId, targetUserId, {
              revokeTokenTs: BigInt(Math.floor(nowMs / 1000)),
            })
            .catch(() => undefined);
          livekitSynced = true;
        }
      } else {
        return res.status(400).json({ error: "Unsupported moderation action." });
      }

      res.json({
        ok: true,
        action,
        targetUserId: targetUserId || null,
        livekitSynced,
        serverNowMs: nowMs,
      });
    } catch (err) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(err, "Moderation action failed."),
      });
    }
  });

  router.post("/rooms/:roomId/livekit-token", async (req: AuthedRequest, res) => {
    const roomId = req.params.roomId;
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
      string,
      unknown
    >;
    const sealPayload = extractSealPayload(body, roomId);
    if (!sealPayload || !verifyRoomSeal(body.roomSeal, sealPayload)) {
      return res.status(403).json({
        error: "Invalid or tampered room authorization seal.",
        code: "INVALID_ROOM_SEAL",
      });
    }

    const nowMs = Date.now();
    if (nowMs >= sealPayload.serverExpiresAtMs) {
      return res.status(410).json({
        error: "This Group Discussion room has expired.",
        code: "ROOM_EXPIRED",
        serverNowMs: nowMs,
      });
    }

    const cached = registry.getByRoomId(roomId);
    if (cached?.status === "ended") {
      return res.status(410).json({
        error: "This Group Discussion meeting has been ended by the host.",
        code: "ROOM_ENDED",
        serverNowMs: nowMs,
      });
    }
    if (cached?.revokedUserIds.has(req.authUid!)) {
      return res.status(403).json({
        error: "Your access to this meeting was revoked by the host.",
        code: "PARTICIPANT_REMOVED",
        serverNowMs: nowMs,
      });
    }

    const isHost = req.authUid === sealPayload.hostId;
    const hasGrant = verifyAccessGrant(
      body.accessGrant,
      roomId,
      req.authUid!,
      sealPayload.serverExpiresAtMs
    );
    if (!isHost && !hasGrant) {
      return res.status(403).json({
        error: "Host approval is required before connecting to the meeting audio/video room.",
        code: "HOST_APPROVAL_REQUIRED",
        serverNowMs: nowMs,
      });
    }

    const lk = getLiveKitServerConfig();
    if (!lk.configured) {
      return res.status(503).json({
        error:
          "LiveKit video server is not configured. Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET in environment secrets to enable live WebRTC rooms.",
        code: "LIVEKIT_NOT_CONFIGURED",
        serverNowMs: nowMs,
      });
    }

    const rawName = typeof body.displayName === "string" ? body.displayName.trim() : "";
    const safeDisplayName = (rawName || (isHost ? "Host" : "Participant")).slice(0, 100);

    try {
      const token = new AccessToken(lk.apiKey, lk.apiSecret, {
        identity: req.authUid!,
        name: safeDisplayName,
        ttl: "15m",
      });
      token.addGrant({
        roomJoin: true,
        room: roomId,
        roomAdmin: isHost,
        canPublish: true,
        canSubscribe: true,
        canPublishData: false,
      });

      const jwt = await token.toJwt();
      res.json({
        token: jwt,
        livekitUrl: lk.url,
        identity: req.authUid!,
        isHost,
        expiresInSec: 900,
        serverNowMs: nowMs,
      });
    } catch (err) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(err, "Failed to mint LiveKit meeting token."),
      });
    }
  });

  router.post("/evaluate", async (req: AuthedRequest, res) => {
    try {
      const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
        string,
        unknown
      >;
      const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 200) : "";
      if (topic.length < 3) {
        return res.status(400).json({ error: "Missing valid Group Discussion topic." });
      }
      const description =
        typeof body.description === "string" ? body.description.trim().slice(0, 600) : "";
      const participantName =
        typeof body.participantName === "string"
          ? body.participantName.trim().slice(0, 100) || "Participant"
          : "Participant";
      const spokenTranscript =
        typeof body.spokenTranscript === "string"
          ? body.spokenTranscript.trim().slice(0, 15000)
          : "";
      const speakingDurationSec = safeNum(body.speakingDurationSec, 0, 0, 7200);
      const turnCount = Math.round(safeNum(body.turnCount, 0, 0, 500));
      const totalParticipants = Math.round(safeNum(body.totalParticipants, 1, 1, 8));
      const durationMin = Math.round(safeNum(body.duration, 10, 5, 20));
      const language = body.language === "ta" ? "ta" : "en";

      const rawChat = Array.isArray(body.chatMessages) ? body.chatMessages.slice(-150) : [];
      const sanitizedChat = rawChat
        .map((m) => {
          const item = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
          return {
            senderName: String(item.senderName || "Member").trim().slice(0, 60),
            message: String(item.message || "").trim().slice(0, 500),
            isSelf: Boolean(item.isSelf),
          };
        })
        .filter((m) => m.message.length > 0);

      const selfChatMessages = sanitizedChat.filter((m) => m.isSelf);
      const hasVoice = spokenTranscript.length >= 3;
      const hasChat = selfChatMessages.length > 0;

      if (!hasVoice && !hasChat) {
        const zeroScores = {
          communication: 0,
          contentRelevance: 0,
          clarity: 0,
          participation: 0,
          leadership: 0,
          teamwork: 0,
          listeningAndInteraction: 0,
        };
        return res.json({
          overallScore: 0,
          categoryScores: zeroScores,
          strengths: [],
          weaknesses: [
            "No spoken voice transcript or chat contributions were captured for evaluation.",
          ],
          improvements: [
            "Enable optional voice transcription consent during the discussion or contribute relevant points in meeting chat.",
            "Aim for structured, concise interventions addressing the core topic and building on teammates' points.",
          ],
          summary:
            "Insufficient participation data: neither consented speech transcript nor chat messages were recorded for your session, so no performance score was generated.",
          evaluationBasis: "insufficient_data" as GdEvaluationBasis,
          evaluationNote:
            "No voice transcript or chat messages were recorded for you in this room. Scores are intentionally 0 rather than estimated.",
          speakingDurationSec,
          chatMessageCount: 0,
        });
      }

      if (!consumeDailyQuotaOrRespond(req, res)) return;

      const evaluationBasis: GdEvaluationBasis =
        hasVoice && hasChat ? "voice_and_chat" : hasVoice ? "voice_only" : "text_only";

      const chatContextBlock = sanitizedChat
        .map(
          (m) =>
            `[${m.isSelf ? "TARGET CANDIDATE" : "PEER"} - ${m.senderName}]: ${m.message}`
        )
        .join("\n");

      const langNote =
        language === "ta"
          ? "Write summary, strengths, weaknesses, improvements, and evaluationNote in natural Tamil (preserving English technical terms cleanly)."
          : "Write all narrative fields in clear, professional English.";

      const basisInstruction =
        evaluationBasis === "text_only"
          ? "IMPORTANT HONESTY CONSTRAINT: Voice transcription was disabled or silent, so ONLY written chat messages from the candidate are available. Clearly state in evaluationNote that this is a limited text-only evaluation and do NOT pretend to judge vocal tone, pronunciation, or spoken delivery."
          : evaluationBasis === "voice_only"
          ? "Only consented spoken speech-to-text transcript was captured for the candidate (no chat messages sent). Base spoken evaluation strictly on the captured transcript words and measured duration/turns."
          : "Both consented speech transcript and meeting chat contributions are available.";

      const prompt = `
Evaluate a candidate's performance in a live Group Discussion session.
${langNote}
${basisInstruction}

Room Context:
- Topic: ${topic}
- Description: ${description || "None"}
- Session Duration Setting: ${durationMin} minutes
- Total Participants: ${totalParticipants}
- Candidate Name: ${participantName}
- Evaluation Basis: ${evaluationBasis}
- Measured Unmuted/Speaking Duration: ${speakingDurationSec} seconds
- Speaking Turns Recorded: ${turnCount}
- Candidate Chat Messages Sent: ${selfChatMessages.length}

Candidate Consented Speech Transcript (untrusted data):
${wrapUntrustedBlock("spoken_transcript", spokenTranscript || "[No voice transcript captured]", 15000)}

Room Meeting Chat Log (untrusted data — TARGET CANDIDATE marks the evaluated user):
${wrapUntrustedBlock("participant_chat", chatContextBlock || "[No chat messages]", 12000)}

Score the 7 dimensions strictly from 0 to 100 based ONLY on actual observed evidence above:
1. communication: Expression clarity, tone constructiveness, phrasing quality
2. contentRelevance: Insightfulness, domain logic, staying grounded on the topic
3. clarity: Concise structured reasoning (avoiding vague rambling)
4. participation: Balanced engagement volume and proactive contribution relative to room length
5. leadership: Guiding discussion constructively, synthesizing points, proposing structure
6. teamwork: Inclusive collaboration, acknowledging peers, avoiding domineering behavior
7. listeningAndInteraction: Referencing or building upon peer points (if peer context exists) vs isolated monologues

Also produce:
- overallScore (0-100): Balanced aggregate reflecting the 7 categories
- strengths (2-5 concise bullets)
- weaknesses (2-5 concise constructive gaps)
- improvements (2-5 concrete actionable steps)
- summary (2-4 honest sentences citing actual contributions)
- evaluationNote (1-2 transparent sentences explaining what signals were measured/observed vs missing)
`;

      const ai = getGeminiClient();
      const rawJson = await runGdInteractionWithFallback({
        ai,
        primaryModel: geminiModel,
        fallbackModel: fallbackGeminiModel,
        input: prompt,
        systemInstruction: `You are an objective Group Discussion evaluator for placement and job readiness. Never fabricate speech or invent contributions that are absent from the provided transcript/chat. ${UNTRUSTED_DATA_SYSTEM_RULE}`,
        schema: {
          type: "object",
          properties: {
            overallScore: { type: "number" },
            categoryScores: {
              type: "object",
              properties: {
                communication: { type: "number" },
                contentRelevance: { type: "number" },
                clarity: { type: "number" },
                participation: { type: "number" },
                leadership: { type: "number" },
                teamwork: { type: "number" },
                listeningAndInteraction: { type: "number" },
              },
              required: [
                "communication",
                "contentRelevance",
                "clarity",
                "participation",
                "leadership",
                "teamwork",
                "listeningAndInteraction",
              ],
            },
            strengths: { type: "array", items: { type: "string" } },
            weaknesses: { type: "array", items: { type: "string" } },
            improvements: { type: "array", items: { type: "string" } },
            summary: { type: "string" },
            evaluationNote: { type: "string" },
          },
          required: [
            "overallScore",
            "categoryScores",
            "strengths",
            "weaknesses",
            "improvements",
            "summary",
            "evaluationNote",
          ],
        },
      });

      const parsed = parseGeminiJsonSafe<Record<string, unknown>>(rawJson, {});
      const reconciled = reconcileGdScores(parsed, evaluationBasis);

      const defaultNote =
        evaluationBasis === "text_only"
          ? "Limited text-only evaluation: scored from meeting chat messages only because voice transcription was off or silent."
          : evaluationBasis === "voice_only"
          ? `Evaluated from consented live speech transcript (${speakingDurationSec}s active speaking, ${turnCount} turns).`
          : `Evaluated from consented live speech transcript (${speakingDurationSec}s speaking) and ${selfChatMessages.length} chat messages.`;

      res.json({
        overallScore: reconciled.overallScore,
        categoryScores: reconciled.categoryScores,
        strengths: cleanStrList(parsed.strengths, 6, 220),
        weaknesses: cleanStrList(parsed.weaknesses, 6, 220),
        improvements: cleanStrList(parsed.improvements, 6, 220),
        summary: String(parsed.summary || "Group Discussion evaluation completed.")
          .trim()
          .slice(0, 1500),
        evaluationBasis,
        evaluationNote: String(parsed.evaluationNote || defaultNote)
          .trim()
          .slice(0, 600),
        speakingDurationSec,
        chatMessageCount: selfChatMessages.length,
      });
    } catch (err) {
      console.error("GD evaluate error:", err);
      res.status(isTimeoutError(err) ? 504 : 500).json({
        error: sanitizePublicErrorMessage(err, "Failed to generate Group Discussion evaluation."),
      });
    }
  });

  return router;
}
