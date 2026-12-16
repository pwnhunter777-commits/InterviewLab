import {
  CareerRoadmap,
  CertificateRecord,
  CoachSession,
  CodingSubmission,
  ExperienceLevel,
  InterviewCategory,
  InterviewMode,
  InterviewQuestion,
  InterviewSession,
  LeaderboardEntry,
  ResumeAtsAnalysis,
  RoadmapWeek,
  SessionResponse,
  UserPreferences,
  UserProfile,
} from '../types/interview';

const ACTIVE_SESSION_KEY = 'interviewlab_active_local_user_v1';
const PROFILES_KEY = 'interviewlab_local_profiles_v1';
const CATEGORIES_KEY = 'interviewlab_local_categories_v1';
const QUESTIONS_KEY = 'interviewlab_local_questions_v1';
const SESSIONS_KEY = 'interviewlab_local_sessions_v1';
const RESPONSES_KEY = 'interviewlab_local_responses_v1';
const RESUME_ANALYSES_KEY = 'interviewlab_local_resume_analyses_v1';
const ROADMAPS_KEY = 'interviewlab_local_roadmaps_v1';
const CODING_SUBMISSIONS_KEY = 'interviewlab_local_coding_submissions_v1';
const COACH_SESSIONS_KEY = 'interviewlab_local_coach_sessions_v1';
const CERTIFICATES_KEY = 'interviewlab_local_certificates_v1';
const LEADERBOARD_KEY = 'interviewlab_local_leaderboard_v1';

export interface LocalUserSession {
  uid: string;
  displayName: string;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    throw new Error(
      'Local browser storage is full or unavailable. Clear browser storage or sign in with Google to continue.'
    );
  }
}

function nowTimestamp(): { seconds: number } {
  return { seconds: Math.floor(Date.now() / 1000) };
}

function getLocalSec(ts: unknown): number {
  return (ts as { seconds?: number } | undefined)?.seconds || 0;
}

function makeLocalId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `local_${prefix}_${Date.now()}_${rand}`;
}

export function buildLocalUidFromName(name: string): string {
  const clean = name.trim().toLowerCase();
  const slug = clean
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  const rand = Math.random().toString(36).slice(2, 8);

  if (slug) {
    return `local_${slug}_${rand}`;
  }

  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return `local_user_${hash.toString(36)}_${rand}`;
}

export function getActiveLocalSession(): LocalUserSession | null {
  if (typeof window === 'undefined') return null;
  const saved = readJson<LocalUserSession | null>(ACTIVE_SESSION_KEY, null);
  if (saved && typeof saved.uid === 'string' && saved.uid.startsWith('local_') && saved.displayName) {
    return saved;
  }
  return null;
}

export function setActiveLocalSession(displayName: string): LocalUserSession {
  const cleanName = displayName.trim().slice(0, 100);
  const session: LocalUserSession = {
    uid: buildLocalUidFromName(cleanName),
    displayName: cleanName,
  };
  writeJson(ACTIVE_SESSION_KEY, session);
  return session;
}

export function clearActiveLocalSession(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(ACTIVE_SESSION_KEY);
}

export function getLocalUserProfile(uid: string): UserProfile | null {
  const profiles = readJson<Record<string, UserProfile>>(PROFILES_KEY, {});
  return profiles[uid] || null;
}

