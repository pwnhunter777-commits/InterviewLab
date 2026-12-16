import { auth } from '../lib/firebase';
import { getActiveLocalSession } from './localWorkspaceService';
import { countWords } from '../utils/interviewAnalytics';
import {
  CareerRoadmap,
  CoachSession,
  CodingLanguage,
  DifficultyLevel,
  EvaluationResult,
  ExperienceLevel,
  FollowUpResult,
  GeneratedQuestionResult,
  InterviewLanguage,
  InterviewMode,
  InterviewQuestion,
  InterviewerPersonality,
  MeasuredTelemetry,
  ResumeAtsAnalysis,
  ResumeSummary,
} from '../types/interview';

export class AuthenticationRequiredError extends Error {
  readonly code: string;

  constructor(
    message = 'Authentication required. Sign in with Google to use AI interview endpoints.',
    code = 'AUTH_REQUIRED'
  ) {
    super(message);
    this.name = 'AuthenticationRequiredError';
    this.code = code;
  }
}

export function isAuthRequiredError(err: unknown): boolean {
  if (err instanceof AuthenticationRequiredError) return true;
  if (err instanceof Error && /authentication required|sign in with google|expired.*token/i.test(err.message)) {
    return true;
  }
  return false;
}

export async function getAuthHeaders(forceRefresh = false): Promise<{
  headers: Record<string, string>;
  hasFirebaseUser: boolean;
}> {
  if (typeof auth.authStateReady === 'function') {
    await auth.authStateReady();
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const currentUser = auth.currentUser;

  if (currentUser) {
    let token = await currentUser.getIdToken(forceRefresh);
    if (!token) {
      token = await currentUser.getIdToken(true);
    }
    if (!token) {
      throw new AuthenticationRequiredError(
        'Unable to obtain Firebase ID token. Please sign in with Google again.',
        'MISSING_TOKEN'
      );
    }
    headers.Authorization = `Bearer ${token}`;
    return { headers, hasFirebaseUser: true };
  }

  const localSession = getActiveLocalSession();
  if (localSession?.uid) {
    headers['X-Local-Candidate-Id'] = localSession.uid;
    return { headers, hasFirebaseUser: false };
  }

  throw new AuthenticationRequiredError(
    'Authentication required. Sign in with Google to use AI interview endpoints.',
    'AUTH_REQUIRED'
  );
}

async function parseErrorBody(res: Response, fallbackMessage: string): Promise<{ message: string; code: string }> {
  const raw = await res.text();
  let parsed: Record<string, unknown> | null = null;
  if (raw) {
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }
  const message =
    parsed && typeof parsed.error === 'string' && parsed.error.trim()
      ? parsed.error
      : `${fallbackMessage} (HTTP ${res.status})`;
  const code = parsed && typeof parsed.code === 'string' ? parsed.code : res.status === 401 ? 'AUTH_REQUIRED' : '';
  return { message, code };
}

async function parseApiResponse<T>(res: Response, fallbackMessage: string): Promise<T> {
  if (!res.ok) {
    const { message, code } = await parseErrorBody(res, fallbackMessage);
    if (res.status === 401) {
      throw new AuthenticationRequiredError(message, code || 'AUTH_REQUIRED');
    }
    throw new Error(message);
  }

  const raw = await res.text();
  if (!raw) {
    throw new Error(fallbackMessage);
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error(fallbackMessage);
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 55_000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('AI request timed out. Please try again.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function authorizedPostJson<T>(
  url: string,
  body: unknown,
  fallbackMessage: string
): Promise<T> {
  const payload = JSON.stringify(body);
  const { headers, hasFirebaseUser } = await getAuthHeaders(false);

  let res = await fetchWithTimeout(url, {
    method: 'POST',
    headers,
    body: payload,
  });

  if (res.status === 401 && hasFirebaseUser && auth.currentUser) {
    try {
      const refreshed = await getAuthHeaders(true);
      res = await fetchWithTimeout(url, {
        method: 'POST',
        headers: refreshed.headers,
        body: payload,
      });
    } catch (refreshErr) {
      if (refreshErr instanceof AuthenticationRequiredError) throw refreshErr;
      throw new AuthenticationRequiredError(
        'Firebase session expired and could not be refreshed. Please sign in with Google again.',
        'TOKEN_EXPIRED'
      );
    }
  }

  return parseApiResponse<T>(res, fallbackMessage);
}

export async function verifyBackendAuthStatus(): Promise<{
  authenticated: boolean;
  uid: string;
  mode: 'firebase' | 'local';
  projectId: string;
}> {
  const { headers, hasFirebaseUser } = await getAuthHeaders(false);
  let res = await fetch('/api/interview/auth-status', {
    method: 'GET',
    headers,
  });
  if (res.status === 401 && hasFirebaseUser && auth.currentUser) {
    const refreshed = await getAuthHeaders(true);
    res = await fetch('/api/interview/auth-status', {
      method: 'GET',
      headers: refreshed.headers,
    });
  }
  return parseApiResponse(res, 'Authentication check failed.');
}

export async function transcribeAudioBlob(
  audioBase64: string,
  mimeType: string,
  language: InterviewLanguage = 'en'
): Promise<{ transcript: string; noSpeechDetected: boolean }> {
  const data = await authorizedPostJson<{ transcript?: string; noSpeechDetected?: boolean }>(
    '/api/interview/transcribe',
    { audioBase64, mimeType, language },
    'Failed to transcribe audio.'
  );
  return {
    transcript: String(data.transcript || ''),
    noSpeechDetected: Boolean(data.noSpeechDetected),
  };
}

export async function evaluateInterviewAnswer(params: {
  questionPrompt: string;
  categoryName: string;
  categoryId?: string;
  difficulty: string;
  expectedKeywords: string[];
  idealAnswerGuide: string;
  transcript: string;
  mode: InterviewMode;
  measuredTelemetry: MeasuredTelemetry;
  language?: InterviewLanguage;
  targetRole?: string;
  experienceLevel?: ExperienceLevel;
  personality?: InterviewerPersonality;
  companyStyleName?: string;
}): Promise<EvaluationResult> {
  return authorizedPostJson<EvaluationResult>(
    '/api/interview/evaluate',
    params,
    'Failed to evaluate answer.'
  );
}

export async function evaluateCodingAnswer(params: {
  questionPrompt: string;
  difficulty: string;
  expectedKeywords: string[];
  idealAnswerGuide: string;
  codeLanguage: CodingLanguage;
  submittedCode: string;
  transcript: string;
  measuredTelemetry: MeasuredTelemetry;
  language?: InterviewLanguage;
}): Promise<EvaluationResult> {
  return authorizedPostJson<EvaluationResult>(
    '/api/interview/evaluate-code',
    params,
    'Failed to evaluate submitted code.'
  );
}

export async function synthesizeSessionSummary(params: {
  categoryName: string;
  mode: InterviewMode;
  language?: InterviewLanguage;
  questionSummaries: {
    questionPrompt: string;
    overallQuestionScore: number;
    relevanceScore: number;
    keywordScore: number;
    communicationScore: number;
    wpm: number;
    aiFeedback: string;
  }[];
}): Promise<{
  summaryFeedback: string;
  topStrengths: string[];
  topImprovements: string[];
}> {
  const data = await authorizedPostJson<{
    summaryFeedback?: string;
    topStrengths?: string[];
    topImprovements?: string[];
  }>('/api/interview/session-summary', params, 'Failed to generate session summary.');

  return {
    summaryFeedback: String(data.summaryFeedback || ''),
    topStrengths: Array.isArray(data.topStrengths) ? data.topStrengths : [],
    topImprovements: Array.isArray(data.topImprovements) ? data.topImprovements : [],
  };
}

export function pickCatalogFallbackQuestion(params: {
  catalogQuestions: InterviewQuestion[];
  categoryId: string;
  difficulty: DifficultyLevel;
  previousPrompts: string[];
}): GeneratedQuestionResult | null {
  const seen = new Set(params.previousPrompts.map((p) => p.trim().toLowerCase()));
  const inCat = params.catalogQuestions.filter(
    (q) => q.categoryId === params.categoryId && !seen.has(q.prompt.trim().toLowerCase())
  );
  const pool =
    inCat.length > 0
      ? inCat
      : params.catalogQuestions.filter((q) => !seen.has(q.prompt.trim().toLowerCase()));

  if (pool.length === 0) return null;
  const exactDiff = pool.filter((q) => q.difficulty === params.difficulty);
  const candidates = exactDiff.length > 0 ? exactDiff : pool;
  const picked = candidates[Math.floor(Math.random() * candidates.length)];

  return {
    prompt: picked.prompt,
    difficulty: picked.difficulty,
    expectedKeywords: picked.expectedKeywords,
    idealAnswerGuide: picked.idealAnswerGuide,
    source: 'catalog_fallback',
  };
}

export async function generateInterviewQuestion(params: {
  targetRole: string;
  experienceLevel: ExperienceLevel;
  categoryId: string;
  categoryName: string;
  difficulty: DifficultyLevel;
  previousPrompts: string[];
  resumeSummary?: ResumeSummary | null;
  language?: InterviewLanguage;
  rolePackName?: string;
  personality?: InterviewerPersonality;
  companyStyleName?: string;
  catalogQuestions: InterviewQuestion[];
}): Promise<GeneratedQuestionResult> {
  try {
    const data = await authorizedPostJson<{
      prompt?: string;
      difficulty?: string;
      expectedKeywords?: string[];
      idealAnswerGuide?: string;
    }>(
      '/api/interview/generate-question',
      {
        targetRole: params.targetRole,
        experienceLevel: params.experienceLevel,
        categoryId: params.categoryId,
        categoryName: params.categoryName,
        difficulty: params.difficulty,
        previousPrompts: params.previousPrompts,
        resumeSummary: params.resumeSummary,
        language: params.language ?? 'en',
        rolePackName: params.rolePackName,
        personality: params.personality,
        companyStyleName: params.companyStyleName,
      },
      'AI question generation unavailable'
    );

    if (!data.prompt || typeof data.prompt !== 'string') {
      throw new Error('Empty generated prompt');
    }

    return {
      prompt: data.prompt,
      difficulty: (['Easy', 'Medium', 'Hard'].includes(String(data.difficulty))
        ? data.difficulty
        : params.difficulty) as DifficultyLevel,
      expectedKeywords: Array.isArray(data.expectedKeywords) ? data.expectedKeywords : [],
      idealAnswerGuide: String(data.idealAnswerGuide || ''),
      source: 'gemini',
    };
  } catch (err) {
    if (err instanceof AuthenticationRequiredError && auth.currentUser) {
      throw err;
    }
    const fallback = pickCatalogFallbackQuestion({
      catalogQuestions: params.catalogQuestions,
      categoryId: params.categoryId,
      difficulty: params.difficulty,
      previousPrompts: params.previousPrompts,
    });
    if (fallback) return fallback;
    if (err instanceof Error) throw err;
    throw new Error('No fallback questions available for this category.');
  }
}

export async function generateFollowUpQuestion(params: {
  questionPrompt: string;
  transcript: string;
  aiFeedback: string;
  categoryName: string;
  difficulty: DifficultyLevel;
  targetRole: string;
  language?: InterviewLanguage;
}): Promise<FollowUpResult> {
  try {
    const data = await authorizedPostJson<{
      followUpQuestion?: string | null;
      expectedKeywords?: string[];
      idealAnswerGuide?: string;
    }>('/api/interview/follow-up', params, 'Follow-up unavailable');
    return {
      followUpQuestion: typeof data.followUpQuestion === 'string' ? data.followUpQuestion : null,
      expectedKeywords: Array.isArray(data.expectedKeywords) ? data.expectedKeywords : [],
      idealAnswerGuide: String(data.idealAnswerGuide || ''),
    };
  } catch {
    return { followUpQuestion: null, expectedKeywords: [], idealAnswerGuide: '' };
  }
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

export async function parseResumePdf(
  file: File,
  options?: { targetRole?: string; experienceLevel?: ExperienceLevel }
): Promise<ResumeSummary> {
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('Please upload a PDF file (.pdf).');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Resume PDF must be 5 MB or smaller.');
  }

  const pdfBase64 = await fileToBase64(file);
  return authorizedPostJson<ResumeSummary>(
    '/api/interview/parse-resume',
    {
      pdfBase64,
      fileName: file.name,
      targetRole: options?.targetRole,
      experienceLevel: options?.experienceLevel,
    },
    'Failed to parse resume PDF.'
  );
}

export async function analyzeResumeAts(params: {
  file?: File | null;
  resumeText?: string;
  targetRole: string;
  experienceLevel: ExperienceLevel;
  jobDescription?: string;
  language?: InterviewLanguage;
}): Promise<Omit<ResumeAtsAnalysis, 'id' | 'userId' | 'createdAt'>> {
  let pdfBase64: string | undefined;
  let docxBase64: string | undefined;
  let fileName = 'pasted-resume.txt';

  if (params.file) {
    if (params.file.size > 5 * 1024 * 1024) {
      throw new Error('Resume file must be 5 MB or smaller.');
    }
    fileName = params.file.name;
    const lower = params.file.name.toLowerCase();
    if (params.file.type === 'application/pdf' || lower.endsWith('.pdf')) {
      pdfBase64 = await fileToBase64(params.file);
    } else if (
      lower.endsWith('.docx') ||
      params.file.type ===
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      docxBase64 = await fileToBase64(params.file);
    } else {
      throw new Error('Supported resume formats are .pdf and .docx (or paste plain text).');
    }
  }

  return authorizedPostJson<Omit<ResumeAtsAnalysis, 'id' | 'userId' | 'createdAt'>>(
    '/api/interview/analyze-ats',
    {
      pdfBase64,
      docxBase64,
      resumeText: params.resumeText,
      fileName,
      targetRole: params.targetRole,
      experienceLevel: params.experienceLevel,
      jobDescription: params.jobDescription,
      language: params.language ?? 'en',
    },
    'Failed to analyze resume ATS compatibility.'
  );
}

export async function generateCareerRoadmap(params: {
  targetRole: string;
  currentEducation: string;
  currentSkills: string[];
  experienceLevel: ExperienceLevel;
  careerInterests: string;
  durationWeeks: number;
  language?: InterviewLanguage;
}): Promise<Omit<CareerRoadmap, 'id' | 'userId' | 'createdAt' | 'updatedAt'>> {
  return authorizedPostJson<Omit<CareerRoadmap, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>(
    '/api/interview/generate-roadmap',
    params,
    'Failed to generate career roadmap.'
  );
}

export async function coachInterviewAnswer(params: {
  questionPrompt: string;
  draftAnswer: string;
  useStar: boolean;
  targetRole: string;
  language?: InterviewLanguage;
}): Promise<
  Pick<
    CoachSession,
    'qualityScore' | 'grammarFixes' | 'missingPoints' | 'rewrittenAnswer' | 'whyStronger' | 'starBreakdown'
  >
> {
  return authorizedPostJson(
    '/api/interview/coach-answer',
    params,
    'Failed to coach interview answer.'
  );
}

export async function getCodingHint(params: {
  questionPrompt: string;
  codeLanguage: CodingLanguage;
  submittedCode: string;
  hintLevel: number;
  language?: InterviewLanguage;
}): Promise<{ hint: string; focusArea: string }> {
  return authorizedPostJson<{ hint: string; focusArea: string }>(
    '/api/interview/coding-hint',
    params,
    'Failed to fetch coding hint.'
  );
}

export async function executeCodeSandbox(params: {
  language: CodingLanguage;
  sourceCode: string;
  stdin?: string;
}): Promise<{
  sandboxConfigured: boolean;
  message?: string;
  stdout?: string;
  stderr?: string;
  runtimeMs?: number;
  memoryKb?: number;
  statusDescription?: string;
}> {
  return authorizedPostJson(
    '/api/interview/execute-code',
    params,
    'Failed to reach code execution proxy.'
  );
}

export function buildLocalCatalogEvaluation(params: {
  transcript: string;
  submittedCode?: string;
  expectedKeywords: string[];
  idealAnswerGuide: string;
  measuredTelemetry: MeasuredTelemetry;
}): EvaluationResult {
  const combined = `${params.transcript || ''} ${params.submittedCode || ''}`.toLowerCase();
  const matchedKeywords = params.expectedKeywords.filter((kw) =>
    combined.includes(kw.toLowerCase())
  );
  const missingKeywords = params.expectedKeywords.filter(
    (kw) => !matchedKeywords.includes(kw)
  );

  const words = countWords(params.transcript || '');
  const kwRatio =
    params.expectedKeywords.length > 0
      ? matchedKeywords.length / params.expectedKeywords.length
      : words >= 20
      ? 0.75
      : 0.4;

  const keywordScore = Math.round(kwRatio * 100);
  const relevanceScore =
    words === 0 && !(params.submittedCode || '').trim()
      ? 0
      : Math.min(90, Math.max(35, Math.round(40 + Math.min(35, words * 0.6) + kwRatio * 20)));
  const communicationScore =
    words === 0 && !(params.submittedCode || '').trim()
      ? 0
      : Math.min(90, Math.max(40, Math.round(50 + Math.min(35, words * 0.55))));
  const overallQuestionScore = Math.round(
    relevanceScore * 0.45 + keywordScore * 0.3 + communicationScore * 0.25
  );

  return {
    relevanceScore,
    keywordScore,
    communicationScore,
    overallQuestionScore,
    grammarScore: communicationScore,
    vocabularyScore: communicationScore,
    confidenceScore: communicationScore,
    structureScore: relevanceScore,
    answerQualityScore: overallQuestionScore,
    matchedKeywords,
    missingKeywords,
    aiFeedback:
      'Local practice rubric applied (offline/no Google Sign-In). Sign in with Google to receive full Gemini AI feedback, technical critique, and rewritten answers.',
    technicalFeedback:
      matchedKeywords.length > 0
        ? `Matched ${matchedKeywords.length} of ${params.expectedKeywords.length} expected concepts (${matchedKeywords.join(', ')}).`
        : 'None of the target keywords were detected in your response.',
    communicationFeedback:
      params.measuredTelemetry.wpm > 0
        ? `Measured ${words} words at ${params.measuredTelemetry.wpm} WPM.`
        : `Captured ${words} words in text response.`,
    strengths:
      matchedKeywords.length > 0
        ? [`Referenced key concept(s): ${matchedKeywords.slice(0, 3).join(', ')}`]
        : ['Completed question response flow in Local Practice Mode'],
    improvements:
      missingKeywords.length > 0
        ? [`Cover missing concepts: ${missingKeywords.slice(0, 4).join(', ')}`]
        : ['Sign in with Google for deeper Gemini AI evaluation'],
    measurementNotes:
      'Local catalog keyword rubric only (Gemini AI endpoints were not called because session is not signed in with Google).',
    modelAnswer: params.idealAnswerGuide || '',
    improvedAnswer: '',
    star: null,
  };
}
