import http from 'node:http';
import express, { NextFunction, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TokenVerifier } from 'livekit-server-sdk';
import type { GoogleGenAI } from '@google/genai';
import {
  GdRoomRegistry,
  generateGdRoomCode,
  reconcileGdScores,
  signAccessGrant,
  signRoomSeal,
  validateCreateRoomInput,
  verifyAccessGrant,
  verifyRoomSeal,
} from '../gdManager';
import { createGdRouter } from '../gdRoutes';
import type { AuthedRequest } from '../interviewAuth';

async function startTestGdApp(options?: {
  mockAiOutput?: Record<string, unknown>;
  quotaAllowed?: boolean;
}) {
  const registry = new GdRoomRegistry();
  const mockCreateInteraction = vi.fn().mockResolvedValue({
    output_text: JSON.stringify(
      options?.mockAiOutput ?? {
        overallScore: 84,
        categoryScores: {
          communication: 86,
          contentRelevance: 85,
          clarity: 82,
          participation: 84,
          leadership: 80,
          teamwork: 86,
          listeningAndInteraction: 85,
        },
        strengths: ['Structured opening statement', 'Built constructively on peer ideas'],
        weaknesses: ['Could summarize final consensus faster'],
        improvements: ['Use concrete metrics when backing policy claims'],
        summary: 'Strong, balanced participation across the discussion.',
        evaluationNote: 'Evaluated from available transcript and chat messages.',
      }
    ),
  });

  const mockAi = {
    interactions: {
      create: mockCreateInteraction,
    },
  } as unknown as GoogleGenAI;

  const app = express();
  app.use(express.json());
  app.use((req: AuthedRequest, _res: Response, next: NextFunction) => {
    const uidHeader = req.header('x-test-uid');
    const localHeader = req.header('x-test-local');
    const verifiedHeader = req.header('x-test-verified');
    if (uidHeader) {
      req.authUid = uidHeader;
      req.isLocalUser = localHeader === 'true';
      req.emailVerified = verifiedHeader !== 'false';
    }
    next();
  });

  app.use(
    '/api/gd',
    createGdRouter({
      registry,
      geminiModel: 'gemini-4-hydrogen',
      fallbackGeminiModel: 'gemini-3.5-flash-lite',
      getGeminiClient: () => mockAi,
      consumeDailyQuotaOrRespond: (_req, res) => {
        if (options?.quotaAllowed === false) {
          res.status(429).json({ error: 'Daily quota reached', code: 'DAILY_CAP_REACHED' });
          return false;
        }
        return true;
      },
      cleanStrList: (arr, maxItems, maxLen = 140) =>
        Array.isArray(arr)
          ? arr
              .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
              .map((x) => x.trim().slice(0, maxLen))
              .slice(0, maxItems)
          : [],
    })
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    registry,
    mockCreateInteraction,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

describe('gdManager unit logic', () => {
  it('generates unique valid GD-XXXXXX room codes', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const code = generateGdRoomCode(seen);
      expect(code).toMatch(/^GD-[A-Z2-9]{6}$/);
      expect(seen.has(code)).toBe(false);
      seen.add(code);
    }
  });

  it('validates room creation bounds strictly', () => {
    expect(
      validateCreateRoomInput({
        topic: 'AI Ethics in Recruitment',
        description: 'Structured 10-min panel',
        maxParticipants: 6,
        duration: 10,
        preparationTime: 60,
      }).ok
    ).toBe(true);

    expect(
      validateCreateRoomInput({
        topic: 'ab',
        maxParticipants: 6,
        duration: 10,
      }).ok
    ).toBe(false);

    expect(
      validateCreateRoomInput({
        topic: 'Valid Topic Name',
        maxParticipants: 9,
        duration: 10,
      }).ok
    ).toBe(false);

    expect(
      validateCreateRoomInput({
        topic: 'Valid Topic Name',
        maxParticipants: 4,
        duration: 12,
      }).ok
    ).toBe(false);
  });

  it('verifies HMAC roomSeal & participant accessGrant and rejects tampering', () => {
    const secret = 'test-gd-server-secret-32-chars-min';
    const payload = {
      roomId: 'gd_123',
      roomCode: 'GD-AB23CD',
      hostId: 'host_uid',
      maxParticipants: 5,
      duration: 10,
      preparationTime: 60,
      serverExpiresAtMs: Date.now() + 3600_000,
    };
    const seal = signRoomSeal(payload, secret);
    expect(verifyRoomSeal(seal, payload, secret)).toBe(true);
    expect(verifyRoomSeal(seal, { ...payload, maxParticipants: 8 }, secret)).toBe(false);
    expect(verifyRoomSeal(seal, { ...payload, hostId: 'attacker' }, secret)).toBe(false);

    const grant = signAccessGrant(payload.roomId, 'peer_1', payload.serverExpiresAtMs, secret);
    expect(verifyAccessGrant(grant, payload.roomId, 'peer_1', payload.serverExpiresAtMs, secret)).toBe(
      true
    );
    expect(verifyAccessGrant(grant, payload.roomId, 'peer_2', payload.serverExpiresAtMs, secret)).toBe(
      false
    );
  });

  it('cleans up expired rooms from memory', () => {
    const reg = new GdRoomRegistry();
    const now = 1_700_000_000_000;
    const room = reg.createRoomRecord({
      hostId: 'u1',
      topic: 'Clean Energy Transition',
      maxParticipants: 4,
      duration: 10,
      preparationTime: 30,
      nowMs: now,
    });
    expect(reg.size()).toBe(1);
    expect(reg.cleanupExpired(now + 1000)).toEqual([]);
    expect(reg.cleanupExpired(room.serverExpiresAtMs + 1)).toEqual([room.roomId]);
    expect(reg.size()).toBe(0);
    expect(reg.getByRoomCode(room.roomCode)).toBeUndefined();
  });

  it('reconciles insufficient_data scores to 0', () => {
    const out = reconcileGdScores(
      { overallScore: 70, categoryScores: { communication: 80 } },
      'insufficient_data'
    );
    expect(out.overallScore).toBe(0);
  });
});