export function saveLocalUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
  targetRole: string;
  experienceLevel: ExperienceLevel;
  isNew: boolean;
  preferredLanguage?: UserProfile['preferredLanguage'];
  targetScore?: number;
  education?: string;
  skills?: string[];
  avatarUrl?: string;
  weeklyGoalSessions?: number;
  preferences?: UserPreferences;
  resumeSummary?: UserProfile['resumeSummary'];
}): UserProfile {
  const profiles = readJson<Record<string, UserProfile>>(PROFILES_KEY, {});
  const existing = profiles[params.uid];
  const cleanName = params.displayName.trim().slice(0, 100) || 'Candidate';
  const cleanRole = params.targetRole.trim().slice(0, 100) || 'Software Engineer';
  const rawTarget = params.targetScore !== undefined ? params.targetScore : existing?.targetScore ?? 75;
  const targetScore = Math.max(0, Math.min(100, Math.round(Number(rawTarget) || 75)));

  const saved: UserProfile = {
    ...(existing || {}),
    uid: params.uid,
    displayName: cleanName,
    email: params.email.slice(0, 160),
    targetRole: cleanRole,
    experienceLevel: params.experienceLevel,
    preferredLanguage:
      params.preferredLanguage !== undefined
        ? params.preferredLanguage === 'ta'
          ? 'ta'
          : 'en'
        : existing?.preferredLanguage ?? 'en',
    targetScore,
    education:
      params.education !== undefined ? params.education.slice(0, 200) : existing?.education ?? '',
    skills:
      params.skills !== undefined
        ? params.skills.map((s) => s.trim().slice(0, 50)).filter(Boolean).slice(0, 25)
        : existing?.skills ?? [],
    avatarUrl:
      params.avatarUrl !== undefined ? params.avatarUrl.slice(0, 300) : existing?.avatarUrl ?? '',
    xp: existing?.xp ?? 0,
    level: existing?.level ?? 1,
    weeklyGoalSessions:
      params.weeklyGoalSessions !== undefined
        ? Math.max(1, Math.min(30, Math.round(params.weeklyGoalSessions)))
        : existing?.weeklyGoalSessions ?? 5,
    preferences:
      params.preferences !== undefined
        ? { ...(existing?.preferences || {}), ...params.preferences }
        : existing?.preferences ?? { theme: 'dark', notificationsEnabled: true },
    currentStreakDays: existing?.currentStreakDays ?? 0,
    longestStreakDays: existing?.longestStreakDays ?? 0,
    lastPracticeDate: existing?.lastPracticeDate ?? '',
    badges: existing?.badges ?? [],
    resumeSummary:
      params.resumeSummary !== undefined ? params.resumeSummary : existing?.resumeSummary ?? null,
    createdAt: existing?.createdAt || nowTimestamp(),
    updatedAt: nowTimestamp(),
  };

  profiles[params.uid] = saved;
  writeJson(PROFILES_KEY, profiles);
  return saved;
}

export function saveLocalUserEngagement(
  uid: string,
  engagement: {
    currentStreakDays: number;
    longestStreakDays: number;
    lastPracticeDate: string;
    badges: string[];
    xp?: number;
    level?: number;
  }
): UserProfile | null {
  const profiles = readJson<Record<string, UserProfile>>(PROFILES_KEY, {});
  const existing = profiles[uid];
  if (!existing) return null;
  const updated: UserProfile = {
    ...existing,
    currentStreakDays: Math.max(0, Math.min(3650, Math.round(engagement.currentStreakDays))),
    longestStreakDays: Math.max(0, Math.min(3650, Math.round(engagement.longestStreakDays))),
    lastPracticeDate: engagement.lastPracticeDate.slice(0, 20),
    badges: engagement.badges.slice(0, 16),
    ...(engagement.xp !== undefined
      ? { xp: Math.max(0, Math.min(1_000_000, Math.round(engagement.xp))) }
      : {}),
    ...(engagement.level !== undefined
      ? { level: Math.max(1, Math.min(100, Math.round(engagement.level))) }
      : {}),
    updatedAt: nowTimestamp(),
  };
  profiles[uid] = updated;
  writeJson(PROFILES_KEY, profiles);
  return updated;
}

export function listLocalCategories(uid: string): InterviewCategory[] {
  const all = readJson<InterviewCategory[]>(CATEGORIES_KEY, []);
  return all
    .filter((c) => c.ownerId === uid)
    .map((c) => ({ ...c, isBuiltIn: false }));
}

