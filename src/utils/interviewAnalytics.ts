import {
  CareerRoadmap,
  CertificateRecord,
  CoachSession,
  CodingSubmission,
  DifficultyLevel,
  InterviewLanguage,
  InterviewSession,
  ResumeAtsAnalysis,
  SessionResponse,
  UserProfile,
} from '../types/interview';

export function clampScore(val: unknown, min = 0, max = 100): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned
    .split(/\s+/)
    .map((tok) => tok.replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, ''))
    .filter(Boolean).length;
}

const EN_FILLER_PHRASES = [
  'you know',
  'um',
  'uh',
  'like',
  'basically',
  'actually',
  'so',
];

const TA_FILLER_PHRASES = [
  'அதாவது',
  'வந்து',
  'சொல்லப்போனா',
  'um',
  'uh',
  'basically',
  'actually',
];

export interface FillerWordStats {
  fillerCount: number;
  fillerRatePer100Words: number;
  breakdown: Record<string, number>;
}

export function countFillerWords(
  transcript: string,
  language: InterviewLanguage = 'en'
): FillerWordStats {
  const wordCount = countWords(transcript);
  if (wordCount === 0) {
    return { fillerCount: 0, fillerRatePer100Words: 0, breakdown: {} };
  }

  const normalized = transcript.toLowerCase();
  const phrases = language === 'ta' ? TA_FILLER_PHRASES : EN_FILLER_PHRASES;
  const breakdown: Record<string, number> = {};
  let total = 0;

  for (const phrase of phrases) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const isAscii = /^[\x00-\x7F]+$/.test(phrase);
    const regex = isAscii
      ? new RegExp(`\\b${escaped}\\b`, 'gi')
      : new RegExp(`(?:^|[\\s\\p{P}])${escaped}(?=$|[\\s\\p{P}])`, 'giu');
    const matches = normalized.match(regex);
    const count = matches ? matches.length : 0;
    if (count > 0) {
      breakdown[phrase] = count;
      total += count;
    }
  }

  const rate = Number(((total / wordCount) * 100).toFixed(1));
  return {
    fillerCount: total,
    fillerRatePer100Words: rate,
    breakdown,
  };
}

const DIFFICULTY_ORDER: DifficultyLevel[] = ['Easy', 'Medium', 'Hard'];

export function computeNextDifficulty(
  current: DifficultyLevel,
  recentScores: number[]
): { next: DifficultyLevel; changed: boolean; direction?: 'up' | 'down'; reason?: string } {
  if (recentScores.length < 2) {
    return { next: current, changed: false };
  }
  const lastTwo = recentScores.slice(-2);
  const idx = DIFFICULTY_ORDER.indexOf(current);

  if (lastTwo.every((s) => s > 80) && idx < DIFFICULTY_ORDER.length - 1) {
    const next = DIFFICULTY_ORDER[idx + 1];
    return {
      next,
      changed: true,
      direction: 'up',
      reason: `Last 2 answers scored above 80 (${lastTwo.join(', ')})`,
    };
  }

  if (lastTwo.every((s) => s < 40) && idx > 0) {
    const next = DIFFICULTY_ORDER[idx - 1];
    return {
      next,
      changed: true,
      direction: 'down',
      reason: `Last 2 answers scored below 40 (${lastTwo.join(', ')})`,
    };
  }

  return { next: current, changed: false };
}

export function computeSessionAverages(responses: SessionResponse[]) {
  if (responses.length === 0) {
    return {
      overallScore: 0,
      relevanceScore: 0,
      clarityScore: 0,
      keywordCoverageScore: 0,
      avgWpm: 0,
      totalDurationSec: 0,
      totalFillerCount: 0,
      avgFillerRatePer100: 0,
    };
  }
  const count = responses.length;
  const overallScore = Math.round(responses.reduce((a, r) => a + r.overallQuestionScore, 0) / count);
  const relevanceScore = Math.round(responses.reduce((a, r) => a + r.relevanceScore, 0) / count);
  const clarityScore = Math.round(responses.reduce((a, r) => a + r.communicationScore, 0) / count);
  const keywordCoverageScore = Math.round(responses.reduce((a, r) => a + r.keywordScore, 0) / count);
  const wpmMeasured = responses.filter((r) => r.wpm > 0);
  const avgWpm =
    wpmMeasured.length > 0
      ? Math.round(wpmMeasured.reduce((a, r) => a + r.wpm, 0) / wpmMeasured.length)
      : 0;
  const totalDurationSec = Math.round(responses.reduce((a, r) => a + r.speakingDurationSec, 0));
  const totalFillerCount = responses.reduce((a, r) => a + (r.fillerCount || 0), 0);
  const totalWords = responses.reduce((a, r) => a + (r.wordCount || 0), 0);
  const avgFillerRatePer100 =
    totalWords > 0 ? Number(((totalFillerCount / totalWords) * 100).toFixed(1)) : 0;

  return {
    overallScore,
    relevanceScore,
    clarityScore,
    keywordCoverageScore,
    avgWpm,
    totalDurationSec,
    totalFillerCount,
    avgFillerRatePer100,
  };
}