describe('/api/gd routes integration', () => {
  const cleanups: Array<() => Promise<void>> = [];
  const origEnv = { ...process.env };

  afterEach(async () => {
    process.env = { ...origEnv };
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
  });

  it('rejects local practice users and unverified emails with 403', async () => {
    const srv = await startTestGdApp();
    cleanups.push(srv.close);

    const localRes = await fetch(`${srv.baseUrl}/api/gd/time`, {
      headers: { 'x-test-uid': 'local_abc', 'x-test-local': 'true' },
    });
    expect(localRes.status).toBe(403);

    const unverifiedRes = await fetch(`${srv.baseUrl}/api/gd/time`, {
      headers: { 'x-test-uid': 'user_1', 'x-test-verified': 'false' },
    });
    expect(unverifiedRes.status).toBe(403);

    const okRes = await fetch(`${srv.baseUrl}/api/gd/time`, {
      headers: { 'x-test-uid': 'user_1' },
    });
    expect(okRes.status).toBe(200);
  });

  it('enforces room creation, host approval, capacity, removal, and LiveKit token signing', async () => {
    process.env.LIVEKIT_URL = 'wss://example-project.livekit.cloud';
    process.env.LIVEKIT_API_KEY = 'APITESTKEY12345';
    process.env.LIVEKIT_API_SECRET = 'super_secret_livekit_signing_key_32chars';

    const srv = await startTestGdApp();
    cleanups.push(srv.close);

    // 1. Host creates room (maxParticipants = 2)
    const createRes = await fetch(`${srv.baseUrl}/api/gd/rooms/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-uid': 'host_1' },
      body: JSON.stringify({
        topic: 'Should Coding Interviews Replace Take-Home Projects?',
        description: 'Structured 10-minute debate',
        maxParticipants: 2,
        duration: 10,
        preparationTime: 60,
        hostName: 'Host Alice',
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as Record<string, unknown>;
    expect(created.roomCode).toMatch(/^GD-[A-Z2-9]{6}$/);
    expect(created.livekitConfigured).toBe(true);

    const roomId = String(created.roomId);
    const sealBody = {
      roomCode: created.roomCode,
      hostId: created.hostId,
      maxParticipants: created.maxParticipants,
      duration: created.duration,
      preparationTime: created.preparationTime,
      serverExpiresAtMs: created.serverExpiresAtMs,
      roomSeal: created.roomSeal,
    };

    // 2. Non-host cannot authorize participant
    const nonHostAuth = await fetch(`${srv.baseUrl}/api/gd/rooms/${roomId}/authorize-participant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-uid': 'peer_1' },
      body: JSON.stringify({
        ...sealBody,
        targetUserId: 'peer_1',
        currentApprovedCount: 1,
      }),
    });
    expect(nonHostAuth.status).toBe(403);

    // 3. Unapproved peer cannot mint LiveKit token
    const unapprovedTk = await fetch(`${srv.baseUrl}/api/gd/rooms/${roomId}/livekit-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-uid': 'peer_1' },
      body: JSON.stringify({
        ...sealBody,
        accessGrant: 'invalid',
        displayName: 'Bob',
      }),
    });
    expect(unapprovedTk.status).toBe(403);

    // 4. Host approves peer_1
    const approveRes = await fetch(`${srv.baseUrl}/api/gd/rooms/${roomId}/authorize-participant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-uid': 'host_1' },
      body: JSON.stringify({
        ...sealBody,
        targetUserId: 'peer_1',
        currentApprovedCount: 1,
      }),
    });
    expect(approveRes.status).toBe(200);
    const { accessGrant } = (await approveRes.json()) as { accessGrant: string };

    // 5. Capacity limit blocks peer_2 when currentApprovedCount === maxParticipants (2)
    const fullRes = await fetch(`${srv.baseUrl}/api/gd/rooms/${roomId}/authorize-participant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-uid': 'host_1' },
      body: JSON.stringify({
        ...sealBody,
        targetUserId: 'peer_2',
        currentApprovedCount: 2,
      }),
    });
    expect(fullRes.status).toBe(409);

    // 6. Approved peer_1 mints verifiable LiveKit token (roomAdmin = false)
    const peerTokenRes = await fetch(`${srv.baseUrl}/api/gd/rooms/${roomId}/livekit-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-uid': 'peer_1' },
      body: JSON.stringify({
        ...sealBody,
        accessGrant,
        displayName: 'Bob',
      }),
    });
    expect(peerTokenRes.status).toBe(200);
    const peerTkJson = (await peerTokenRes.json()) as { token: string; isHost: boolean };
    expect(peerTkJson.isHost).toBe(false);

    const verifier = new TokenVerifier(
      process.env.LIVEKIT_API_KEY!,
      process.env.LIVEKIT_API_SECRET!
    );
    const claims = await verifier.verify(peerTkJson.token);
    expect(claims.sub).toBe('peer_1');
    expect(claims.video?.room).toBe(roomId);
    expect(claims.video?.roomAdmin).toBe(false);

    // 7. Host removes peer_1 -> subsequent token request fails with 403
    const removeRes = await fetch(`${srv.baseUrl}/api/gd/rooms/${roomId}/moderate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-uid': 'host_1' },
      body: JSON.stringify({
        ...sealBody,
        action: 'removeParticipant',
        targetUserId: 'peer_1',
      }),
    });
    expect(removeRes.status).toBe(200);

    const revokedTkRes = await fetch(`${srv.baseUrl}/api/gd/rooms/${roomId}/livekit-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-uid': 'peer_1' },
      body: JSON.stringify({
        ...sealBody,
        accessGrant,
        displayName: 'Bob',
      }),
    });
    expect(revokedTkRes.status).toBe(403);
  });

  it('returns 503 LIVEKIT_NOT_CONFIGURED when LiveKit env vars are absent', async () => {
    delete process.env.LIVEKIT_URL;
    delete process.env.LIVEKIT_API_KEY;
    delete process.env.LIVEKIT_API_SECRET;

    const srv = await startTestGdApp();
    cleanups.push(srv.close);

    const createRes = await fetch(`${srv.baseUrl}/api/gd/rooms/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-uid': 'host_1' },
      body: JSON.stringify({
        topic: 'Remote Work Sustainability',
        maxParticipants: 4,
        duration: 10,
        preparationTime: 0,
      }),
    });
    const created = (await createRes.json()) as Record<string, unknown>;
    expect(created.livekitConfigured).toBe(false);

    const tkRes = await fetch(`${srv.baseUrl}/api/gd/rooms/${created.roomId}/livekit-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-uid': 'host_1' },
      body: JSON.stringify({
        roomCode: created.roomCode,
        hostId: created.hostId,
        maxParticipants: created.maxParticipants,
        duration: created.duration,
        preparationTime: created.preparationTime,
        serverExpiresAtMs: created.serverExpiresAtMs,
        roomSeal: created.roomSeal,
        accessGrant: created.hostAccessGrant,
        displayName: 'Host',
      }),
    });
    expect(tkRes.status).toBe(503);
    const body = (await tkRes.json()) as { code: string };
    expect(body.code).toBe('LIVEKIT_NOT_CONFIGURED');
  });

  it('enforces room code brute-force rate limiting on validate-code', async () => {
    const srv = await startTestGdApp();
    cleanups.push(srv.close);

    let lastStatus = 200;
    for (let i = 0; i < 14; i++) {
      const r = await fetch(`${srv.baseUrl}/api/gd/rooms/validate-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-uid': 'scanner_uid' },
        body: JSON.stringify({ roomCode: 'GD-AB23CD' }),
      });
      lastStatus = r.status;
    }
    expect(lastStatus).toBe(429);
  });

  it('evaluates GD honestly: insufficient_data vs text_only vs voice_and_chat', async () => {
    const srv = await startTestGdApp();
    cleanups.push(srv.close);

    // 1. Empty voice + empty chat -> insufficient_data (0 score, no AI call)
    const emptyRes = await fetch(`${srv.baseUrl}/api/gd/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-uid': 'u1' },
      body: JSON.stringify({
        topic: 'AI in Healthcare',
        spokenTranscript: '',
        chatMessages: [{ senderName: 'Peer', message: 'Hello', isSelf: false }],
        speakingDurationSec: 0,
        turnCount: 0,
      }),
    });
    expect(emptyRes.status).toBe(200);
    const emptyJson = (await emptyRes.json()) as Record<string, unknown>;
    expect(emptyJson.overallScore).toBe(0);
    expect(emptyJson.evaluationBasis).toBe('insufficient_data');
    expect(srv.mockCreateInteraction).not.toHaveBeenCalled();

    // 2. Chat only -> text_only & invokes ai.interactions.create with store: false
    const textOnlyRes = await fetch(`${srv.baseUrl}/api/gd/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-uid': 'u1' },
      body: JSON.stringify({
        topic: 'AI in Healthcare',
        spokenTranscript: '',
        chatMessages: [
          {
            senderName: 'Alice',
            message: 'We need clear diagnostic accountability frameworks before automation.',
            isSelf: true,
          },
        ],
        speakingDurationSec: 0,
        turnCount: 0,
      }),
    });
    expect(textOnlyRes.status).toBe(200);
    const textJson = (await textOnlyRes.json()) as Record<string, unknown>;
    expect(textJson.evaluationBasis).toBe('text_only');
    expect(srv.mockCreateInteraction).toHaveBeenCalledTimes(1);
    expect(srv.mockCreateInteraction.mock.calls[0][0].store).toBe(false);
  });
});