export function createLocalCategory(params: {
  ownerId: string;
  name: string;
  description: string;
  difficultyFocus: string;
  defaultTimePerQuestionSec: number;
}): InterviewCategory {
  const all = readJson<InterviewCategory[]>(CATEGORIES_KEY, []);
  const created: InterviewCategory = {
    id: makeLocalId('cat'),
    ownerId: params.ownerId,
    name: params.name.trim().slice(0, 80),
    description: params.description.trim().slice(0, 400),
    difficultyFocus: params.difficultyFocus.trim().slice(0, 60) || 'Mixed',
    defaultTimePerQuestionSec: Math.max(30, Math.min(600, Math.round(params.defaultTimePerQuestionSec))),
    createdAt: nowTimestamp(),
    updatedAt: nowTimestamp(),
    isBuiltIn: false,
  };
  writeJson(CATEGORIES_KEY, [...all, created]);
  return created;
}

export function deleteLocalCategory(categoryId: string): void {
  const all = readJson<InterviewCategory[]>(CATEGORIES_KEY, []);
  writeJson(
    CATEGORIES_KEY,
    all.filter((c) => c.id !== categoryId)
  );
  const qs = readJson<InterviewQuestion[]>(QUESTIONS_KEY, []);
  writeJson(
    QUESTIONS_KEY,
    qs.filter((q) => q.categoryId !== categoryId)
  );
}

export function listLocalQuestions(uid: string): InterviewQuestion[] {
  const all = readJson<InterviewQuestion[]>(QUESTIONS_KEY, []);
  return all
    .filter((q) => q.ownerId === uid)
    .map((q) => ({ ...q, isBuiltIn: false }));
}

export function saveLocalQuestion(params: {
  id?: string;
  ownerId: string;
  categoryId: string;
  prompt: string;
  difficulty: InterviewQuestion['difficulty'];
  expectedKeywords: string[];
  idealAnswerGuide: string;
}): InterviewQuestion {
  const all = readJson<InterviewQuestion[]>(QUESTIONS_KEY, []);
  const cleanKeywords = params.expectedKeywords
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, 12);

  if (params.id) {
    const updatedList = all.map((q) =>
      q.id === params.id
        ? {
            ...q,
            categoryId: params.categoryId,
            prompt: params.prompt.trim().slice(0, 600),
            difficulty: params.difficulty,
            expectedKeywords: cleanKeywords,
            idealAnswerGuide: params.idealAnswerGuide.trim().slice(0, 1500),
            updatedAt: nowTimestamp(),
          }
        : q
    );
    writeJson(QUESTIONS_KEY, updatedList);
    return (
      updatedList.find((q) => q.id === params.id) || {
        id: params.id,
        ownerId: params.ownerId,
        categoryId: params.categoryId,
        prompt: params.prompt.trim().slice(0, 600),
        difficulty: params.difficulty,
        expectedKeywords: cleanKeywords,
        idealAnswerGuide: params.idealAnswerGuide.trim().slice(0, 1500),
        isBuiltIn: false,
      }
    );
  }

  const created: InterviewQuestion = {
    id: makeLocalId('q'),
    ownerId: params.ownerId,
    categoryId: params.categoryId,
    prompt: params.prompt.trim().slice(0, 600),
    difficulty: params.difficulty,
    expectedKeywords: cleanKeywords,
    idealAnswerGuide: params.idealAnswerGuide.trim().slice(0, 1500),
    createdAt: nowTimestamp(),
    updatedAt: nowTimestamp(),
    isBuiltIn: false,
  };
  writeJson(QUESTIONS_KEY, [...all, created]);
  return created;
}

export function deleteLocalQuestion(questionId: string): void {
  const all = readJson<InterviewQuestion[]>(QUESTIONS_KEY, []);
  writeJson(
    QUESTIONS_KEY,
    all.filter((q) => q.id !== questionId)
  );
}

