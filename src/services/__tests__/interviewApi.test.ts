import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockState = {
  currentUser: null as {
    uid: string;
    getIdToken: ReturnType<typeof vi.fn>;
  } | null,
  authStateReady: vi.fn(async () => undefined),
  localSession: null as { uid: string; displayName: string } | null,
};

vi.mock('../../lib/firebase', () => ({
  auth: {
    get currentUser() {
      return mockState.currentUser;
    },
    authStateReady: () => mockState.authStateReady(),
  },
}));

vi.mock('../localWorkspaceService', () => ({
  getActiveLocalSession: () => mockState.localSession,
}));

import {
  AuthenticationRequiredError,
  buildLocalCatalogEvaluation,
  evaluateInterviewAnswer,
  generateInterviewQuestion,
  getAuthHeaders,
  isAuthRequiredError,
  synthesizeSessionSummary,
  transcribeAudioBlob,
  verifyBackendAuthStatus,
} from '../interviewApi';

function mockJsonResponse(status: number, payload: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(payload),
  } as unknown as Response;
}

describe('services/interviewApi authentication & AI endpoints', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockState.currentUser = null;
    mockState.localSession = null;
    mockState.authStateReady = vi.fn(async () => undefined);
    vi.stubGlobal('fetch', fetchMock);
  });

  it('waits for Firebase auth initialization before checking auth.currentUser and sending Bearer token', async () => {
    let resolvedInit = false;
    mockState.authStateReady = vi.fn(async () => {
      await Promise.resolve();
      resolvedInit = true;
      mockState.currentUser = {
        uid: 'google_u1',
        getIdToken: vi.fn().mockResolvedValue('firebase_id_token_abc'),
      };
    });

    const authHeaders = await getAuthHeaders(false);
    expect(resolvedInit).toBe(true);
    expect(authHeaders.hasFirebaseUser).toBe(true);
    expect(authHeaders.headers.Authorization).toBe('Bearer firebase_id_token_abc');
  });

  it('rejects signed-out callers with AuthenticationRequiredError before hitting backend endpoints', async () => {
    await expect(
      evaluateInterviewAnswer({
        questionPrompt: 'Explain React reconciliation',
        categoryName: 'Web & Frontend',
        difficulty: 'Medium',
        expectedKeywords: ['virtual DOM', 'diffing'],
        idealAnswerGuide: 'Explain fiber tree reconciliation and keys.',
        transcript: 'React compares trees with keys.',
        mode: 'pro',
        measuredTelemetry: {
          speakingDurationSec: 20,
          wordCount: 6,
          wpm: 18,
          pauseCount: 0,
          avgSilenceRatio: 0.1,
          voiceClarityLabel: 'Clear',
          voiceClarityDb: -18,
          eyeContactRatio: 0.9,
          eyeContactStatus: 'Steady',
          facePresenceRatio: 1,
        },
      })
    ).rejects.toBeInstanceOf(AuthenticationRequiredError);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends Authorization: Bearer FIREBASE_ID_TOKEN for authenticated AI question generation and evaluation', async () => {
    const getIdToken = vi.fn().mockResolvedValue('fresh_google_id_token');
    mockState.currentUser = { uid: 'google_u2', getIdToken };

    fetchMock
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          prompt: 'How do you design an idempotent payment webhook consumer?',
          difficulty: 'Medium',
          expectedKeywords: ['idempotency key', 'retry', 'database lock'],
          idealAnswerGuide: 'Use a unique idempotency key constraint.',
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          relevanceScore: 88,
          keywordScore: 82,
          communicationScore: 84,
          overallQuestionScore: 85,
          matchedKeywords: ['idempotency key', 'retry'],
          missingKeywords: ['database lock'],
          aiFeedback: 'Clear explanation of idempotency keys.',
          technicalFeedback: 'Solid transactional check.',
          communicationFeedback: 'Well paced.',
          strengths: ['Mentioned deduplication'],
          improvements: ['Discuss unique index enforcement'],
          measurementNotes: 'Measured telemetry verified.',
          modelAnswer: 'Store idempotency keys in a unique-indexed table.',
          improvedAnswer: '',
          star: null,
        })
      );

    const generated = await generateInterviewQuestion({
      targetRole: 'Backend Engineer',
      experienceLevel: 'Mid-Level',
      categoryId: 'cat_swe_python',
      categoryName: 'Backend Engineering',
      difficulty: 'Medium',
      previousPrompts: [],
      catalogQuestions: [],
    });

    expect(generated.source).toBe('gemini');
    expect(generated.prompt).toContain('idempotent payment webhook');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/interview/generate-question');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer fresh_google_id_token');

    const evalResult = await evaluateInterviewAnswer({
      questionPrompt: generated.prompt,
      categoryName: 'Backend Engineering',
      difficulty: 'Medium',
      expectedKeywords: generated.expectedKeywords,
      idealAnswerGuide: generated.idealAnswerGuide,
      transcript: 'We persist an idempotency key and safely handle retries.',
      mode: 'pro',
      measuredTelemetry: {
        speakingDurationSec: 30,
        wordCount: 10,
        wpm: 120,
        pauseCount: 1,
        avgSilenceRatio: 0.12,
        voiceClarityLabel: 'Clear',
        voiceClarityDb: -18,
        eyeContactRatio: 0.85,
        eyeContactStatus: 'Steady',
        facePresenceRatio: 0.98,
      },
    });

    expect(evalResult.overallQuestionScore).toBe(85);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/interview/evaluate');
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer fresh_google_id_token');
  });

  it('automatically refreshes expired ID token and retries once on 401', async () => {
    const getIdToken = vi
      .fn()
      .mockResolvedValueOnce('expired_token_1')
      .mockResolvedValueOnce('refreshed_token_2');
    mockState.currentUser = { uid: 'google_u3', getIdToken };

    fetchMock
      .mockResolvedValueOnce(
        mockJsonResponse(401, {
          code: 'TOKEN_EXPIRED',
          error: 'Firebase authentication token has expired.',
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          transcript: 'Hello, here is my distributed cache architecture.',
          noSpeechDetected: false,
        })
      );

    const transcribed = await transcribeAudioBlob('ZmFrZV9hdWRpbw==', 'audio/webm', 'en');
    expect(transcribed.transcript).toContain('distributed cache');
    expect(getIdToken).toHaveBeenNthCalledWith(1, false);
    expect(getIdToken).toHaveBeenNthCalledWith(2, true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer expired_token_1');
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer refreshed_token_2');
  });

  it('propagates AuthenticationRequiredError when backend continues returning 401 after token refresh', async () => {
    const getIdToken = vi
      .fn()
      .mockResolvedValueOnce('revoked_token_1')
      .mockResolvedValueOnce('revoked_token_2');
    mockState.currentUser = { uid: 'google_u4', getIdToken };

    fetchMock.mockResolvedValue(
      mockJsonResponse(401, {
        code: 'TOKEN_REVOKED',
        error: 'Firebase authentication session was revoked. Sign in with Google again.',
      })
    );

    await expect(verifyBackendAuthStatus()).rejects.toSatisfy(
      (err) => err instanceof AuthenticationRequiredError && isAuthRequiredError(err) && err.code === 'TOKEN_REVOKED'
    );

    // Same for generateInterviewQuestion when user has Firebase session with rejected token
    await expect(
      generateInterviewQuestion({
        targetRole: 'Software Engineer',
        experienceLevel: 'Fresher',
        categoryId: 'cat_dsa',
        categoryName: 'DSA',
        difficulty: 'Easy',
        previousPrompts: [],
        catalogQuestions: [
          {
            id: 'q1',
            ownerId: 'system',
            categoryId: 'cat_dsa',
            prompt: 'Fallback DSA question',
            difficulty: 'Easy',
            expectedKeywords: ['array'],
            idealAnswerGuide: 'Use an array.',
            isBuiltIn: true,
          },
        ],
      })
    ).rejects.toBeInstanceOf(AuthenticationRequiredError);
  });

  it('supports Local Practice Mode rubric offline without weakening AI endpoint authentication', async () => {
    mockState.localSession = { uid: 'local_tester_01', displayName: 'Local Tester' };

    fetchMock.mockResolvedValueOnce(
      mockJsonResponse(401, {
        code: 'AUTH_REQUIRED',
        error: 'Authentication required. Sign in with Google to use AI interview endpoints.',
      })
    );

    await expect(
      synthesizeSessionSummary({
        categoryName: 'Behavioral',
        mode: 'demo',
        questionSummaries: [],
      })
    ).rejects.toSatisfy((err) => isAuthRequiredError(err));

    const localEval = buildLocalCatalogEvaluation({
      transcript: 'We used an idempotency key with exponential backoff retry and database constraints.',
      expectedKeywords: ['idempotency key', 'retry', 'dead letter queue'],
      idealAnswerGuide: 'Mention idempotency keys, retries, and DLQ handling.',
      measuredTelemetry: {
        speakingDurationSec: 15,
        wordCount: 12,
        wpm: 48,
        pauseCount: 0,
        avgSilenceRatio: 0.1,
        voiceClarityLabel: 'Clear',
        voiceClarityDb: -20,
        eyeContactRatio: -1,
        eyeContactStatus: 'Unavailable (Camera Off)',
        facePresenceRatio: -1,
      },
    });

    expect(localEval.matchedKeywords).toEqual(['idempotency key', 'retry']);
    expect(localEval.missingKeywords).toEqual(['dead letter queue']);
    expect(localEval.overallQuestionScore).toBeGreaterThan(50);
    expect(localEval.aiFeedback).toContain('Sign in with Google');
  });
});
