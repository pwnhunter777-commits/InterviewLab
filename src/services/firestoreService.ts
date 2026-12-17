import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  CareerRoadmap,
  CertificateRecord,
  CoachSession,
  CodingSubmission,
  DifficultyLevel,
  DifficultyTier,
  ExperienceLevel,
  InterviewCategory,
  InterviewMode,
  InterviewQuestion,
  InterviewSession,
  InterviewerPersonality,
  LeaderboardEntry,
  ResumeAtsAnalysis,
  ResumeSummary,
  RoadmapWeek,
  SessionResponse,
  StarBreakdown,
  UserPreferences,
  UserProfile,
} from '../types/interview';
import {
  completeLocalSession,
  createLocalCategory,
  createLocalSession,
  deleteLocalCareerRoadmap,
  deleteLocalCategory,
  deleteLocalLeaderboardEntry,
  deleteLocalQuestion,
  deleteLocalResumeAtsAnalysis,
  deleteLocalSession,
  getLocalUserProfile,
  listLocalCareerRoadmaps,
  listLocalCategories,
  listLocalCertificates,
  listLocalCoachSessions,
  listLocalCodingSubmissions,
  listLocalLeaderboardEntries,
  listLocalQuestions,
  listLocalResumeAtsAnalyses,
  listLocalSessionResponses,
  listLocalSessions,
  saveLocalCareerRoadmap,
  saveLocalCertificate,
  saveLocalCoachSession,
  saveLocalCodingSubmission,
  saveLocalQuestion,
  saveLocalResumeAtsAnalysis,
  saveLocalSessionResponse,
  saveLocalUserEngagement,
  saveLocalUserProfile,
  updateLocalCareerRoadmap,
  upsertLocalLeaderboardEntry,
} from './localWorkspaceService';

function isLocalId(id?: string): boolean {
  return Boolean(id && id.startsWith('local_'));
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

function sanitizeFirestoreId(raw: string | undefined, fallback: string): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 128);
  return cleaned.length > 0 ? cleaned : fallback;
}

async function commitDeleteRefsInChunks(
  refs: Array<ReturnType<typeof doc>>
): Promise<void> {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < refs.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    for (const ref of refs.slice(i, i + CHUNK_SIZE)) {
      batch.delete(ref);
    }
    await batch.commit();
  }
}

function sanitizeRoadmapWeeks(weeks: RoadmapWeek[]): RoadmapWeek[] {
  return (Array.isArray(weeks) ? weeks : []).slice(0, 16).map((w, idx) => ({
    weekNumber: clampInt(w.weekNumber ?? idx + 1, 1, 16, idx + 1),
    title: String(w.title || `Week ${idx + 1}`).slice(0, 120),
    focusSkills: cleanList(w.focusSkills, 8, 60),
    tasks: cleanList(w.tasks, 8, 220),
    projectTask: String(w.projectTask || '').slice(0, 300),
    interviewTask: String(w.interviewTask || '').slice(0, 300),
    completedTasks: cleanList(w.completedTasks, 10, 220),
  }));
}