export function createLocalSession(params: {
  userId: string;
  mode: InterviewMode;
  categoryId: string;
  categoryName: string;
  questionCount: number;
  language?: UserProfile['preferredLanguage'];
  rolePackId?: string;
  personality?: InterviewSession['personality'];
  difficultyTier?: InterviewSession['difficultyTier'];
  targetDurationMin?: number;
  companyStyleId?: string;
  companyStyleName?: string;
}): InterviewSession {
  const all = readJson<InterviewSession[]>(SESSIONS_KEY, []);
  const created: InterviewSession = {
    id: makeLocalId('sess'),
    userId: params.userId,
    mode: params.mode,
    categoryId: params.categoryId,
    categoryName: params.categoryName.slice(0, 80) || 'General',
    status: 'in_progress',
    questionCount: Math.max(1, Math.min(20, Math.round(Number(params.questionCount) || 1))),
    overallScore: 0,
    relevanceScore: 0,
    clarityScore: 0,
    keywordCoverageScore: 0,
    avgWpm: 0,
    totalDurationSec: 0,
    summaryFeedback: '',
    topStrengths: [],
    topImprovements: [],
    language: params.language === 'ta' ? 'ta' : 'en',
    rolePackId: (params.rolePackId || '').slice(0, 64),
    ...(params.personality ? { personality: params.personality } : {}),
    ...(params.difficultyTier ? { difficultyTier: params.difficultyTier } : {}),
    ...(params.targetDurationMin !== undefined
      ? { targetDurationMin: Math.max(5, Math.min(60, Math.round(params.targetDurationMin))) }
      : {}),
    ...(params.companyStyleId ? { companyStyleId: params.companyStyleId.slice(0, 64) } : {}),
    ...(params.companyStyleName ? { companyStyleName: params.companyStyleName.slice(0, 80) } : {}),
    createdAt: nowTimestamp(),
    updatedAt: nowTimestamp(),
  };
  writeJson(SESSIONS_KEY, [...all, created]);
  return created;
}

export function saveLocalSessionResponse(
  response: Omit<SessionResponse, 'id' | 'createdAt'>
): SessionResponse {
  const all = readJson<SessionResponse[]>(RESPONSES_KEY, []);
  const created: SessionResponse = {
    ...response,
    technicalFeedback: (response.technicalFeedback || '').slice(0, 1200),
    communicationFeedback: (response.communicationFeedback || '').slice(0, 1200),
    isFollowUp: Boolean(response.isFollowUp),
    parentQuestionId: (response.parentQuestionId || '').slice(0, 128),
    fillerCount: Math.max(0, Math.min(2000, Math.round(Number(response.fillerCount) || 0))),
    fillerRatePer100: Math.max(0, Math.min(100, Number(response.fillerRatePer100) || 0)),
    modelAnswer: (response.modelAnswer || '').slice(0, 1800),
    improvedAnswer: (response.improvedAnswer || '').slice(0, 2000),
    star: response.star ?? null,
    codeLanguage: (response.codeLanguage || '').slice(0, 30),
    submittedCode: (response.submittedCode || '').slice(0, 12000),
    codeReviewNote: (response.codeReviewNote || '').slice(0, 1500),
    mistakesExplanation: (response.mistakesExplanation || '').slice(0, 1200),
    betterSolution: (response.betterSolution || '').slice(0, 1500),
    betterSolutionCode: (response.betterSolutionCode || '').slice(0, 6000),
    id: makeLocalId('resp'),
    createdAt: nowTimestamp(),
  };
  writeJson(RESPONSES_KEY, [...all, created]);
  return created;
}

export function completeLocalSession(params: {
  sessionId: string;
  questionCount: number;
  overallScore: number;
  relevanceScore: number;
  clarityScore: number;
  keywordCoverageScore: number;
  avgWpm: number;
  totalDurationSec: number;
  summaryFeedback: string;
  topStrengths: string[];
  topImprovements: string[];
  totalFillerCount?: number;
  avgFillerRatePer100?: number;
}): void {
  const all = readJson<InterviewSession[]>(SESSIONS_KEY, []);
  const updated = all.map((s) =>
    s.id === params.sessionId
      ? {
          ...s,
          status: 'completed' as const,
          questionCount: Math.max(1, Math.min(20, Math.round(Number(params.questionCount) || 1))),
          overallScore: Math.max(0, Math.min(100, Math.round(params.overallScore))),
          relevanceScore: Math.max(0, Math.min(100, Math.round(params.relevanceScore))),
          clarityScore: Math.max(0, Math.min(100, Math.round(params.clarityScore))),
          keywordCoverageScore: Math.max(0, Math.min(100, Math.round(params.keywordCoverageScore))),
          avgWpm: Math.max(0, Math.min(400, Math.round(params.avgWpm))),
          totalDurationSec: Math.max(0, Math.min(7200, Math.round(params.totalDurationSec))),
          summaryFeedback: params.summaryFeedback.slice(0, 2000),
          topStrengths: params.topStrengths.slice(0, 6),
          topImprovements: params.topImprovements.slice(0, 6),
          totalFillerCount: Math.max(0, Math.min(5000, Math.round(params.totalFillerCount ?? 0))),
          avgFillerRatePer100: Math.max(0, Math.min(100, Number(params.avgFillerRatePer100 ?? 0))),
          updatedAt: nowTimestamp(),
        }
      : s
  );
  writeJson(SESSIONS_KEY, updated);
}