export interface WeakTopicRecommendation {
  categoryId: string;
  categoryName: string;
  avgScore: number;
  sessionCount: number;
  weakDimension: 'Relevance' | 'Keywords' | 'Communication';
}

export function computeWeakTopics(sessions: InterviewSession[]): WeakTopicRecommendation[] {
  const completed = sessions.filter((s) => s.status === 'completed');
  if (completed.length === 0) return [];

  const byCat = new Map<
    string,
    {
      name: string;
      sumOverall: number;
      sumRel: number;
      sumKw: number;
      sumClar: number;
      count: number;
    }
  >();

  for (const s of completed) {
    const existing = byCat.get(s.categoryId) || {
      name: s.categoryName,
      sumOverall: 0,
      sumRel: 0,
      sumKw: 0,
      sumClar: 0,
      count: 0,
    };
    byCat.set(s.categoryId, {
      name: s.categoryName || existing.name,
      sumOverall: existing.sumOverall + s.overallScore,
      sumRel: existing.sumRel + s.relevanceScore,
      sumKw: existing.sumKw + s.keywordCoverageScore,
      sumClar: existing.sumClar + s.clarityScore,
      count: existing.count + 1,
    });
  }

  return Array.from(byCat.entries())
    .map(([categoryId, agg]) => {
      const avgScore = Math.round(agg.sumOverall / agg.count);
      const avgRel = agg.sumRel / agg.count;
      const avgKw = agg.sumKw / agg.count;
      const avgClar = agg.sumClar / agg.count;
      const weakDimension: WeakTopicRecommendation['weakDimension'] =
        avgKw <= avgRel && avgKw <= avgClar
          ? 'Keywords'
          : avgRel <= avgClar
          ? 'Relevance'
          : 'Communication';
      return {
        categoryId,
        categoryName: agg.name,
        avgScore,
        sessionCount: agg.count,
        weakDimension,
      };
    })
    .filter((item) => item.avgScore < 80)
    .sort((a, b) => a.avgScore - b.avgScore)
    .slice(0, 3);
}

export type BadgeId =
  | 'first_session'
  | 'first_80_plus'
  | 'five_sessions'
  | 'seven_day_streak'
  | 'interview_master'
  | 'coding_champion'
  | 'resume_expert'
  | 'communication_pro';

export interface BadgeDefinition {
  id: BadgeId;
  label: string;
  description: string;
  xpReward: number;
}

export const BADGE_CATALOG: BadgeDefinition[] = [
  {
    id: 'first_session',
    label: 'First Interview',
    description: 'Complete your first mock interview session',
    xpReward: 50,
  },
  {
    id: 'first_80_plus',
    label: '80+ Achiever',
    description: 'Score 80 or above in any mock session',
    xpReward: 75,
  },
  {
    id: 'five_sessions',
    label: 'Interview Master',
    description: 'Complete 5 or more mock interview sessions',
    xpReward: 150,
  },
  {
    id: 'coding_champion',
    label: 'Coding Champion',
    description: 'Submit a coding challenge scoring 75+ in the Coding Studio',
    xpReward: 100,
  },
  {
    id: 'resume_expert',
    label: 'Resume Expert',
    description: 'Achieve a 75+ Resume ATS score in the ATS Analyzer',
    xpReward: 100,
  },
  {
    id: 'communication_pro',
    label: 'Communication Pro',
    description: 'Average 80+ in communication clarity across completed interviews',
    xpReward: 120,
  },
  {
    id: 'seven_day_streak',
    label: 'Seven-Day Streak',
    description: 'Maintain a 7-day continuous practice streak',
    xpReward: 200,
  },
];