function cleanList(arr: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .map((x) => x.trim().slice(0, maxLen))
    .slice(0, maxItems);
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizePreferences(pref?: UserPreferences | null): UserPreferences | undefined {
  if (!pref || typeof pref !== 'object') return undefined;
  const out: UserPreferences = {};
  if (pref.theme === 'dark' || pref.theme === 'light') {
    out.theme = pref.theme;
  }
  if (
    pref.defaultPersonality &&
    ['hr', 'technical', 'friendly', 'strict', 'senior_manager'].includes(pref.defaultPersonality)
  ) {
    out.defaultPersonality = pref.defaultPersonality;
  }
  if (
    pref.defaultDifficultyTier &&
    ['Beginner', 'Intermediate', 'Advanced'].includes(pref.defaultDifficultyTier)
  ) {
    out.defaultDifficultyTier = pref.defaultDifficultyTier;
  }
  if (pref.defaultDurationMin !== undefined) {
    out.defaultDurationMin = clampInt(pref.defaultDurationMin, 5, 60, 15);
  }
  if (typeof pref.notificationsEnabled === 'boolean') {
    out.notificationsEnabled = pref.notificationsEnabled;
  }
  if (typeof pref.leaderboardOptIn === 'boolean') {
    out.leaderboardOptIn = pref.leaderboardOptIn;
  }
  return out;
}

function sanitizeStar(star?: StarBreakdown | null): StarBreakdown | null {
  if (!star || typeof star !== 'object') return null;
  const fix = (item?: { met?: unknown; note?: unknown }) => ({
    met: Boolean(item?.met),
    note: String(item?.note || '').slice(0, 300),
  });
  return {
    situation: fix(star.situation),
    task: fix(star.task),
    action: fix(star.action),
    result: fix(star.result),
  };
}

export function sanitizeResumeSummary(
  raw: ResumeSummary | null | undefined
): ResumeSummary | null {
  if (!raw) return null;
  return {
    fileName: (raw.fileName || 'resume.pdf').slice(0, 120),
    parsedAt: (raw.parsedAt || new Date().toISOString()).slice(0, 60),
    ...(raw.targetRoleEvaluated
      ? { targetRoleEvaluated: raw.targetRoleEvaluated.slice(0, 100) }
      : {}),
    skills: cleanList(raw.skills, 25, 50),
    missingSkills: cleanList(raw.missingSkills, 15, 50),
    projects: Array.isArray(raw.projects)
      ? raw.projects.slice(0, 6).map((p) => ({
          name: String(p?.name || 'Project').slice(0, 100),
          techStack: cleanList(p?.techStack, 10, 40),
          summary: String(p?.summary || '').slice(0, 300),
        }))
      : [],
    education: String(raw.education || '').slice(0, 400),
    experience: String(raw.experience || '').slice(0, 600),
    strengths: cleanList(raw.strengths, 6, 160),
    weaknesses: cleanList(raw.weaknesses, 6, 160),
    roleCompatibility:
      raw.roleCompatibility && typeof raw.roleCompatibility === 'object'
        ? {
            score: clampInt(raw.roleCompatibility.score, 0, 100, 0),
            summary: String(raw.roleCompatibility.summary || '').slice(0, 300),
          }
        : null,
    suggestedFocusAreas: cleanList(raw.suggestedFocusAreas, 8, 80),
    improvementSuggestions: cleanList(raw.improvementSuggestions, 6, 200),
  };
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  if (isLocalId(uid)) {
    return getLocalUserProfile(uid);
  }
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUserProfile(params: {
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
}): Promise<UserProfile> {
  const sanitizedResume =
    params.resumeSummary !== undefined ? sanitizeResumeSummary(params.resumeSummary) : undefined;
  const cleanPref = sanitizePreferences(params.preferences);
  const cleanSkills =
    params.skills !== undefined ? cleanList(params.skills, 25, 50) : undefined;

  if (isLocalId(params.uid)) {
    return saveLocalUserProfile({
      ...params,
      ...(cleanSkills !== undefined ? { skills: cleanSkills } : {}),
      ...(cleanPref !== undefined ? { preferences: cleanPref } : {}),
      resumeSummary: sanitizedResume,
    });
  }
  const path = `users/${params.uid}`;
  const docRef = doc(db, 'users', params.uid);
  const cleanName = params.displayName.trim().slice(0, 100) || 'Candidate';
  const cleanRole = params.targetRole.trim().slice(0, 100) || 'Software Engineer';
  const cleanEmail = (params.email.trim() || 'user@interviewlab.app').slice(0, 160);
  const boundedTargetScore =
    params.targetScore !== undefined ? clampInt(params.targetScore, 0, 100, 75) : undefined;

  try {
    if (params.isNew) {
      await setDoc(docRef, {
        uid: params.uid,
        displayName: cleanName,
        email: cleanEmail.length >= 3 ? cleanEmail : 'user@interviewlab.app',
        targetRole: cleanRole,
        experienceLevel: params.experienceLevel,
        preferredLanguage: params.preferredLanguage === 'ta' ? 'ta' : 'en',
        targetScore: boundedTargetScore ?? 75,
        education: (params.education || '').slice(0, 200),
        skills: cleanSkills ?? [],
        avatarUrl: (params.avatarUrl || '').slice(0, 300),
        xp: 0,
        level: 1,
        weeklyGoalSessions:
          params.weeklyGoalSessions !== undefined
            ? clampInt(params.weeklyGoalSessions, 1, 30, 5)
            : 5,
        preferences: cleanPref ?? { theme: 'dark', notificationsEnabled: true, leaderboardOptIn: false },
        currentStreakDays: 0,
        longestStreakDays: 0,
        lastPracticeDate: '',
        badges: [] as string[],
        ...(sanitizedResume !== undefined ? { resumeSummary: sanitizedResume } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        displayName: cleanName,
        email: cleanEmail.length >= 3 ? cleanEmail : 'user@interviewlab.app',
        targetRole: cleanRole,
        experienceLevel: params.experienceLevel,
        ...(params.preferredLanguage !== undefined
          ? { preferredLanguage: params.preferredLanguage === 'ta' ? 'ta' : 'en' }
          : {}),
        ...(boundedTargetScore !== undefined ? { targetScore: boundedTargetScore } : {}),
        ...(params.education !== undefined ? { education: params.education.slice(0, 200) } : {}),
        ...(cleanSkills !== undefined ? { skills: cleanSkills } : {}),
        ...(params.avatarUrl !== undefined ? { avatarUrl: params.avatarUrl.slice(0, 300) } : {}),
        ...(params.weeklyGoalSessions !== undefined
          ? { weeklyGoalSessions: clampInt(params.weeklyGoalSessions, 1, 30, 5) }
          : {}),
        ...(cleanPref !== undefined ? { preferences: cleanPref } : {}),
        ...(sanitizedResume !== undefined ? { resumeSummary: sanitizedResume } : {}),
        updatedAt: serverTimestamp(),
      });
    }
    const updated = await getDoc(docRef);
    return updated.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, params.isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function saveUserEngagement(
  uid: string,
  engagement: {
    currentStreakDays: number;
    longestStreakDays: number;
    lastPracticeDate: string;
    badges: string[];
    xp?: number;
    level?: number;
  }
): Promise<UserProfile | null> {
  if (isLocalId(uid)) {
    return saveLocalUserEngagement(uid, engagement);
  }
  const path = `users/${uid}`;
  const docRef = doc(db, 'users', uid);
  try {
    await updateDoc(docRef, {
      currentStreakDays: clampInt(engagement.currentStreakDays, 0, 3650, 0),
      longestStreakDays: clampInt(engagement.longestStreakDays, 0, 3650, 0),
      lastPracticeDate: engagement.lastPracticeDate.slice(0, 20),
      badges: cleanList(engagement.badges, 16, 48),
      ...(engagement.xp !== undefined ? { xp: clampInt(engagement.xp, 0, 1_000_000, 0) } : {}),
      ...(engagement.level !== undefined ? { level: clampInt(engagement.level, 1, 100, 1) } : {}),
      updatedAt: serverTimestamp(),
    });
    const updated = await getDoc(docRef);
    return updated.exists() ? (updated.data() as UserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveUserResumeSummary(
  uid: string,
  resumeSummary: UserProfile['resumeSummary']
): Promise<UserProfile | null> {
  const sanitized = sanitizeResumeSummary(resumeSummary);
  if (isLocalId(uid)) {
    const existing = getLocalUserProfile(uid);
    if (!existing) return null;
    return saveLocalUserProfile({
      uid,
      displayName: existing.displayName,
      email: existing.email,
      targetRole: existing.targetRole,
      experienceLevel: existing.experienceLevel,
      isNew: false,
      resumeSummary: sanitized,
    });
  }
  const path = `users/${uid}`;
  const docRef = doc(db, 'users', uid);
  try {
    await updateDoc(docRef, {
      resumeSummary: sanitized,
      updatedAt: serverTimestamp(),
    });
    const updated = await getDoc(docRef);
    return updated.exists() ? (updated.data() as UserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listCustomCategories(uid: string): Promise<InterviewCategory[]> {
  if (isLocalId(uid)) {
    return listLocalCategories(uid);
  }
  const path = 'categories';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<InterviewCategory, 'id'>),
      isBuiltIn: false,
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createCustomCategory(params: {
  ownerId: string;
  name: string;
  description: string;
  difficultyFocus: string;
  defaultTimePerQuestionSec: number;
}): Promise<InterviewCategory> {
  if (isLocalId(params.ownerId)) {
    return createLocalCategory(params);
  }
  const id = makeSafeId('cat');
  const path = `categories/${id}`;
  try {
    const payload = {
      ownerId: params.ownerId,
      name: params.name.trim().slice(0, 80),
      description: params.description.trim().slice(0, 400),
      difficultyFocus: params.difficultyFocus.trim().slice(0, 60) || 'Mixed',
      defaultTimePerQuestionSec: clampInt(params.defaultTimePerQuestionSec, 30, 600, 90),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'categories', id), payload);
    return {
      id,
      ...payload,
      isBuiltIn: false,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCustomCategory(categoryId: string, uid?: string): Promise<void> {
  if (isLocalId(categoryId)) {
    deleteLocalCategory(categoryId);
    return;
  }
  const path = `categories/${categoryId}`;
  try {
    const refsToDelete: Array<ReturnType<typeof doc>> = [];
    if (uid) {
      const q = query(collection(db, 'questions'), where('ownerId', '==', uid), limit(500));
      const snap = await getDocs(q);
      snap.docs.forEach((d) => {
        if ((d.data() as { categoryId?: string }).categoryId === categoryId) {
          refsToDelete.push(d.ref);
        }
      });
    }
    refsToDelete.push(doc(db, 'categories', categoryId));
    await commitDeleteRefsInChunks(refsToDelete);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listCustomQuestions(uid: string): Promise<InterviewQuestion[]> {
  if (isLocalId(uid)) {
    return listLocalQuestions(uid);
  }
  const path = 'questions';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<InterviewQuestion, 'id'>),
      isBuiltIn: false,
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveCustomQuestion(params: {
  id?: string;
  ownerId: string;
  categoryId: string;
  prompt: string;
  difficulty: DifficultyLevel;
  expectedKeywords: string[];
  idealAnswerGuide: string;
}): Promise<InterviewQuestion> {
  if (isLocalId(params.ownerId) || isLocalId(params.id)) {
    return saveLocalQuestion(params);
  }
  const isEdit = Boolean(params.id);
  const id = params.id || makeSafeId('q');
  const safeCategoryId = sanitizeFirestoreId(params.categoryId, 'cat_custom');
  const path = `questions/${id}`;
  const cleanKeywords = cleanList(params.expectedKeywords, 12, 60);

  try {
    if (isEdit) {
      await updateDoc(doc(db, 'questions', id), {
        categoryId: safeCategoryId,
        prompt: params.prompt.trim().slice(0, 600),
        difficulty: params.difficulty,
        expectedKeywords: cleanKeywords,
        idealAnswerGuide: params.idealAnswerGuide.trim().slice(0, 1500),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'questions', id), {
        ownerId: params.ownerId,
        categoryId: safeCategoryId,
        prompt: params.prompt.trim().slice(0, 600),
        difficulty: params.difficulty,
        expectedKeywords: cleanKeywords,
        idealAnswerGuide: params.idealAnswerGuide.trim().slice(0, 1500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id,
      ownerId: params.ownerId,
      categoryId: safeCategoryId,
      prompt: params.prompt.trim().slice(0, 600),
      difficulty: params.difficulty,
      expectedKeywords: cleanKeywords,
      idealAnswerGuide: params.idealAnswerGuide.trim().slice(0, 1500),
      isBuiltIn: false,
    };
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCustomQuestion(questionId: string): Promise<void> {
  if (isLocalId(questionId)) {
    deleteLocalQuestion(questionId);
    return;
  }
  const path = `questions/${questionId}`;
  try {
    await deleteDoc(doc(db, 'questions', questionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createInterviewSession(params: {
  userId: string;
  mode: InterviewMode;
  categoryId: string;
  categoryName: string;
  questionCount: number;
  language?: UserProfile['preferredLanguage'];
  rolePackId?: string;
  personality?: InterviewerPersonality;
  difficultyTier?: DifficultyTier;
  targetDurationMin?: number;
  companyStyleId?: string;
  companyStyleName?: string;
}): Promise<InterviewSession> {
  const safeQuestionCount = clampInt(params.questionCount, 1, 20, 1);
  if (isLocalId(params.userId)) {
    return createLocalSession({
      ...params,
      questionCount: safeQuestionCount,
    });
  }
  const id = makeSafeId('sess');
  const path = `sessions/${id}`;
  try {
    const payload = {
      userId: params.userId,
      mode: params.mode,
      categoryId: params.categoryId,
      categoryName: params.categoryName.slice(0, 80) || 'General',
      status: 'in_progress' as const,
      questionCount: safeQuestionCount,
      overallScore: 0,
      relevanceScore: 0,
      clarityScore: 0,
      keywordCoverageScore: 0,
      avgWpm: 0,
      totalDurationSec: 0,
      summaryFeedback: '',
      topStrengths: [] as string[],
      topImprovements: [] as string[],
      language: (params.language === 'ta' ? 'ta' : 'en') as 'en' | 'ta',
      rolePackId: (params.rolePackId || '').slice(0, 64),
      ...(params.personality ? { personality: params.personality } : {}),
      ...(params.difficultyTier ? { difficultyTier: params.difficultyTier } : {}),
      ...(params.targetDurationMin !== undefined
        ? { targetDurationMin: clampInt(params.targetDurationMin, 5, 60, 15) }
        : {}),
      ...(params.companyStyleId ? { companyStyleId: params.companyStyleId.slice(0, 64) } : {}),
      ...(params.companyStyleName ? { companyStyleName: params.companyStyleName.slice(0, 80) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'sessions', id), payload);
    return {
      id,
      ...payload,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveSessionResponse(
  response: Omit<SessionResponse, 'id' | 'createdAt'>
): Promise<SessionResponse> {
  if (isLocalId(response.userId) || isLocalId(response.sessionId)) {
    return saveLocalSessionResponse(response);
  }
  const responseId = makeSafeId('resp');
  const path = `sessions/${response.sessionId}/responses/${responseId}`;
  try {
    const safeRatio = (val: unknown) => {
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(-1, Math.min(100, n)) : -1;
    };
    const safeQuestionId = sanitizeFirestoreId(response.questionId, 'q_custom');
    const safeParentId = response.parentQuestionId
      ? sanitizeFirestoreId(response.parentQuestionId, '')
      : '';
    const payload = {
      userId: response.userId,
      sessionId: response.sessionId,
      questionId: safeQuestionId,
      questionPrompt: response.questionPrompt.slice(0, 600),
      transcript: response.transcript.slice(0, 8000),
      transcriptSource: response.transcriptSource,
      speakingDurationSec: clampNum(response.speakingDurationSec, 0, 1800, 0),
      wordCount: clampInt(response.wordCount, 0, 5000, 0),
      wpm: clampNum(response.wpm, 0, 400, 0),
      pauseCount: clampInt(response.pauseCount, 0, 500, 0),
      avgSilenceRatio: clampNum(response.avgSilenceRatio, 0, 100, 0),
      voiceClarityLabel: response.voiceClarityLabel,
      voiceClarityDb: clampNum(response.voiceClarityDb, -120, 20, -100),
      eyeContactRatio: safeRatio(response.eyeContactRatio),
      eyeContactStatus: response.eyeContactStatus.slice(0, 80) || 'Unavailable',
      facePresenceRatio: safeRatio(response.facePresenceRatio),
      relevanceScore: clampNum(response.relevanceScore, 0, 100, 0),
      keywordScore: clampNum(response.keywordScore, 0, 100, 0),
      communicationScore: clampNum(response.communicationScore, 0, 100, 0),
      overallQuestionScore: clampNum(response.overallQuestionScore, 0, 100, 0),
      ...(response.grammarScore !== undefined
        ? { grammarScore: clampNum(response.grammarScore, 0, 100, 0) }
        : {}),
      ...(response.vocabularyScore !== undefined
        ? { vocabularyScore: clampNum(response.vocabularyScore, 0, 100, 0) }
        : {}),
      ...(response.confidenceScore !== undefined
        ? { confidenceScore: clampNum(response.confidenceScore, 0, 100, 0) }
        : {}),
      ...(response.structureScore !== undefined
        ? { structureScore: clampNum(response.structureScore, 0, 100, 0) }
        : {}),
      ...(response.answerQualityScore !== undefined
        ? { answerQualityScore: clampNum(response.answerQualityScore, 0, 100, 0) }
        : {}),
      matchedKeywords: response.matchedKeywords.slice(0, 15),
      missingKeywords: response.missingKeywords.slice(0, 15),
      aiFeedback: response.aiFeedback.slice(0, 2500),
      technicalFeedback: (response.technicalFeedback || '').slice(0, 1200),
      communicationFeedback: (response.communicationFeedback || '').slice(0, 1200),
      strengths: response.strengths.slice(0, 6),
      improvements: response.improvements.slice(0, 6),
      measurementNotes: response.measurementNotes.slice(0, 600),
      recordingRef: response.recordingRef.slice(0, 300),
      isFollowUp: Boolean(response.isFollowUp),
      parentQuestionId: safeParentId,
      fillerCount: clampInt(response.fillerCount, 0, 2000, 0),
      fillerRatePer100: clampNum(response.fillerRatePer100, 0, 100, 0),
      modelAnswer: (response.modelAnswer || '').slice(0, 1800),
      improvedAnswer: (response.improvedAnswer || '').slice(0, 2000),
      star: sanitizeStar(response.star),
      codeLanguage: (response.codeLanguage || '').slice(0, 30),
      submittedCode: (response.submittedCode || '').slice(0, 12000),
      codeReviewNote: (response.codeReviewNote || '').slice(0, 1500),
      mistakesExplanation: (response.mistakesExplanation || '').slice(0, 1200),
      betterSolution: (response.betterSolution || '').slice(0, 1500),
      betterSolutionCode: (response.betterSolutionCode || '').slice(0, 6000),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'sessions', response.sessionId, 'responses', responseId), payload);
    return {
      id: responseId,
      ...payload,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function completeInterviewSession(params: {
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
}): Promise<void> {
  const safeCount = clampInt(params.questionCount, 1, 20, 1);
  if (isLocalId(params.sessionId)) {
    completeLocalSession({
      ...params,
      questionCount: safeCount,
    });
    return;
  }
  const path = `sessions/${params.sessionId}`;
  try {
    await updateDoc(doc(db, 'sessions', params.sessionId), {
      status: 'completed',
      questionCount: safeCount,
      overallScore: clampInt(params.overallScore, 0, 100, 0),
      relevanceScore: clampInt(params.relevanceScore, 0, 100, 0),
      clarityScore: clampInt(params.clarityScore, 0, 100, 0),
      keywordCoverageScore: clampInt(params.keywordCoverageScore, 0, 100, 0),
      avgWpm: clampInt(params.avgWpm, 0, 400, 0),
      totalDurationSec: clampInt(params.totalDurationSec, 0, 7200, 0),
      summaryFeedback: params.summaryFeedback.slice(0, 2000),
      topStrengths: cleanList(params.topStrengths, 6, 220),
      topImprovements: cleanList(params.topImprovements, 6, 220),
      totalFillerCount: clampInt(params.totalFillerCount ?? 0, 0, 5000, 0),
      avgFillerRatePer100: clampNum(params.avgFillerRatePer100 ?? 0, 0, 100, 0),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listUserSessions(uid: string): Promise<InterviewSession[]> {
  if (isLocalId(uid)) {
    return listLocalSessions(uid);
  }
  const path = 'sessions';
  try {
    const qSimple = query(collection(db, path), where('userId', '==', uid), limit(100));
    const snap = await getDocs(qSimple);
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<InterviewSession, 'id'>),
    }));
    return list.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listSessionResponses(
  sessionId: string,
  uid: string
): Promise<SessionResponse[]> {
  if (isLocalId(uid) || isLocalId(sessionId)) {
    return listLocalSessionResponses(sessionId, uid);
  }
  const path = `sessions/${sessionId}/responses`;
  try {
    const q = query(
      collection(db, 'sessions', sessionId, 'responses'),
      where('userId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SessionResponse, 'id'>),
    }));
    return rows.sort((a, b) => getMillis(a.createdAt) - getMillis(b.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteInterviewSession(sessionId: string, uid: string): Promise<void> {
  if (isLocalId(uid) || isLocalId(sessionId)) {
    deleteLocalSession(sessionId, uid);
    return;
  }
  const path = `sessions/${sessionId}`;
  try {
    const responses = await listSessionResponses(sessionId, uid);
    const refsToDelete = responses
      .filter((r) => Boolean(r.id))
      .map((r) => doc(db, 'sessions', sessionId, 'responses', r.id as string));
    refsToDelete.push(doc(db, 'sessions', sessionId));
    await commitDeleteRefsInChunks(refsToDelete);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveResumeAtsAnalysis(
  item: Omit<ResumeAtsAnalysis, 'id' | 'createdAt'>
): Promise<ResumeAtsAnalysis> {
  if (isLocalId(item.userId)) {
    return saveLocalResumeAtsAnalysis(item);
  }
  const id = makeSafeId('ats');
  const path = `resumeAnalyses/${id}`;
  try {
    const payload = {
      userId: item.userId,
      fileName: (item.fileName || 'resume.pdf').slice(0, 120),
      fileType: item.fileType,
      targetRole: (item.targetRole || 'Software Engineer').slice(0, 100),
      ...(item.jobDescriptionSnippet
        ? { jobDescriptionSnippet: item.jobDescriptionSnippet.slice(0, 450) }
        : {}),
      atsScore: clampInt(item.atsScore, 0, 100, 0),
      roleMatchScore: clampInt(item.roleMatchScore, 0, 100, 0),
      matchedKeywords: cleanList(item.matchedKeywords, 20, 60),
      missingKeywords: cleanList(item.missingKeywords, 20, 60),
      formattingIssues: cleanList(item.formattingIssues, 8, 220),
      skills: cleanList(item.skills, 25, 50),
      education: String(item.education || '').slice(0, 400),
      experience: String(item.experience || '').slice(0, 600),
      projects: Array.isArray(item.projects)
        ? item.projects.slice(0, 6).map((p) => ({
            name: String(p?.name || 'Project').slice(0, 100),
            techStack: cleanList(p?.techStack, 10, 40),
            summary: String(p?.summary || '').slice(0, 300),
          }))
        : [],
      strengths: cleanList(item.strengths, 6, 200),
      weaknesses: cleanList(item.weaknesses, 6, 200),
      improvedSummary: String(item.improvedSummary || '').slice(0, 1200),
      suggestions: cleanList(item.suggestions, 8, 220),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'resumeAnalyses', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listResumeAtsAnalyses(uid: string): Promise<ResumeAtsAnalysis[]> {
  if (isLocalId(uid)) {
    return listLocalResumeAtsAnalyses(uid);
  }
  const path = 'resumeAnalyses';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ResumeAtsAnalysis, 'id'>) }))
      .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteResumeAtsAnalysis(id: string, uid?: string): Promise<void> {
  if (isLocalId(id) || isLocalId(uid)) {
    deleteLocalResumeAtsAnalysis(id);
    return;
  }
  const path = `resumeAnalyses/${id}`;
  try {
    await deleteDoc(doc(db, 'resumeAnalyses', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveCareerRoadmap(
  item: Omit<CareerRoadmap, 'id' | 'createdAt' | 'updatedAt'>
): Promise<CareerRoadmap> {
  if (isLocalId(item.userId)) {
    return saveLocalCareerRoadmap(item);
  }
  const id = makeSafeId('road');
  const path = `careerRoadmaps/${id}`;
  try {
    const weeks = sanitizeRoadmapWeeks(item.weeks);
    if (weeks.length === 0) {
      throw new Error('Roadmap must contain at least 1 weekly milestone.');
    }
    const payload = {
      userId: item.userId,
      targetRole: (item.targetRole || 'Software Engineer').slice(0, 100),
      currentEducation: String(item.currentEducation || '').slice(0, 200),
      currentSkills: cleanList(item.currentSkills, 20, 50),
      experienceLevel: item.experienceLevel,
      careerInterests: String(item.careerInterests || '').slice(0, 400),
      durationWeeks: clampInt(item.durationWeeks, 2, 16, Math.max(2, weeks.length)),
      overview: String(item.overview || '').slice(0, 1000),
      recommendedProjects: cleanList(item.recommendedProjects, 5, 220),
      weeks,
      progressPercent: clampNum(item.progressPercent, 0, 100, 0),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'careerRoadmaps', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCareerRoadmapProgress(
  roadmapId: string,
  weeks: RoadmapWeek[],
  progressPercent: number,
  uid?: string
): Promise<void> {
  if (isLocalId(roadmapId) || isLocalId(uid)) {
    updateLocalCareerRoadmap(roadmapId, weeks, progressPercent);
    return;
  }
  const path = `careerRoadmaps/${roadmapId}`;
  try {
    const cleanWeeks = sanitizeRoadmapWeeks(weeks);
    if (cleanWeeks.length === 0) {
      throw new Error('Roadmap cannot have zero weeks.');
    }
    await updateDoc(doc(db, 'careerRoadmaps', roadmapId), {
      weeks: cleanWeeks,
      progressPercent: clampNum(progressPercent, 0, 100, 0),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listCareerRoadmaps(uid: string): Promise<CareerRoadmap[]> {
  if (isLocalId(uid)) {
    return listLocalCareerRoadmaps(uid);
  }
  const path = 'careerRoadmaps';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CareerRoadmap, 'id'>) }))
      .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteCareerRoadmap(id: string, uid?: string): Promise<void> {
  if (isLocalId(id) || isLocalId(uid)) {
    deleteLocalCareerRoadmap(id);
    return;
  }
  const path = `careerRoadmaps/${id}`;
  try {
    await deleteDoc(doc(db, 'careerRoadmaps', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveCodingSubmission(
  item: Omit<CodingSubmission, 'id' | 'createdAt'>
): Promise<CodingSubmission> {
  if (isLocalId(item.userId)) {
    return saveLocalCodingSubmission(item);
  }
  const id = makeSafeId('code');
  const path = `codingSubmissions/${id}`;
  try {
    const payload = {
      userId: item.userId,
      questionId: sanitizeFirestoreId(item.questionId, 'q_coding'),
      questionTitle: item.questionTitle.slice(0, 120),
      questionPrompt: item.questionPrompt.slice(0, 1000),
      language: item.language,
      code: item.code.slice(0, 12000),
      executionMode: item.executionMode,
      passedCount: clampInt(item.passedCount, 0, 50, 0),
      totalCount: clampInt(item.totalCount, 0, 50, 0),
      ...(item.runtimeMs !== undefined
        ? { runtimeMs: clampNum(item.runtimeMs, 0, 60000, 0) }
        : {}),
      ...(item.memoryKb !== undefined
        ? { memoryKb: clampNum(item.memoryKb, 0, 1000000, 0) }
        : {}),
      score: clampInt(item.score, 0, 100, 0),
      timeComplexity: String(item.timeComplexity || 'Unknown').slice(0, 120),
      spaceComplexity: String(item.spaceComplexity || 'Unknown').slice(0, 120),
      aiFeedback: String(item.aiFeedback || '').slice(0, 2400),
      ...(item.betterSolutionCode
        ? { betterSolutionCode: item.betterSolutionCode.slice(0, 6000) }
        : {}),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'codingSubmissions', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listCodingSubmissions(uid: string): Promise<CodingSubmission[]> {
  if (isLocalId(uid)) {
    return listLocalCodingSubmissions(uid);
  }
  const path = 'codingSubmissions';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CodingSubmission, 'id'>) }))
      .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveCoachSession(
  item: Omit<CoachSession, 'id' | 'createdAt'>
): Promise<CoachSession> {
  if (isLocalId(item.userId)) {
    return saveLocalCoachSession(item);
  }
  const id = makeSafeId('coach');
  const path = `coachSessions/${id}`;
  try {
    const cleanStar = sanitizeStar(item.starBreakdown);
    const payload = {
      userId: item.userId,
      questionPrompt: item.questionPrompt.slice(0, 800),
      draftAnswer: item.draftAnswer.slice(0, 6000),
      useStar: Boolean(item.useStar),
      language: (item.language === 'ta' ? 'ta' : 'en') as 'en' | 'ta',
      qualityScore: clampInt(item.qualityScore, 0, 100, 0),
      grammarFixes: cleanList(item.grammarFixes, 5, 220),
      missingPoints: cleanList(item.missingPoints, 5, 220),
      rewrittenAnswer: item.rewrittenAnswer.slice(0, 2400),
      whyStronger: item.whyStronger.slice(0, 1000),
      ...(cleanStar ? { starBreakdown: cleanStar } : {}),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'coachSessions', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listCoachSessions(uid: string): Promise<CoachSession[]> {
  if (isLocalId(uid)) {
    return listLocalCoachSessions(uid);
  }
  const path = 'coachSessions';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CoachSession, 'id'>) }))
      .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function issueCertificate(
  item: Omit<CertificateRecord, 'issuedAt'>
): Promise<CertificateRecord> {
  if (isLocalId(item.userId)) {
    return saveLocalCertificate(item);
  }
  const id = item.id.slice(0, 128);
  const path = `certificates/${id}`;
  try {
    const existingSnap = await getDoc(doc(db, 'certificates', id));
    if (existingSnap.exists()) {
      return { id: existingSnap.id, ...(existingSnap.data() as Omit<CertificateRecord, 'id'>) };
    }
    const payload = {
      userId: item.userId,
      studentName: item.studentName.trim().slice(0, 100) || 'Candidate',
      programName: item.programName.trim().slice(0, 140),
      score: clampInt(item.score, 0, 100, 0),
      completionDate: item.completionDate.slice(0, 30),
      milestoneKey: item.milestoneKey.slice(0, 64),
      issuedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'certificates', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listCertificates(uid: string): Promise<CertificateRecord[]> {
  if (isLocalId(uid)) {
    return listLocalCertificates(uid);
  }
  const path = 'certificates';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CertificateRecord, 'id'>) }))
      .sort((a, b) => getMillis(b.issuedAt) - getMillis(a.issuedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertLeaderboardEntry(
  entry: Omit<LeaderboardEntry, 'updatedAt'>
): Promise<void> {
  if (isLocalId(entry.uid)) {
    upsertLocalLeaderboardEntry(entry);
    return;
  }
  const path = `leaderboardEntries/${entry.uid}`;
  try {
    await setDoc(doc(db, 'leaderboardEntries', entry.uid), {
      uid: entry.uid,
      displayName: (entry.displayName.trim() || 'Candidate').slice(0, 60),
      targetRole: (entry.targetRole.trim() || 'Software Engineer').slice(0, 80),
      xp: clampInt(entry.xp, 0, 1_000_000, 0),
      level: clampInt(entry.level, 1, 100, 1),
      readinessScore: clampInt(entry.readinessScore, 0, 100, 0),
      streakDays: clampInt(entry.streakDays, 0, 3650, 0),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteLeaderboardEntry(uid: string): Promise<void> {
  if (isLocalId(uid)) {
    deleteLocalLeaderboardEntry(uid);
    return;
  }
  const path = `leaderboardEntries/${uid}`;
  try {
    await deleteDoc(doc(db, 'leaderboardEntries', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listLeaderboardEntries(uid: string): Promise<LeaderboardEntry[]> {
  if (isLocalId(uid)) {
    return listLocalLeaderboardEntries();
  }
  const path = 'leaderboardEntries';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('xp', 'desc'), limit(25)));
    return snap.docs
      .map((d) => d.data() as LeaderboardEntry)
      .sort((a, b) => b.xp - a.xp)
      .slice(0, 25);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function getMillis(ts: unknown): number {
  if (!ts) return 0;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

export function formatFirestoreDate(ts: unknown): string {
  const ms = getMillis(ts);
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