export function listLocalSessions(uid: string): InterviewSession[] {
  const all = readJson<InterviewSession[]>(SESSIONS_KEY, []);
  return all
    .filter((s) => s.userId === uid)
    .sort((a, b) => getLocalSec(b.createdAt) - getLocalSec(a.createdAt));
}

export function listLocalSessionResponses(sessionId: string, uid: string): SessionResponse[] {
  const all = readJson<SessionResponse[]>(RESPONSES_KEY, []);
  return all
    .filter((r) => r.sessionId === sessionId && r.userId === uid)
    .sort((a, b) => getLocalSec(a.createdAt) - getLocalSec(b.createdAt));
}

export function deleteLocalSession(sessionId: string, uid: string): void {
  const sessions = readJson<InterviewSession[]>(SESSIONS_KEY, []);
  writeJson(
    SESSIONS_KEY,
    sessions.filter((s) => !(s.id === sessionId && s.userId === uid))
  );
  const responses = readJson<SessionResponse[]>(RESPONSES_KEY, []);
  writeJson(
    RESPONSES_KEY,
    responses.filter((r) => !(r.sessionId === sessionId && r.userId === uid))
  );
}

export function saveLocalResumeAtsAnalysis(
  item: Omit<ResumeAtsAnalysis, 'id' | 'createdAt'>
): ResumeAtsAnalysis {
  const all = readJson<ResumeAtsAnalysis[]>(RESUME_ANALYSES_KEY, []);
  const created: ResumeAtsAnalysis = {
    ...item,
    id: makeLocalId('ats'),
    createdAt: nowTimestamp(),
  };
  writeJson(RESUME_ANALYSES_KEY, [created, ...all].slice(0, 40));
  return created;
}

export function listLocalResumeAtsAnalyses(uid: string): ResumeAtsAnalysis[] {
  const all = readJson<ResumeAtsAnalysis[]>(RESUME_ANALYSES_KEY, []);
  return all
    .filter((r) => r.userId === uid)
    .sort((a, b) => getLocalSec(b.createdAt) - getLocalSec(a.createdAt));
}

export function deleteLocalResumeAtsAnalysis(id: string): void {
  const all = readJson<ResumeAtsAnalysis[]>(RESUME_ANALYSES_KEY, []);
  writeJson(
    RESUME_ANALYSES_KEY,
    all.filter((r) => r.id !== id)
  );
}

export function saveLocalCareerRoadmap(
  item: Omit<CareerRoadmap, 'id' | 'createdAt' | 'updatedAt'>
): CareerRoadmap {
  const all = readJson<CareerRoadmap[]>(ROADMAPS_KEY, []);
  const created: CareerRoadmap = {
    ...item,
    id: makeLocalId('road'),
    createdAt: nowTimestamp(),
    updatedAt: nowTimestamp(),
  };
  writeJson(ROADMAPS_KEY, [created, ...all].slice(0, 20));
  return created;
}

export function updateLocalCareerRoadmap(
  roadmapId: string,
  weeks: RoadmapWeek[],
  progressPercent: number
): void {
  const all = readJson<CareerRoadmap[]>(ROADMAPS_KEY, []);
  writeJson(
    ROADMAPS_KEY,
    all.map((r) =>
      r.id === roadmapId
        ? { ...r, weeks, progressPercent, updatedAt: nowTimestamp() }
        : r
    )
  );
}