export function getLocalDateYmd(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseYmdUtcMs(ymd: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return Date.UTC(y, m - 1, d);
}

export interface EngagementUpdate {
  currentStreakDays: number;
  longestStreakDays: number;
  lastPracticeDate: string;
  badges: string[];
  xp: number;
  level: number;
}

export function computeXpFromActivity(params: {
  sessions: InterviewSession[];
  codingSubmissions?: CodingSubmission[];
  resumeAnalyses?: ResumeAtsAnalysis[];
  coachSessions?: CoachSession[];
  roadmaps?: CareerRoadmap[];
  longestStreakDays?: number;
}): { totalXp: number; level: number; currentLevelXp: number; nextLevelXp: number } {
  const completed = params.sessions.filter((s) => s.status === 'completed');
  const sessionXp = completed.reduce(
    (sum, s) => sum + 50 + Math.round((s.overallScore || 0) * 0.6),
    0
  );
  const codingXp = (params.codingSubmissions || []).reduce(
    (sum, sub) => sum + 35 + Math.round((sub.score || 0) * 0.4),
    0
  );
  const atsXp = (params.resumeAnalyses || []).length * 30;
  const coachXp = (params.coachSessions || []).length * 25;
  const roadmapTasksXp = (params.roadmaps || []).reduce(
    (sum, rm) =>
      sum + rm.weeks.reduce((wSum, w) => wSum + (w.completedTasks?.length || 0) * 15, 0),
    0
  );
  const streakXp = Math.min(365, params.longestStreakDays || 0) * 15;

  const totalXp = Math.min(
    1_000_000,
    sessionXp + codingXp + atsXp + coachXp + roadmapTasksXp + streakXp
  );
  const level = Math.max(1, Math.min(100, Math.floor(totalXp / 250) + 1));
  const currentLevelFloor = (level - 1) * 250;
  const currentLevelXp = totalXp - currentLevelFloor;
  const nextLevelXp = 250;

  return { totalXp, level, currentLevelXp, nextLevelXp };
}

export function evaluateUnlockedBadges(params: {
  existingBadges?: string[];
  sessions: InterviewSession[];
  codingSubmissions?: CodingSubmission[];
  resumeAnalyses?: ResumeAtsAnalysis[];
  longestStreakDays?: number;
}): string[] {
  const badgeSet = new Set<string>(Array.isArray(params.existingBadges) ? params.existingBadges : []);
  const completed = params.sessions.filter((s) => s.status === 'completed');

  if (completed.length >= 1) badgeSet.add('first_session');
  if (completed.some((s) => s.overallScore >= 80)) badgeSet.add('first_80_plus');
  if (completed.length >= 5) badgeSet.add('five_sessions');
  if ((params.longestStreakDays || 0) >= 7) badgeSet.add('seven_day_streak');

  const codingSubs = params.codingSubmissions || [];
  if (codingSubs.some((c) => c.score >= 75) || codingSubs.length >= 3) {
    badgeSet.add('coding_champion');
  }

  const atsList = params.resumeAnalyses || [];
  if (atsList.some((r) => r.atsScore >= 75)) {
    badgeSet.add('resume_expert');
  }

  if (completed.length >= 2) {
    const avgComm =
      completed.reduce((sum, s) => sum + (s.clarityScore || 0), 0) / completed.length;
    if (avgComm >= 80) badgeSet.add('communication_pro');
  }

  return Array.from(badgeSet).slice(0, 16);
}

export function computeEngagementUpdate(
  profile:
    | {
        currentStreakDays?: number;
        longestStreakDays?: number;
        lastPracticeDate?: string;
        badges?: string[];
      }
    | null
    | undefined,
  sessions: InterviewSession[],
  todayYmd: string = getLocalDateYmd(),
  extras?: {
    codingSubmissions?: CodingSubmission[];
    resumeAnalyses?: ResumeAtsAnalysis[];
    coachSessions?: CoachSession[];
    roadmaps?: CareerRoadmap[];
  }
): EngagementUpdate {
  const prevLast = profile?.lastPracticeDate?.trim() || '';
  const prevCurrent = Math.max(0, Math.round(Number(profile?.currentStreakDays) || 0));
  const prevLongest = Math.max(0, Math.round(Number(profile?.longestStreakDays) || 0));

  let nextStreak = 1;
  if (prevLast) {
    const prevMs = parseYmdUtcMs(prevLast);
    const todayMs = parseYmdUtcMs(todayYmd);
    if (prevMs !== null && todayMs !== null) {
      const diffDays = Math.round((todayMs - prevMs) / 86400000);
      if (diffDays === 0) {
        nextStreak = Math.max(1, prevCurrent);
      } else if (diffDays === 1) {
        nextStreak = prevCurrent + 1;
      } else if (diffDays < 0) {
        nextStreak = Math.max(1, prevCurrent);
      } else {
        nextStreak = 1;
      }
    }
  }

  const nextLongest = Math.max(prevLongest, nextStreak);
  const badges = evaluateUnlockedBadges({
    existingBadges: profile?.badges,
    sessions,
    codingSubmissions: extras?.codingSubmissions,
    resumeAnalyses: extras?.resumeAnalyses,
    longestStreakDays: nextLongest,
  });

  const xpSummary = computeXpFromActivity({
    sessions,
    codingSubmissions: extras?.codingSubmissions,
    resumeAnalyses: extras?.resumeAnalyses,
    coachSessions: extras?.coachSessions,
    roadmaps: extras?.roadmaps,
    longestStreakDays: nextLongest,
  });

  return {
    currentStreakDays: nextStreak,
    longestStreakDays: nextLongest,
    lastPracticeDate: todayYmd,
    badges,
    xp: xpSummary.totalXp,
    level: xpSummary.level,
  };
}

export interface DailyChallenge {
  id: string;
  title: string;
  description: string;
  targetRoute: 'setup' | 'coding' | 'resume-ats' | 'coach' | 'roadmap';
  ctaLabel: string;
  completedToday: boolean;
  xpBonus: number;
}

export function getDailyChallenge(params: {
  sessions: InterviewSession[];
  codingSubmissions: CodingSubmission[];
  resumeAnalyses: ResumeAtsAnalysis[];
  coachSessions: CoachSession[];
  roadmaps: CareerRoadmap[];
  now?: Date;
}): DailyChallenge {
  const now = params.now || new Date();
  const todayYmd = getLocalDateYmd(now);
  const dayOfYear = Math.floor(
    (now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86400000
  );

  const isToday = (ts: unknown) => {
    const ms = parseTimestampMs(ts);
    if (!ms) return false;
    return getLocalDateYmd(new Date(ms)) === todayYmd;
  };

  const challenges: DailyChallenge[] = [
    {
      id: 'daily_mock',
      title: 'Complete a Focused Mock Interview',
      description: 'Finish 1 interview session (any category or company format) today.',
      targetRoute: 'setup',
      ctaLabel: 'Start Interview',
      completedToday: params.sessions.some((s) => s.status === 'completed' && isToday(s.createdAt)),
      xpBonus: 60,
    },
    {
      id: 'daily_coding',
      title: 'Solve 1 Coding Arena Challenge',
      description: 'Write and submit a solution for AI review in the Coding Interview Studio.',
      targetRoute: 'coding',
      ctaLabel: 'Open Coding Studio',
      completedToday: params.codingSubmissions.some((s) => isToday(s.createdAt)),
      xpBonus: 50,
    },
    {
      id: 'daily_coach',
      title: 'Refine an Answer with STAR Coaching',
      description: 'Submit a draft interview answer to upgrade structure and impact.',
      targetRoute: 'coach',
      ctaLabel: 'Open Answer Coach',
      completedToday: params.coachSessions.some((c) => isToday(c.createdAt)),
      xpBonus: 40,
    },
    {
      id: 'daily_ats',
      title: 'Benchmark Your Resume ATS Match',
      description: 'Run an ATS compatibility scan against your target role or job description.',
      targetRoute: 'resume-ats',
      ctaLabel: 'Analyze Resume',
      completedToday: params.resumeAnalyses.some((r) => isToday(r.createdAt)),
      xpBonus: 40,
    },
  ];

  return challenges[dayOfYear % challenges.length];
}

export interface PlacementReadinessReport {
  overallScore: number;
  tierLabel: 'Foundational' | 'Developing' | 'Interview-Ready' | 'High Distinction';
  components: Array<{
    key: 'technical' | 'communication' | 'resumeAts' | 'coding' | 'roadmap' | 'consistency';
    label: string;
    score: number;
    weightPercent: number;
    hasData: boolean;
    detail: string;
  }>;
  strongestArea: string;
  weakestArea: string;
  formulaSummary: string;
  disclaimer: string;
}

export function computePlacementReadiness(params: {
  profile: UserProfile | null;
  sessions: InterviewSession[];
  codingSubmissions: CodingSubmission[];
  resumeAnalyses: ResumeAtsAnalysis[];
  roadmaps: CareerRoadmap[];
}): PlacementReadinessReport {
  const completed = params.sessions.filter((s) => s.status === 'completed');

  const hasSessions = completed.length > 0;
  const technical = hasSessions
    ? Math.round(
        completed.reduce(
          (sum, s) => sum + s.relevanceScore * 0.6 + s.keywordCoverageScore * 0.4,
          0
        ) / completed.length
      )
    : 0;

  const communication = hasSessions
    ? Math.round(completed.reduce((sum, s) => sum + s.clarityScore, 0) / completed.length)
    : 0;

  const latestAts = params.resumeAnalyses[0]?.atsScore;
  const fallbackResumeScore = params.profile?.resumeSummary?.roleCompatibility?.score;
  const hasResume = typeof latestAts === 'number' || typeof fallbackResumeScore === 'number';
  const resumeAts = typeof latestAts === 'number' ? latestAts : fallbackResumeScore ?? 0;

  const codingSubs = params.codingSubmissions;
  const codingSessions = completed.filter(
    (s) => s.categoryId === 'cat_coding' || s.categoryName.toLowerCase().includes('coding')
  );
  const hasCoding = codingSubs.length > 0 || codingSessions.length > 0;
  const coding =
    codingSubs.length > 0
      ? Math.round(codingSubs.reduce((sum, c) => sum + c.score, 0) / codingSubs.length)
      : codingSessions.length > 0
      ? Math.round(
          codingSessions.reduce((sum, c) => sum + c.overallScore, 0) / codingSessions.length
        )
      : 0;

  const activeRoadmap = params.roadmaps[0];
  const hasRoadmap = Boolean(activeRoadmap);
  const roadmap = activeRoadmap ? Math.round(activeRoadmap.progressPercent) : 0;

  const streakDays = params.profile?.currentStreakDays || 0;
  const recentActivityCount = completed.length + codingSubs.length + params.resumeAnalyses.length;
  const hasConsistency = recentActivityCount > 0;
  const consistency = Math.min(100, streakDays * 12 + Math.min(40, recentActivityCount * 8));

  const weighted = Math.round(
    technical * 0.25 +
      communication * 0.2 +
      resumeAts * 0.15 +
      coding * 0.15 +
      roadmap * 0.15 +
      consistency * 0.1
  );

  const tierLabel: PlacementReadinessReport['tierLabel'] =
    weighted >= 80
      ? 'High Distinction'
      : weighted >= 65
      ? 'Interview-Ready'
      : weighted >= 40
      ? 'Developing'
      : 'Foundational';

  const components: PlacementReadinessReport['components'] = [
    {
      key: 'technical',
      label: 'Technical & Domain Accuracy',
      score: technical,
      weightPercent: 25,
      hasData: hasSessions,
      detail: hasSessions
        ? `Averaged across ${completed.length} completed session(s)`
        : 'Complete a mock interview to unlock',
    },
    {
      key: 'communication',
      label: 'Communication & Fluency',
      score: communication,
      weightPercent: 20,
      hasData: hasSessions,
      detail: hasSessions
        ? `Based on structure, clarity & pacing scores`
        : 'Complete a spoken or written interview to unlock',
    },
    {
      key: 'resumeAts',
      label: 'Resume ATS Compatibility',
      score: resumeAts,
      weightPercent: 15,
      hasData: hasResume,
      detail: hasResume
        ? `Latest ATS analysis score (${resumeAts}/100)`
        : 'Scan a resume in Resume ATS Analyzer',
    },
    {
      key: 'coding',
      label: 'Coding & Problem Solving',
      score: coding,
      weightPercent: 15,
      hasData: hasCoding,
      detail: hasCoding
        ? `${codingSubs.length || codingSessions.length} coding attempt(s) recorded`
        : 'Submit a challenge in Coding Studio',
    },
    {
      key: 'roadmap',
      label: 'Career Roadmap Completion',
      score: roadmap,
      weightPercent: 15,
      hasData: hasRoadmap,
      detail: hasRoadmap
        ? `${roadmap}% of active roadmap milestones checked off`
        : 'Generate a personalized Career Roadmap',
    },
    {
      key: 'consistency',
      label: 'Practice Consistency',
      score: consistency,
      weightPercent: 10,
      hasData: hasConsistency,
      detail: `${streakDays}-day streak · ${recentActivityCount} total practice milestones`,
    },
  ];

  const sortedByScore = [...components].sort((a, b) => b.score - a.score);

  return {
    overallScore: Math.max(0, Math.min(100, weighted)),
    tierLabel,
    components,
    strongestArea: sortedByScore[0].label,
    weakestArea: sortedByScore[sortedByScore.length - 1].label,
    formulaSummary:
      '25% Technical Interview + 20% Communication + 15% Resume ATS + 15% Coding + 15% Roadmap Progress + 10% Consistency',
    disclaimer:
      'Practice telemetry metric only — measures your preparation activity and scores inside InterviewLab and does not guarantee employment or hiring outcomes.',
  };
}

export interface CertificateMilestoneDef {
  milestoneKey: string;
  programName: string;
  requirementLabel: string;
  isEligible: (ctx: {
    sessions: InterviewSession[];
    codingSubmissions: CodingSubmission[];
    roadmaps: CareerRoadmap[];
    readinessScore: number;
  }) => boolean;
  computeScore: (ctx: {
    sessions: InterviewSession[];
    codingSubmissions: CodingSubmission[];
    roadmaps: CareerRoadmap[];
    readinessScore: number;
  }) => number;
}

export const CERTIFICATE_MILESTONES: CertificateMilestoneDef[] = [
  {
    milestoneKey: 'first_interview',
    programName: 'InterviewLab Foundation Mock Interview Practice',
    requirementLabel: 'Complete at least 1 mock interview session',
    isEligible: ({ sessions }) => sessions.some((s) => s.status === 'completed'),
    computeScore: ({ sessions }) => {
      const done = sessions.filter((s) => s.status === 'completed');
      return done.length > 0 ? Math.max(...done.map((s) => s.overallScore)) : 0;
    },
  },
  {
    milestoneKey: 'coding_arena',
    programName: 'InterviewLab Algorithmic Coding Studio Practice',
    requirementLabel: 'Submit at least 2 coding challenges scoring 60+',
    isEligible: ({ codingSubmissions }) =>
      codingSubmissions.filter((c) => c.score >= 60).length >= 2,
    computeScore: ({ codingSubmissions }) => {
      if (codingSubmissions.length === 0) return 0;
      return Math.round(
        codingSubmissions.reduce((sum, c) => sum + c.score, 0) / codingSubmissions.length
      );
    },
  },
  {
    milestoneKey: 'roadmap_navigator',
    programName: 'InterviewLab Structured Career Roadmap Completion',
    requirementLabel: 'Reach 50% or higher progress on any Career Roadmap',
    isEligible: ({ roadmaps }) => roadmaps.some((r) => r.progressPercent >= 50),
    computeScore: ({ roadmaps }) =>
      roadmaps.length > 0 ? Math.round(Math.max(...roadmaps.map((r) => r.progressPercent))) : 0,
  },
  {
    milestoneKey: 'career_readiness_scholar',
    programName: 'InterviewLab Comprehensive Career Readiness Track',
    requirementLabel: 'Achieve a Placement Readiness Score of 70/100 or higher',
    isEligible: ({ readinessScore }) => readinessScore >= 70,
    computeScore: ({ readinessScore }) => readinessScore,
  },
];

export function computeCertificateChecksum(cert: {
  id: string;
  studentName: string;
  programName: string;
  score: number;
  completionDate: string;
}): string {
  const raw = `${cert.id}|${cert.studentName.trim().toLowerCase()}|${cert.programName}|${Math.round(cert.score)}|${cert.completionDate}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `VRF-${(h >>> 0).toString(36).toUpperCase().padStart(7, '0')}`;
}

export function buildDeterministicCertificateId(userId: string, milestoneKey: string): string {
  const raw = `${userId}_${milestoneKey}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const suffix = (h >>> 0).toString(36).toUpperCase().padStart(6, '0');
  const safeMilestone = milestoneKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24);
  return `ILAB_${safeMilestone}_${suffix}`;
}

export function verifyCertificateIdInput(
  queryId: string,
  issuedCertificates: CertificateRecord[]
): {
  found: boolean;
  certificate: CertificateRecord | null;
  verificationCode: string | null;
} {
  const clean = queryId.trim().toUpperCase();
  if (!clean) return { found: false, certificate: null, verificationCode: null };
  const match = issuedCertificates.find((c) => {
    const code = computeCertificateChecksum(c);
    return c.id.toUpperCase() === clean || code === clean;
  });
  if (!match) return { found: false, certificate: null, verificationCode: null };
  return {
    found: true,
    certificate: match,
    verificationCode: computeCertificateChecksum(match),
  };
}

export interface ActivityBucket {
  label: string;
  count: number;
  avgScore: number;
}

export interface StrongTopicSummary {
  categoryId: string;
  categoryName: string;
  avgScore: number;
  sessionCount: number;
}

export interface DashboardAnalytics {
  totalInterviews: number;
  completedInterviews: number;
  incompleteInterviews: number;
  averageScore: number;
  highestScore: number;
  avgWpm: number;
  totalQuestionsAnswered: number;
  skillBreakdown: {
    relevance: number;
    keywords: number;
    communication: number;
  };
  communicationTrend: Array<{
    id: string;
    label: string;
    communicationScore: number;
    overallScore: number;
    wpm: number;
  }>;
  weeklyActivity: ActivityBucket[];
  monthlyActivity: ActivityBucket[];
  codingPerformance: {
    codingSessions: number;
    avgCodingScore: number;
    highestCodingScore: number;
  };
  strongestTopics: StrongTopicSummary[];
  weakestTopics: WeakTopicRecommendation[];
}

export function parseTimestampMs(ts: unknown): number | null {
  if (!ts) return null;
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (ts instanceof Date) return Number.isFinite(ts.getTime()) ? ts.getTime() : null;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof ts === 'object') {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      const ms = maybe.toMillis();
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof maybe.seconds === 'number' && Number.isFinite(maybe.seconds)) {
      return maybe.seconds * 1000;
    }
  }
  return null;
}

