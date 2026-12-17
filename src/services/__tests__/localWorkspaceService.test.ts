import { beforeEach, describe, expect, it } from 'vitest';
import {
  completeLocalSession,
  createLocalCategory,
  createLocalSession,
  deleteLocalCategory,
  deleteLocalQuestion,
  deleteLocalSession,
  getLocalUserProfile,
  listLocalCategories,
  listLocalQuestions,
  listLocalSessionResponses,
  listLocalSessions,
  saveLocalQuestion,
  saveLocalSessionResponse,
  saveLocalUserProfile,
  setActiveLocalSession,
} from '../localWorkspaceService';

function setupMockWindow() {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
  (globalThis as unknown as { window: { localStorage: typeof mockLocalStorage } }).window = {
    localStorage: mockLocalStorage,
  };
}

describe('src/services/localWorkspaceService', () => {
  beforeEach(() => {
    setupMockWindow();
  });

  it('creates local user session and saves/loads profile', () => {
    const sess = setActiveLocalSession('Arjun Kumar');
    expect(sess.uid.startsWith('local_')).toBe(true);

    const saved = saveLocalUserProfile({
      uid: sess.uid,
      displayName: 'Arjun Kumar',
      email: 'local@interviewlab.app',
      targetRole: 'Python Developer',
      experienceLevel: 'Fresher',
      isNew: true,
    });
    expect(saved.targetRole).toBe('Python Developer');
    expect(getLocalUserProfile(sess.uid)?.displayName).toBe('Arjun Kumar');
  });

  it('supports CRUD on local categories and questions', () => {
    const uid = 'local_test_user';
    const cat = createLocalCategory({
      ownerId: uid,
      name: 'Cloud Basics',
      description: 'AWS and Docker fundamentals',
      difficultyFocus: 'Easy',
      defaultTimePerQuestionSec: 90,
    });
    expect(listLocalCategories(uid)).toHaveLength(1);

    const q = saveLocalQuestion({
      ownerId: uid,
      categoryId: cat.id,
      prompt: 'What is a container image?',
      difficulty: 'Easy',
      expectedKeywords: ['layers', 'immutable'],
      idealAnswerGuide: 'A read-only template used to run containers.',
    });
    expect(listLocalQuestions(uid)).toHaveLength(1);

    deleteLocalQuestion(q.id);
    expect(listLocalQuestions(uid)).toHaveLength(0);

    deleteLocalCategory(cat.id);
    expect(listLocalCategories(uid)).toHaveLength(0);
  });

  it('creates, completes, lists, and deletes local sessions and responses', () => {
    const uid = 'local_test_user';
    const s = createLocalSession({
      userId: uid,
      mode: 'demo',
      categoryId: 'cat_swe_python',
      categoryName: 'Python & Backend Engineering',
      questionCount: 2,
    });

    saveLocalSessionResponse({
      userId: uid,
      sessionId: s.id,
      questionId: 'q_py_1',
      questionPrompt: 'List vs tuple',
      transcript: 'Lists are mutable',
      transcriptSource: 'manual_text',
      speakingDurationSec: 0,
      wordCount: 3,
      wpm: 0,
      pauseCount: 0,
      avgSilenceRatio: 0,
      voiceClarityLabel: 'Unavailable',
      voiceClarityDb: -100,
      eyeContactRatio: -1,
      eyeContactStatus: 'Unavailable (Camera Off)',
      facePresenceRatio: -1,
      relevanceScore: 80,
      keywordScore: 70,
      communicationScore: 75,
      overallQuestionScore: 76,
      matchedKeywords: ['mutable'],
      missingKeywords: ['immutable'],
      aiFeedback: 'Good start.',
      strengths: ['Clear'],
      improvements: ['Mention tuple immutability'],
      measurementNotes: 'Typed',
      recordingRef: 'Audio not stored',
    });

    completeLocalSession({
      sessionId: s.id,
      questionCount: 1,
      overallScore: 76,
      relevanceScore: 80,
      clarityScore: 75,
      keywordCoverageScore: 70,
      avgWpm: 0,
      totalDurationSec: 0,
      summaryFeedback: 'Solid session.',
      topStrengths: ['Clarity'],
      topImprovements: ['Keywords'],
    });

    const sessions = listLocalSessions(uid);
    expect(sessions).toHaveLength(1);
    expect(sessions[0].status).toBe('completed');
    expect(listLocalSessionResponses(s.id, uid)).toHaveLength(1);

    deleteLocalSession(s.id, uid);
    expect(listLocalSessions(uid)).toHaveLength(0);
    expect(listLocalSessionResponses(s.id, uid)).toHaveLength(0);
  });

  it('generates safe unique local UIDs including for non-Latin display names', async () => {
    const { buildLocalUidFromName } = await import('../localWorkspaceService');
    const a = buildLocalUidFromName('தமிழ் மாணவர்');
    const b = buildLocalUidFromName('தமிழ் மாணவர்');
    expect(a.startsWith('local_user_')).toBe(true);
    expect(a).toMatch(/^[a-zA-Z0-9_-]+$/);
    expect(a).not.toBe(b);
  });
});