export function listLocalCareerRoadmaps(uid: string): CareerRoadmap[] {
  const all = readJson<CareerRoadmap[]>(ROADMAPS_KEY, []);
  return all
    .filter((r) => r.userId === uid)
    .sort((a, b) => getLocalSec(b.createdAt) - getLocalSec(a.createdAt));
}

export function deleteLocalCareerRoadmap(id: string): void {
  const all = readJson<CareerRoadmap[]>(ROADMAPS_KEY, []);
  writeJson(
    ROADMAPS_KEY,
    all.filter((r) => r.id !== id)
  );
}

export function saveLocalCodingSubmission(
  item: Omit<CodingSubmission, 'id' | 'createdAt'>
): CodingSubmission {
  const all = readJson<CodingSubmission[]>(CODING_SUBMISSIONS_KEY, []);
  const created: CodingSubmission = {
    ...item,
    id: makeLocalId('code'),
    createdAt: nowTimestamp(),
  };
  writeJson(CODING_SUBMISSIONS_KEY, [created, ...all].slice(0, 80));
  return created;
}

export function listLocalCodingSubmissions(uid: string): CodingSubmission[] {
  const all = readJson<CodingSubmission[]>(CODING_SUBMISSIONS_KEY, []);
  return all
    .filter((s) => s.userId === uid)
    .sort((a, b) => getLocalSec(b.createdAt) - getLocalSec(a.createdAt));
}

export function saveLocalCoachSession(
  item: Omit<CoachSession, 'id' | 'createdAt'>
): CoachSession {
  const all = readJson<CoachSession[]>(COACH_SESSIONS_KEY, []);
  const created: CoachSession = {
    ...item,
    id: makeLocalId('coach'),
    createdAt: nowTimestamp(),
  };
  writeJson(COACH_SESSIONS_KEY, [created, ...all].slice(0, 50));
  return created;
}

export function listLocalCoachSessions(uid: string): CoachSession[] {
  const all = readJson<CoachSession[]>(COACH_SESSIONS_KEY, []);
  return all
    .filter((c) => c.userId === uid)
    .sort((a, b) => getLocalSec(b.createdAt) - getLocalSec(a.createdAt));
}

export function saveLocalCertificate(
  item: Omit<CertificateRecord, 'issuedAt'>
): CertificateRecord {
  const all = readJson<CertificateRecord[]>(CERTIFICATES_KEY, []);
  const existing = all.find((c) => c.id === item.id || (c.userId === item.userId && c.milestoneKey === item.milestoneKey));
  if (existing) return existing;
  const created: CertificateRecord = {
    ...item,
    issuedAt: nowTimestamp(),
  };
  writeJson(CERTIFICATES_KEY, [created, ...all]);
  return created;
}

export function listLocalCertificates(uid: string): CertificateRecord[] {
  const all = readJson<CertificateRecord[]>(CERTIFICATES_KEY, []);
  return all
    .filter((c) => c.userId === uid)
    .sort((a, b) => getLocalSec(b.issuedAt) - getLocalSec(a.issuedAt));
}

export function upsertLocalLeaderboardEntry(entry: Omit<LeaderboardEntry, 'updatedAt'>): void {
  const all = readJson<LeaderboardEntry[]>(LEADERBOARD_KEY, []);
  const next: LeaderboardEntry = { ...entry, updatedAt: nowTimestamp() };
  const filtered = all.filter((e) => e.uid !== entry.uid);
  writeJson(LEADERBOARD_KEY, [next, ...filtered].slice(0, 50));
}

export function deleteLocalLeaderboardEntry(uid: string): void {
  const all = readJson<LeaderboardEntry[]>(LEADERBOARD_KEY, []);
  writeJson(
    LEADERBOARD_KEY,
    all.filter((e) => e.uid !== uid)
  );
}

export function listLocalLeaderboardEntries(): LeaderboardEntry[] {
  const all = readJson<LeaderboardEntry[]>(LEADERBOARD_KEY, []);
  return [...all].sort((a, b) => b.xp - a.xp);
}