export function computeDashboardAnalytics(
  sessions: InterviewSession[],
  now: Date = new Date()
): DashboardAnalytics {
  const completed = sessions.filter((s) => s.status === 'completed');
  const totalInterviews = sessions.length;
  const completedInterviews = completed.length;
  const incompleteInterviews = Math.max(0, totalInterviews - completedInterviews);

  const averageScore =
    completedInterviews > 0
      ? Math.round(completed.reduce((sum, s) => sum + s.overallScore, 0) / completedInterviews)
      : 0;
  const highestScore =
    completedInterviews > 0 ? Math.max(...completed.map((s) => s.overallScore)) : 0;

  const paced = completed.filter((s) => s.avgWpm > 0);
  const avgWpm =
    paced.length > 0 ? Math.round(paced.reduce((sum, s) => sum + s.avgWpm, 0) / paced.length) : 0;

  const totalQuestionsAnswered = completed.reduce((sum, s) => sum + (s.questionCount || 0), 0);

  const skillBreakdown =
    completedInterviews > 0
      ? {
          relevance: Math.round(
            completed.reduce((sum, s) => sum + s.relevanceScore, 0) / completedInterviews
          ),
          keywords: Math.round(
            completed.reduce((sum, s) => sum + s.keywordCoverageScore, 0) / completedInterviews
          ),
          communication: Math.round(
            completed.reduce((sum, s) => sum + s.clarityScore, 0) / completedInterviews
          ),
        }
      : { relevance: 0, keywords: 0, communication: 0 };

  const communicationTrend = [...completed]
    .slice(0, 8)
    .reverse()
    .map((s, idx) => {
      const ms = parseTimestampMs(s.createdAt);
      const label = ms
        ? new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        : `#${idx + 1}`;
      return {
        id: s.id,
        label,
        communicationScore: s.clarityScore,
        overallScore: s.overallScore,
        wpm: s.avgWpm,
      };
    });

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const DAY_MS = 86400000;

  const weeklyBuckets = Array.from({ length: 7 }, (_, i) => {
    const dayDate = new Date(todayStart - (6 - i) * DAY_MS);
    return {
      ymd: getLocalDateYmd(dayDate),
      label: dayDate.toLocaleDateString('en-US', { weekday: 'short' }),
      sumScore: 0,
      count: 0,
    };
  });
  const weeklyMap = new Map(weeklyBuckets.map((b) => [b.ymd, b]));

  const monthlyBuckets = [
    { label: '4w ago', minAge: 21, maxAge: 27, sumScore: 0, count: 0 },
    { label: '3w ago', minAge: 14, maxAge: 20, sumScore: 0, count: 0 },
    { label: 'Last wk', minAge: 7, maxAge: 13, sumScore: 0, count: 0 },
    { label: 'This wk', minAge: 0, maxAge: 6, sumScore: 0, count: 0 },
  ];

  completed.forEach((s) => {
    const ms = parseTimestampMs(s.createdAt);
    if (ms === null) return;
    const d = new Date(ms);
    const localDayMs = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const ymd = getLocalDateYmd(d);
    const weekHit = weeklyMap.get(ymd);
    if (weekHit) {
      weekHit.count += 1;
      weekHit.sumScore += s.overallScore;
    }
    const ageDays = Math.round((todayStart - localDayMs) / DAY_MS);
    if (ageDays >= 0 && ageDays <= 27) {
      const mBucket = monthlyBuckets.find((b) => ageDays >= b.minAge && ageDays <= b.maxAge);
      if (mBucket) {
        mBucket.count += 1;
        mBucket.sumScore += s.overallScore;
      }
    }
  });

  const weeklyActivity: ActivityBucket[] = weeklyBuckets.map((b) => ({
    label: b.label,
    count: b.count,
    avgScore: b.count > 0 ? Math.round(b.sumScore / b.count) : 0,
  }));

  const monthlyActivity: ActivityBucket[] = monthlyBuckets.map((b) => ({
    label: b.label,
    count: b.count,
    avgScore: b.count > 0 ? Math.round(b.sumScore / b.count) : 0,
  }));

  const codingList = completed.filter(
    (s) => s.categoryId === 'cat_coding' || s.categoryName.toLowerCase().includes('coding')
  );
  const codingPerformance = {
    codingSessions: codingList.length,
    avgCodingScore:
      codingList.length > 0
        ? Math.round(codingList.reduce((sum, s) => sum + s.overallScore, 0) / codingList.length)
        : 0,
    highestCodingScore:
      codingList.length > 0 ? Math.max(...codingList.map((s) => s.overallScore)) : 0,
  };

  const catAgg = new Map<string, { name: string; sum: number; count: number }>();
  completed.forEach((s) => {
    const existing = catAgg.get(s.categoryId) || { name: s.categoryName, sum: 0, count: 0 };
    catAgg.set(s.categoryId, {
      name: s.categoryName || existing.name,
      sum: existing.sum + s.overallScore,
      count: existing.count + 1,
    });
  });

  const strongestTopics: StrongTopicSummary[] = Array.from(catAgg.entries())
    .map(([categoryId, agg]) => ({
      categoryId,
      categoryName: agg.name,
      avgScore: Math.round(agg.sum / agg.count),
      sessionCount: agg.count,
    }))
    .filter((item) => item.avgScore >= 75)
    .sort((a, b) => b.avgScore - a.avgScore)
    .slice(0, 3);

  const weakestTopics = computeWeakTopics(sessions);

  return {
    totalInterviews,
    completedInterviews,
    incompleteInterviews,
    averageScore,
    highestScore,
    avgWpm,
    totalQuestionsAnswered,
    skillBreakdown,
    communicationTrend,
    weeklyActivity,
    monthlyActivity,
    codingPerformance,
    strongestTopics,
    weakestTopics,
  };
}
