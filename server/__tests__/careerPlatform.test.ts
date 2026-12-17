import http from 'node:http';
import express from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildDeterministicCertificateId,
  computeCertificateChecksum,
  computePlacementReadiness,
  computeXpFromActivity,
  evaluateUnlockedBadges,
  verifyCertificateIdInput,
} from '../../src/utils/interviewAnalytics';
import {
  canRunInBrowserWorker,
  deepEqualValues,
  formatValue,
} from '../../src/services/codeSandbox';
import {
  isSafeExternalHttpsUrl,
  validateDocxUpload,
} from '../interviewSecurity';
import { createCareerRouter } from '../careerRoutes';
import type {
  CareerRoadmap,
  CertificateRecord,
  CoachSession,
  CodingSubmission,
  InterviewSession,
  ResumeAtsAnalysis,
  UserProfile,
} from '../../src/types/interview';
import type { GoogleGenAI } from '@google/genai';

function makeSession(overrides: Partial<InterviewSession> = {}): InterviewSession {
  return {
    id: 'sess_1',
    userId: 'u_1',
    mode: 'pro',
    categoryId: 'cat_swe',
    categoryName: 'Software Engineering',
    status: 'completed',
    questionCount: 3,
    overallScore: 82,
    relevanceScore: 84,
    clarityScore: 80,
    keywordCoverageScore: 78,
    avgWpm: 135,
    totalDurationSec: 240,
    summaryFeedback: 'Solid structured engineering responses.',
    topStrengths: ['Clear tradeoffs'],
    topImprovements: ['Mention edge cases earlier'],
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

function makeCodingSubmission(overrides: Partial<CodingSubmission> = {}): CodingSubmission {
  return {
    id: 'code_1',
    userId: 'u_1',
    questionId: 'q_two_sum',
    questionTitle: 'Two Sum',
    questionPrompt: 'Find two indices adding up to target.',
    language: 'javascript',
    code: 'function twoSum(nums, target) { return [0, 1]; }',
    executionMode: 'browser_js_worker',
    passedCount: 3,
    totalCount: 3,
    score: 88,
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
    aiFeedback: 'Clean hash map lookup.',
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

function makeResumeAnalysis(overrides: Partial<ResumeAtsAnalysis> = {}): ResumeAtsAnalysis {
  return {
    id: 'ats_1',
    userId: 'u_1',
    fileName: 'resume.pdf',
    fileType: 'pdf',
    targetRole: 'Full-Stack Developer',
    atsScore: 80,
    roleMatchScore: 82,
    matchedKeywords: ['TypeScript', 'React'],
    missingKeywords: ['Docker'],
    formattingIssues: [],
    skills: ['TypeScript', 'React', 'Node.js'],
    education: 'B.Tech CS',
    experience: '1 internship',
    projects: [],
    strengths: ['Quantified metrics'],
    weaknesses: ['Missing deployment keywords'],
    improvedSummary: 'Full-stack engineer experienced in TypeScript and React.',
    suggestions: ['Add Docker deployment metrics'],
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

function makeRoadmap(overrides: Partial<CareerRoadmap> = {}): CareerRoadmap {
  return {
    id: 'rm_1',
    userId: 'u_1',
    targetRole: 'Backend Engineer',
    currentEducation: 'B.E. CS',
    currentSkills: ['Node.js', 'SQL'],
    experienceLevel: 'Fresher',
    careerInterests: 'Distributed APIs',
    durationWeeks: 4,
    overview: 'Focused 4-week backend roadmap.',
    recommendedProjects: ['Rate limiter service'],
    weeks: [
      {
        weekNumber: 1,
        title: 'API Foundations',
        focusSkills: ['REST', 'PostgreSQL'],
        tasks: ['Build CRUD endpoints', 'Write integration tests'],
        projectTask: 'Auth API',
        interviewTask: 'SQL indexing practice',
        completedTasks: ['Build CRUD endpoints'],
      },
    ],
    progressPercent: 60,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

function makeCoachSession(overrides: Partial<CoachSession> = {}): CoachSession {
  return {
    id: 'coach_1',
    userId: 'u_1',
    questionPrompt: 'Tell me about a challenging bug you fixed.',
    draftAnswer: 'We had a memory leak and I profiled heap snapshots to patch it.',
    useStar: true,
    language: 'en',
    qualityScore: 84,
    grammarFixes: ['Use active voice for root-cause steps'],
    missingPoints: ['Quantify latency or memory reduction'],
    rewrittenAnswer: 'In our API service, I isolated a listener leak using heap snapshots...',
    whyStronger: 'Adds measurable context and clear STAR ownership.',
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('interviewAnalytics: readiness, XP/badges, and certificate verification', () => {
  it('computes Placement Readiness Score across empty and populated practice data with honest disclaimer', () => {
    const empty = computePlacementReadiness({
      profile: null,
      sessions: [],
      codingSubmissions: [],
      resumeAnalyses: [],
      roadmaps: [],
    });
    expect(empty.overallScore).toBe(0);
    expect(empty.tierLabel).toBe('Foundational');
    expect(empty.components).toHaveLength(6);
    expect(empty.components.every((c) => !c.hasData)).toBe(true);
    expect(empty.disclaimer.toLowerCase()).toContain('practice telemetry metric only');

    const profile: UserProfile = {
      uid: 'u_1',
      displayName: 'Alex',
      email: 'alex@example.com',
      targetRole: 'Full-Stack Developer',
      experienceLevel: 'Fresher',
      currentStreakDays: 5,
    };

    const populated = computePlacementReadiness({
      profile,
      sessions: [makeSession({ relevanceScore: 90, keywordCoverageScore: 80, clarityScore: 85 })],
      codingSubmissions: [makeCodingSubmission({ score: 88 })],
      resumeAnalyses: [makeResumeAnalysis({ atsScore: 80 })],
      roadmaps: [makeRoadmap({ progressPercent: 60 })],
    });

    // technical = 86 (0.25) -> 21.5; comm = 85 (0.20) -> 17; ats = 80 (0.15) -> 12;
    // coding = 88 (0.15) -> 13.2; roadmap = 60 (0.15) -> 9; consistency = min(100, 5*12 + 3*8) = 84 (0.10) -> 8.4
    // sum = 81.1 => rounded 81 -> High Distinction
    expect(populated.overallScore).toBe(81);
    expect(populated.tierLabel).toBe('High Distinction');
    expect(populated.components.every((c) => c.hasData)).toBe(true);
  });

  it('computes XP progression and unlocks all eligible career badges', () => {
    const sessions = [
      makeSession({ id: 's1', overallScore: 85, clarityScore: 82 }),
      makeSession({ id: 's2', overallScore: 78, clarityScore: 80 }),
      makeSession({ id: 's3', overallScore: 74, clarityScore: 79 }),
      makeSession({ id: 's4', overallScore: 76, clarityScore: 81 }),
      makeSession({ id: 's5', overallScore: 80, clarityScore: 84 }),
    ];
    const codingSubmissions = [makeCodingSubmission({ score: 86 })];
    const resumeAnalyses = [makeResumeAnalysis({ atsScore: 79 })];
    const coachSessions = [makeCoachSession()];
    const roadmaps = [makeRoadmap()];

    const badges = evaluateUnlockedBadges({
      existingBadges: [],
      sessions,
      codingSubmissions,
      resumeAnalyses,
      longestStreakDays: 7,
    });

    expect(badges).toContain('first_session');
    expect(badges).toContain('first_80_plus');
    expect(badges).toContain('five_sessions');
    expect(badges).toContain('coding_champion');
    expect(badges).toContain('resume_expert');
    expect(badges).toContain('communication_pro');
    expect(badges).toContain('seven_day_streak');

    const xp = computeXpFromActivity({
      sessions,
      codingSubmissions,
      resumeAnalyses,
      coachSessions,
      roadmaps,
      longestStreakDays: 7,
    });

    expect(xp.totalXp).toBeGreaterThan(500);
    expect(xp.level).toBe(Math.floor(xp.totalXp / 250) + 1);
    expect(xp.currentLevelXp).toBe(xp.totalXp % 250);
  });

  it('builds deterministic certificate IDs, verifies IDs and checksums case-insensitively', () => {
    const id1 = buildDeterministicCertificateId('user_abc', 'first_interview');
    const id2 = buildDeterministicCertificateId('user_abc', 'first_interview');
    const id3 = buildDeterministicCertificateId('user_abc', 'coding_arena');
    expect(id1).toBe(id2);
    expect(id1).not.toBe(id3);
    expect(id1.startsWith('ILAB_first_interview_')).toBe(true);

    const record: CertificateRecord = {
      id: id1,
      userId: 'user_abc',
      studentName: 'Priya Sharma',
      programName: 'InterviewLab Foundation Mock Interview Practice',
      score: 88,
      completionDate: '2026-12-10',
      milestoneKey: 'first_interview',
    };
    const checksum = computeCertificateChecksum(record);
    expect(checksum.startsWith('VRF-')).toBe(true);

    const byId = verifyCertificateIdInput(id1.toLowerCase(), [record]);
    expect(byId.found).toBe(true);
    expect(byId.certificate?.id).toBe(id1);
    expect(byId.verificationCode).toBe(checksum);

    const byCode = verifyCertificateIdInput(` ${checksum.toLowerCase()} `, [record]);
    expect(byCode.found).toBe(true);
    expect(byCode.certificate?.studentName).toBe('Priya Sharma');

    const missing = verifyCertificateIdInput('ILAB_UNKNOWN_000000', [record]);
    expect(missing).toEqual({ found: false, certificate: null, verificationCode: null });
  });
});

describe('codeSandbox helpers', () => {
  it('checks structural equality, formatting, and worker language eligibility', () => {
    expect(deepEqualValues([1, { a: 2, b: [3, 4] }], [1, { b: [3, 4], a: 2 }])).toBe(true);
    expect(deepEqualValues([1, 2], [2, 1])).toBe(false);
    expect(deepEqualValues(NaN, NaN)).toBe(true);
    expect(deepEqualValues(null, {})).toBe(false);

    expect(formatValue(undefined)).toBe('undefined');
    expect(formatValue([0, 1])).toBe('[0,1]');

    expect(canRunInBrowserWorker('javascript')).toBe(true);
    expect(canRunInBrowserWorker('python')).toBe(false);
    expect(canRunInBrowserWorker('cpp')).toBe(false);
    expect(canRunInBrowserWorker('java')).toBe(false);
    expect(canRunInBrowserWorker('c')).toBe(false);
  });
});

describe('server/interviewSecurity SSRF & DOCX guards', () => {
  it('allows only public HTTPS endpoints in isSafeExternalHttpsUrl', () => {
    expect(isSafeExternalHttpsUrl('https://judge0-ce.p.rapidapi.com')).toBe(true);
    expect(isSafeExternalHttpsUrl('http://judge0.example.com')).toBe(false);
    expect(isSafeExternalHttpsUrl('https://localhost:8080')).toBe(false);
    expect(isSafeExternalHttpsUrl('https://127.0.0.1/exec')).toBe(false);
    expect(isSafeExternalHttpsUrl('https://10.0.0.5/exec')).toBe(false);
    expect(isSafeExternalHttpsUrl('https://192.168.1.20/exec')).toBe(false);
    expect(isSafeExternalHttpsUrl('https://172.16.0.4/exec')).toBe(false);
    expect(isSafeExternalHttpsUrl('https://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isSafeExternalHttpsUrl('https://sandbox.internal/run')).toBe(false);
    expect(isSafeExternalHttpsUrl('not-a-url')).toBe(false);
  });

  it('validates DOCX ZIP header magic bytes and rejects invalid payloads', () => {
    const validZipDocx = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]).toString('base64');
    expect(validateDocxUpload(validZipDocx).ok).toBe(true);

    const fakeDocx = Buffer.from('plain text masquerading as docx').toString('base64');
    const bad = validateDocxUpload(fakeDocx);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.status).toBe(400);

    expect(validateDocxUpload('').ok).toBe(false);
  });
});

describe('server/careerRoutes validation & sandbox guardrails', () => {
  const originalSandboxUrl = process.env.CODE_SANDBOX_API_URL;
  const openServers: http.Server[] = [];

  afterEach(async () => {
    if (originalSandboxUrl === undefined) {
      delete process.env.CODE_SANDBOX_API_URL;
    } else {
      process.env.CODE_SANDBOX_API_URL = originalSandboxUrl;
    }
    await Promise.all(
      openServers.splice(0).map(
        (srv) =>
          new Promise<void>((resolve) => {
            srv.close(() => resolve());
          })
      )
    );
  });

  async function startTestCareerServer() {
    const app = express();
    app.use(express.json());
    const fakeAi = {
      models: {
        generateContent: vi.fn(),
      },
    } as unknown as GoogleGenAI;

    app.use(
      '/api/interview',
      createCareerRouter({
        geminiModel: 'gemini-2.5-flash',
        getGeminiClient: () => fakeAi,
        consumeDailyQuotaOrRespond: () => true,
        cleanStrList: (arr, maxItems, maxLen = 120) =>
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
    openServers.push(server);
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    return `http://127.0.0.1:${port}/api/interview`;
  }

  it('rejects short/missing inputs with 400 across ATS, roadmap, coach, and coding-hint routes', async () => {
    const base = await startTestCareerServer();

    const atsRes = await fetch(`${base}/analyze-ats`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resumeText: 'too short' }),
    });
    expect(atsRes.status).toBe(400);

    const roadmapRes = await fetch(`${base}/generate-roadmap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetRole: 'A' }),
    });
    expect(roadmapRes.status).toBe(400);

    const coachRes = await fetch(`${base}/coach-answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questionPrompt: 'Tell me about yourself', draftAnswer: 'short' }),
    });
    expect(coachRes.status).toBe(400);

    const hintRes = await fetch(`${base}/coding-hint`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codeLanguage: 'python' }),
    });
    expect(hintRes.status).toBe(400);
  });

  it('returns sandboxConfigured:false when CODE_SANDBOX_API_URL is unset and blocks private/http URLs', async () => {
    delete process.env.CODE_SANDBOX_API_URL;
    const base = await startTestCareerServer();

    const unconfiguredRes = await fetch(`${base}/execute-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'python', sourceCode: 'print(1)' }),
    });
    expect(unconfiguredRes.status).toBe(200);
    const unconfiguredJson = (await unconfiguredRes.json()) as { sandboxConfigured: boolean };
    expect(unconfiguredJson.sandboxConfigured).toBe(false);

    process.env.CODE_SANDBOX_API_URL = 'http://127.0.0.1:2358';
    const unsafeRes = await fetch(`${base}/execute-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'python', sourceCode: 'print(1)' }),
    });
    expect(unsafeRes.status).toBe(500);

    process.env.CODE_SANDBOX_API_URL = 'https://sandbox.example.com';
    const badLangRes = await fetch(`${base}/execute-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'ruby', sourceCode: 'puts 1' }),
    });
    expect(badLangRes.status).toBe(400);

    const emptyCodeRes = await fetch(`${base}/execute-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'python', sourceCode: '   ' }),
    });
    expect(emptyCodeRes.status).toBe(400);
  });

  it('returns 502 instead of corrupting Firestore when AI returns empty roadmap/ATS/coach payloads', async () => {
    const app = express();
    app.use(express.json());
    const emptyAi = {
      models: {
        generateContent: vi.fn().mockResolvedValue({ text: '{}' }),
      },
    } as unknown as GoogleGenAI;

    app.use(
      '/api/interview',
      createCareerRouter({
        geminiModel: 'gemini-4-hydrogen',
        getGeminiClient: () => emptyAi,
        consumeDailyQuotaOrRespond: () => true,
        cleanStrList: () => [],
      })
    );

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    openServers.push(server);
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}/api/interview`;

    const rmRes = await fetch(`${base}/generate-roadmap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetRole: 'Backend Engineer', durationWeeks: 4 }),
    });
    expect(rmRes.status).toBe(502);

    const atsRes = await fetch(`${base}/analyze-ats`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        resumeText: 'Software engineer experienced in TypeScript, Node.js, PostgreSQL, and Docker.',
        targetRole: 'Software Engineer',
      }),
    });
    expect(atsRes.status).toBe(502);

    const coachRes = await fetch(`${base}/coach-answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        questionPrompt: 'Tell me about a production incident you debugged.',
        draftAnswer: 'We noticed latency spikes in our API and I traced the slow query index.',
      }),
    });
    expect(coachRes.status).toBe(502);

    const hintEmptyRes = await fetch(`${base}/coding-hint`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        questionPrompt: 'Find two indices adding up to target.',
        codeLanguage: 'javascript',
        submittedCode: 'function twoSum() {}',
        hintLevel: 1,
      }),
    });
    expect(hintEmptyRes.status).toBe(502);
  });

  it('passes thinkingConfig.LOW and abortSignal on /coding-hint and returns structured hint', async () => {
    const app = express();
    app.use(express.json());
    const generateContent = vi.fn().mockResolvedValue({
      text: JSON.stringify({
        hint: 'Track previously seen numbers in a Map for O(1) complement checks.',
        focusArea: 'Hash Map Lookup',
      }),
    });
    const mockAi = { models: { generateContent } } as unknown as GoogleGenAI;

    app.use(
      '/api/interview',
      createCareerRouter({
        geminiModel: 'gemini-4-hydrogen',
        getGeminiClient: () => mockAi,
        consumeDailyQuotaOrRespond: () => true,
        cleanStrList: () => [],
      })
    );

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    openServers.push(server);
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}/api/interview`;

    const res = await fetch(`${base}/coding-hint`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        questionPrompt: 'Two Sum: find two indices summing to target.',
        codeLanguage: 'javascript',
        submittedCode: 'function twoSum(nums, target) {}',
        hintLevel: 1,
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { hint: string; focusArea: string };
    expect(body.hint).toContain('Map');
    expect(body.focusArea).toBe('Hash Map Lookup');

    const callArg = generateContent.mock.calls[0][0] as {
      config: { thinkingConfig?: { thinkingLevel?: string }; abortSignal?: AbortSignal };
    };
    expect(callArg.config.thinkingConfig?.thinkingLevel).toBe('LOW');
    expect(callArg.config.abortSignal).toBeDefined();
  });

  it('enforces quota, handles sandbox timeouts with 504, and sanitizes upstream fetch failures on /execute-code', async () => {
    process.env.CODE_SANDBOX_API_URL = 'https://sandbox.example.com';

    const appQuota = express();
    appQuota.use(express.json());
    appQuota.use(
      '/api/interview',
      createCareerRouter({
        geminiModel: 'gemini-4-hydrogen',
        getGeminiClient: () => ({ models: { generateContent: vi.fn() } }) as unknown as GoogleGenAI,
        consumeDailyQuotaOrRespond: (_req, res) => {
          res.status(429).json({ error: 'Daily cap reached', code: 'DAILY_CAP_REACHED' });
          return false;
        },
        cleanStrList: () => [],
      })
    );
    const srvQuota = http.createServer(appQuota);
    await new Promise<void>((resolve) => srvQuota.listen(0, '127.0.0.1', resolve));
    openServers.push(srvQuota);
    const portQuota = (srvQuota.address() as { port: number }).port;

    const quotaRes = await fetch(`http://127.0.0.1:${portQuota}/api/interview/execute-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'python', sourceCode: 'print(1)' }),
    });
    expect(quotaRes.status).toBe(429);

    const base = await startTestCareerServer();
    const originalFetch = globalThis.fetch;
    try {
      vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.startsWith('https://sandbox.example.com')) {
          const abortErr = new Error('The operation was aborted');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        return originalFetch(input, init);
      });

      const timeoutRes = await originalFetch(`${base}/execute-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: 'python', sourceCode: 'print(1)' }),
      });
      expect(timeoutRes.status).toBe(504);
      const timeoutBody = (await timeoutRes.json()) as { code?: string; error?: string };
      expect(timeoutBody.code).toBe('SANDBOX_TIMEOUT');

      vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.startsWith('https://sandbox.example.com')) {
          throw new Error('ECONNREFUSED /app/internal/secret');
        }
        return originalFetch(input, init);
      });

      const errRes = await originalFetch(`${base}/execute-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: 'python', sourceCode: 'print(1)' }),
      });
      expect(errRes.status).toBe(500);
      const errBody = (await errRes.json()) as { error?: string };
      expect(errBody.error).toBe('Code sandbox execution request failed.');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
