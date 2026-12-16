import { describe, expect, it } from 'vitest';
import {
  clampScore,
  computeDashboardAnalytics,
  computeEngagementUpdate,
  computeNextDifficulty,
  computeSessionAverages,
  computeWeakTopics,
  countFillerWords,
  countWords,
} from '../interviewAnalytics';
import { InterviewSession, SessionResponse } from '../../types/interview';

describe('src/utils/interviewAnalytics', () => {
  it('clamps scores cleanly between 0 and 100', () => {
    expect(clampScore(-12)).toBe(0);
    expect(clampScore(145)).toBe(100);
    expect(clampScore(74.6)).toBe(75);
    expect(clampScore('NaN')).toBe(0);
  });

  it('counts words in English and Tamil Unicode transcripts accurately', () => {
    expect(countWords('  Lists are mutable, tuples are immutable!  ')).toBe(6);
    expect(countWords('வணக்கம், நான் மென்பொருள் பொறியாளர்.')).toBe(4);
    expect(countWords('   ')).toBe(0);
  });

  it('counts filler words and computes rate per 100 words in English and Tamil', () => {
    const stats = countFillerWords(
      'Um, like, basically I used Python and, you know, um, it was actually fast.'
    );
    expect(stats.fillerCount).toBe(6);
    expect(stats.breakdown.um).toBe(2);
    expect(stats.breakdown.like).toBe(1);
    expect(stats.breakdown.basically).toBe(1);
    expect(stats.breakdown['you know']).toBe(1);
    expect(stats.breakdown.actually).toBe(1);
    expect(stats.fillerRatePer100Words).toBeGreaterThan(30);

    const tamilStats = countFillerWords('அதாவது நான் வந்து Python பயன்படுத்தினேன்', 'ta');
    expect(tamilStats.fillerCount).toBe(2);
    expect(tamilStats.breakdown['அதாவது']).toBe(1);
    expect(tamilStats.breakdown['வந்து']).toBe(1);
    expect(tamilStats.fillerRatePer100Words).toBe(40);
  });

  it('adjusts difficulty adaptively on 2 consecutive high or low scores', () => {
    expect(computeNextDifficulty('Easy', [85, 88])).toMatchObject({
      next: 'Medium',
      changed: true,
      direction: 'up',
    });
    expect(computeNextDifficulty('Hard', [32, 25])).toMatchObject({
      next: 'Medium',
      changed: true,
      direction: 'down',
    });
    expect(computeNextDifficulty('Medium', [85, 70])).toMatchObject({
      next: 'Medium',
      changed: false,
    });
    expect(computeNextDifficulty('Hard', [90, 95])).toMatchObject({
      next: 'Hard',
      changed: false,
    });
  });

  it('computes session averages and weak topics', () => {
    const responses = [
      {
        userId: 'u1',
        sessionId: 's1',
        questionId: 'q1',
        questionPrompt: 'Q1',
        transcript: 'ans',
        transcriptSource: 'manual_text',
        speakingDurationSec: 30,
        wordCount: 50,
        wpm: 100,
        pauseCount: 1,
        avgSilenceRatio: 10,
        voiceClarityLabel: 'Clear',
        voiceClarityDb: -20,
        eyeContactRatio: -1,
        eyeContactStatus: 'Unavailable',
        facePresenceRatio: -1,
        relevanceScore: 80,
        keywordScore: 60,
        communicationScore: 70,
        overallQuestionScore: 72,
        matchedKeywords: [],
        missingKeywords: [],
        aiFeedback: '',
        strengths: [],
        improvements: [],
        measurementNotes: '',
        recordingRef: '',
        fillerCount: 3,
      },
    ] as SessionResponse[];

    const avg = computeSessionAverages(responses);
    expect(avg.overallScore).toBe(72);
    expect(avg.totalFillerCount).toBe(3);
    expect(avg.avgFillerRatePer100).toBe(6);

    const sessions = [
      {
        id: 's1',
        userId: 'u1',
        mode: 'demo',
        categoryId: 'cat_dsa',
        categoryName: 'DSA',
        status: 'completed',
        questionCount: 2,
        overallScore: 52,
        relevanceScore: 60,
        clarityScore: 65,
        keywordCoverageScore: 40,
        avgWpm: 120,
        totalDurationSec: 90,
        summaryFeedback: '',
        topStrengths: [],
        topImprovements: [],
      },
    ] as InterviewSession[];

    const weak = computeWeakTopics(sessions);
    expect(weak).toHaveLength(1);
    expect(weak[0].weakDimension).toBe('Keywords');
  });

  it('tracks consecutive day streaks, resets on missed days, and unlocks badges', () => {
    const makeSess = (id: string, score: number): InterviewSession => ({
      id,
      userId: 'u1',
      mode: 'demo',
      categoryId: 'cat_python',
      categoryName: 'Python',
      status: 'completed',
      questionCount: 2,
      overallScore: score,
      relevanceScore: score,
      clarityScore: score,
      keywordCoverageScore: score,
      avgWpm: 130,
      totalDurationSec: 60,
      summaryFeedback: '',
      topStrengths: [],
      topImprovements: [],
    });

    const first = computeEngagementUpdate(null, [makeSess('s1', 84)], '2026-12-01');
    expect(first).toMatchObject({
      currentStreakDays: 1,
      longestStreakDays: 1,
      lastPracticeDate: '2026-12-01',
      badges: ['first_session', 'first_80_plus'],
      level: 1,
    });
    expect(first.xp).toBeGreaterThan(0);

    const sameDay = computeEngagementUpdate(first, [makeSess('s1', 84), makeSess('s2', 70)], '2026-12-01');
    expect(sameDay.currentStreakDays).toBe(1);

    const nextDay = computeEngagementUpdate(sameDay, [makeSess('s1', 84), makeSess('s2', 70)], '2026-12-02');
    expect(nextDay.currentStreakDays).toBe(2);
    expect(nextDay.longestStreakDays).toBe(2);

    const broken = computeEngagementUpdate(
      { currentStreakDays: 6, longestStreakDays: 6, lastPracticeDate: '2026-12-02', badges: ['first_session'] },
      [makeSess('s1', 70), makeSess('s2', 72), makeSess('s3', 75), makeSess('s4', 78), makeSess('s5', 79)],
      '2026-12-05'
    );
    expect(broken.currentStreakDays).toBe(1);
    expect(broken.longestStreakDays).toBe(6);
    expect(broken.badges).toContain('five_sessions');

    const sevenDay = computeEngagementUpdate(
      { currentStreakDays: 6, longestStreakDays: 6, lastPracticeDate: '2026-12-06', badges: [] },
      [makeSess('s1', 82)],
      '2026-12-07'
    );
    expect(sevenDay.currentStreakDays).toBe(7);
    expect(sevenDay.longestStreakDays).toBe(7);
    expect(sevenDay.badges).toContain('seven_day_streak');
  });

  it('aggregates full dashboard analytics including coding stats, activity buckets, and strongest/weakest topics', () => {
    const now = new Date(2026, 11, 10, 12, 0, 0); // Dec 10, 2026 local
    const sessions: InterviewSession[] = [
      {
        id: 's1',
        userId: 'u1',
        mode: 'pro',
        categoryId: 'cat_coding',
        categoryName: 'Coding & Problem Solving',
        status: 'completed',
        questionCount: 4,
        overallScore: 90,
        relevanceScore: 92,
        clarityScore: 86,
        keywordCoverageScore: 88,
        avgWpm: 140,
        totalDurationSec: 240,
        summaryFeedback: 'Strong coding session',
        topStrengths: [],
        topImprovements: [],
        createdAt: new Date(2026, 11, 10, 9, 0, 0),
      },
      {
        id: 's2',
        userId: 'u1',
        mode: 'demo',
        categoryId: 'cat_dsa',
        categoryName: 'DSA',
        status: 'completed',
        questionCount: 2,
        overallScore: 60,
        relevanceScore: 65,
        clarityScore: 70,
        keywordCoverageScore: 50,
        avgWpm: 120,
        totalDurationSec: 90,
        summaryFeedback: 'Needs more depth',
        topStrengths: [],
        topImprovements: [],
        createdAt: new Date(2026, 11, 2, 10, 0, 0), // 8 days ago -> Last wk bucket
      },
      {
        id: 's3',
        userId: 'u1',
        mode: 'demo',
        categoryId: 'cat_hr',
        categoryName: 'HR Behavioral',
        status: 'in_progress',
        questionCount: 1,
        overallScore: 0,
        relevanceScore: 0,
        clarityScore: 0,
        keywordCoverageScore: 0,
        avgWpm: 0,
        totalDurationSec: 0,
        summaryFeedback: '',
        topStrengths: [],
        topImprovements: [],
        createdAt: new Date(2026, 11, 9, 10, 0, 0),
      },
    ];

    const analytics = computeDashboardAnalytics(sessions, now);
    expect(analytics.totalInterviews).toBe(3);
    expect(analytics.completedInterviews).toBe(2);
    expect(analytics.incompleteInterviews).toBe(1);
    expect(analytics.averageScore).toBe(75);
    expect(analytics.highestScore).toBe(90);
    expect(analytics.totalQuestionsAnswered).toBe(6);
    expect(analytics.codingPerformance).toEqual({
      codingSessions: 1,
      avgCodingScore: 90,
      highestCodingScore: 90,
    });
    expect(analytics.skillBreakdown).toEqual({
      relevance: 79,
      keywords: 69,
      communication: 78,
    });
    expect(analytics.weeklyActivity).toHaveLength(7);
    expect(analytics.weeklyActivity[6].count).toBe(1); // today
    expect(analytics.monthlyActivity).toHaveLength(4);
    expect(analytics.monthlyActivity[2].count).toBe(1); // Last wk bucket
    expect(analytics.monthlyActivity[3].count).toBe(1); // This wk bucket
    expect(analytics.strongestTopics.map((t) => t.categoryId)).toEqual(['cat_coding']);
    expect(analytics.weakestTopics.map((t) => t.categoryId)).toEqual(['cat_dsa']);
  });
});
