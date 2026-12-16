import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  CheckCircle2,
  Code2,
  Compass,
  FileSearch,
  Flame,
  Play,
  Plus,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  CareerRoadmap,
  CoachSession,
  CodingSubmission,
  InterviewMode,
  InterviewSession,
  ResumeAtsAnalysis,
  UserProfile,
} from '../types/interview';
import { getMillis } from '../services/firestoreService';
import {
  ActivityBucket,
  BADGE_CATALOG,
  computeDashboardAnalytics,
  computePlacementReadiness,
  getDailyChallenge,
  getLocalDateYmd,
  parseTimestampMs,
} from '../utils/interviewAnalytics';

export type DashboardTargetRoute =
  | 'readiness'
  | 'coding'
  | 'resume-ats'
  | 'roadmap'
  | 'coach'
  | 'certificates'
  | 'setup'
  | 'questions'
  | 'history'
  | 'profile';

interface DashboardViewProps {
  profile: UserProfile;
  sessions: InterviewSession[];
  resumeAnalyses?: ResumeAtsAnalysis[];
  careerRoadmaps?: CareerRoadmap[];
  codingSubmissions?: CodingSubmission[];
  coachSessions?: CoachSession[];
  loading: boolean;
  onStartSetup: (defaultMode?: InterviewMode, initialCategoryId?: string) => void;
  onOpenReport: (session: InterviewSession) => void;
  onOpenQuestionBank: () => void;
  onOpenHistory: () => void;
  onNavigate?: (route: DashboardTargetRoute) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  sessions,
  resumeAnalyses = [],
  careerRoadmaps = [],
  codingSubmissions = [],
  coachSessions = [],
  loading,
  onStartSetup,
  onOpenQuestionBank,
  onNavigate,
}) => {
  const [activityWindow, setActivityWindow] = useState<'weekly' | 'monthly'>('weekly');

  const analytics = useMemo(() => computeDashboardAnalytics(sessions), [sessions]);
  const completedSessions = useMemo(
    () => sessions.filter((s) => s.status === 'completed'),
    [sessions]
  );

  const readiness = useMemo(
    () =>
      computePlacementReadiness({
        profile,
        sessions,
        codingSubmissions,
        resumeAnalyses,
        roadmaps: careerRoadmaps,
      }),
    [careerRoadmaps, codingSubmissions, profile, resumeAnalyses, sessions]
  );

  const dailyChallenge = useMemo(
    () =>
      getDailyChallenge({
        sessions,
        codingSubmissions,
        resumeAnalyses,
        coachSessions,
        roadmaps: careerRoadmaps,
      }),
    [careerRoadmaps, coachSessions, codingSubmissions, resumeAnalyses, sessions]
  );

  const weeklyCompletedCount = useMemo(() => {
    const now = new Date();
    const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime();
    return completedSessions.filter((s) => {
      const ms = parseTimestampMs(s.createdAt);
      if (ms !== null) return ms >= weekAgo;
      return profile.lastPracticeDate === getLocalDateYmd(now);
    }).length;
  }, [completedSessions, profile.lastPracticeDate]);

  const weeklyGoal = profile.weeklyGoalSessions ?? 5;
  const weeklyPct = Math.min(100, Math.round((weeklyCompletedCount / Math.max(1, weeklyGoal)) * 100));

  // Recent 8 completed sessions chronological for trajectory chart
  const chartData = useMemo(() => [...completedSessions].slice(0, 8).reverse(), [completedSessions]);

  // Category averages grouped by categoryId
  const categoryAverages = useMemo(() => {
    const categoryMap = new Map<string, { name: string; sum: number; count: number }>();
    completedSessions.forEach((s) => {
      const existing = categoryMap.get(s.categoryId) || { name: s.categoryName, sum: 0, count: 0 };
      categoryMap.set(s.categoryId, {
        name: s.categoryName || existing.name,
        sum: existing.sum + s.overallScore,
        count: existing.count + 1,
      });
    });
    return Array.from(categoryMap.entries()).map(([id, val]) => ({
      id,
      name: val.name,
      avg: Math.round(val.sum / val.count),
      count: val.count,
    }));
  }, [completedSessions]);

  const targetScore = profile.targetScore ?? 75;
  const currentStreak = profile.currentStreakDays ?? 0;
  const longestStreak = profile.longestStreakDays ?? 0;
  const earnedBadges = new Set(profile.badges || []);
  const targetGap = targetScore - analytics.averageScore;

  const activeBuckets =
    activityWindow === 'weekly' ? analytics.weeklyActivity : analytics.monthlyActivity;

  const latestAts = resumeAnalyses[0] || null;
  const activeRoadmap = careerRoadmaps[0] || null;

  return (
    <div className="space-y-6">
      {/* Welcome & Quick Mode Actions */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div>
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400 mb-1">
            {profile.experienceLevel} · Target: {profile.targetRole}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Welcome back, {profile.displayName.split(' ')[0]}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5">
            Track mock readiness, ATS resume match, coding practice, and roadmap milestones in one workspace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('coding')}
              className="inline-flex items-center gap-2 px-4 min-h-[42px] text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Code2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Coding Studio
            </button>
          )}
          <button
            type="button"
            onClick={() => onStartSetup('demo')}
            className="inline-flex items-center gap-2 px-4 min-h-[42px] text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            Demo Mode (2 Qs)
          </button>
          <button
            type="button"
            onClick={() => onStartSetup('pro')}
            className="inline-flex items-center gap-2 px-4 min-h-[42px] text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Pro Mode Interview
          </button>
        </div>
      </section>

      {/* Placement Readiness + Daily Challenge & Weekly Goal */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Placement Readiness Score · {readiness.tierLabel}
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-3xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
                  {readiness.overallScore}
                </span>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">/ 100</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Strongest: <span className="font-medium text-slate-700 dark:text-slate-200">{readiness.strongestArea}</span> · Next focus:{' '}
                <span className="font-medium text-slate-700 dark:text-slate-200">{readiness.weakestArea}</span>
              </p>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('readiness')}
                className="px-3.5 min-h-[38px] text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/70 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Readiness Hub
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
            {readiness.components.map((comp) => (
              <div key={comp.key} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-slate-400 truncate pr-2">
                    {comp.label.split(' ')[0]}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {comp.hasData ? `${comp.score}%` : '—'}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 dark:bg-[#162033] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      comp.score >= 75
                        ? 'bg-emerald-500'
                        : comp.score >= 45
                        ? 'bg-blue-500'
                        : 'bg-slate-400 dark:bg-slate-600'
                    }`}
                    style={{ width: `${comp.hasData ? Math.max(6, comp.score) : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Today&apos;s Daily Challenge
                </h2>
              </div>
              <span className="text-xs font-mono tabular-nums text-amber-600 dark:text-amber-400 font-semibold">
                +{dailyChallenge.xpBonus} XP
              </span>
            </div>
            <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
              {dailyChallenge.title}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400">{dailyChallenge.description}</p>
            <div className="pt-1">
              {dailyChallenge.completedToday ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  Completed today
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onNavigate
                      ? onNavigate(dailyChallenge.targetRoute)
                      : onStartSetup('demo')
                  }
                  className="px-3.5 min-h-[36px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 cursor-pointer"
                >
                  {dailyChallenge.ctaLabel}
                </button>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Weekly Practice Goal</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {weeklyCompletedCount}/{weeklyGoal} sessions
              </span>
            </div>
            <div className="w-full h-2 bg-slate-100 dark:bg-[#162033] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${weeklyPct >= 100 ? 'bg-emerald-500' : 'bg-blue-500'}`}
                style={{ width: `${Math.max(4, weeklyPct)}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Interviews</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums mt-2">
            {loading ? '—' : analytics.completedInterviews}
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1.5">
              / {analytics.totalInterviews} started
            </span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-mono tabular-nums">
            {analytics.incompleteInterviews > 0
              ? `${analytics.incompleteInterviews} incomplete · `
              : ''}
            {completedSessions.filter((s) => s.mode === 'pro').length} Pro ·{' '}
            {completedSessions.filter((s) => s.mode === 'demo').length} Demo
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Average &amp; Highest Score
          </p>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums mt-2">
            {loading
              ? '—'
              : analytics.completedInterviews > 0
              ? `${analytics.averageScore}/100`
              : 'No data'}
          </p>
          {analytics.completedInterviews > 0 && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-mono tabular-nums">
              Best: {analytics.highestScore}/100
            </p>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Speaking Pace &amp; Coding
          </p>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums mt-2">
            {loading ? '—' : analytics.avgWpm > 0 ? `${analytics.avgWpm} WPM` : 'No pace'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-mono tabular-nums">
            {codingSubmissions.length} coding arena runs
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Questions Evaluated
          </p>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums mt-2">
            {loading ? '—' : analytics.totalQuestionsAnswered}
          </p>
          <button
            type="button"
            onClick={onOpenQuestionBank}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-500 dark:hover:text-blue-300 mt-1.5 cursor-pointer"
          >
            Manage question bank
          </button>
        </div>
      </section>

      {/* Resume ATS & Active Roadmap Quick Cards */}
      {onNavigate && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
                <FileSearch className="w-4 h-4" />
                <span>Latest Resume ATS Benchmark</span>
              </div>
              {latestAts ? (
                <>
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                    {latestAts.atsScore}/100 ATS · {latestAts.roleMatchScore}% role fit
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                    {latestAts.fileName} · {latestAts.targetRole}
                  </p>
                </>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5">
                  Upload a PDF or DOCX resume to benchmark keyword gaps and ATS compatibility.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('resume-ats')}
              className="px-3.5 min-h-[38px] text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {latestAts ? 'View Analysis' : 'Scan Resume'}
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <Compass className="w-4 h-4" />
                <span>Active Career Roadmap</span>
              </div>
              {activeRoadmap ? (
                <>
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                    {activeRoadmap.progressPercent}% complete · {activeRoadmap.durationWeeks} weeks
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                    {activeRoadmap.targetRole}
                  </p>
                </>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5">
                  Generate a week-by-week skill, project, and mock interview roadmap for your target role.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('roadmap')}
              className="px-3.5 min-h-[38px] text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {activeRoadmap ? 'Open Roadmap' : 'Build Roadmap'}
            </button>
          </div>
        </section>
      )}

      {/* Primary Charts Row: Score Trajectory & Weekly/Monthly Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Score Trajectory
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Last {chartData.length} sessions
            </span>
          </div>

          {chartData.length === 0 ? (
            <div className="h-52 flex flex-col items-center justify-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-center px-6">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-4">
                No completed sessions yet
              </p>
              <button
                type="button"
                onClick={() => onStartSetup('demo')}
                className="px-4 min-h-[40px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 cursor-pointer"
              >
                Start First Demo Interview
              </button>
            </div>
          ) : (
            <div className="h-56">
              <ScoreTrendSvg sessions={chartData} />
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Practice Activity
              </h2>
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#162033] border border-slate-200 dark:border-slate-700 rounded-lg">
              <button
                type="button"
                onClick={() => setActivityWindow('weekly')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  activityWindow === 'weekly'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Weekly
              </button>
              <button
                type="button"
                onClick={() => setActivityWindow('monthly')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  activityWindow === 'monthly'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Monthly
              </button>
            </div>
          </div>

          <ActivityBarChart buckets={activeBuckets} />
        </div>
      </section>

      {/* Skill Breakdown, Communication Progress & Category Tracks */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Skill Breakdown &amp; Communication Trend
            </h2>
            {analytics.codingPerformance.codingSessions > 0 && (
              <span className="inline-flex items-center gap-1.5 text-xs font-mono text-blue-600 dark:text-blue-400">
                <Code2 className="w-3.5 h-3.5" />
                Best Coding: {analytics.codingPerformance.highestCodingScore}%
              </span>
            )}
          </div>

          <div className="space-y-3.5">
            {(
              [
                ['Technical Relevance', analytics.skillBreakdown.relevance, 'bg-blue-500'],
                ['Keyword Coverage', analytics.skillBreakdown.keywords, 'bg-emerald-500'],
                ['Communication Clarity', analytics.skillBreakdown.communication, 'bg-sky-500'],
              ] as const
            ).map(([label, score, barColor]) => (
              <div key={label}>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{label}</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {analytics.completedInterviews > 0 ? `${score}%` : '—'}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 dark:bg-[#162033] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${barColor}`}
                    style={{ width: `${score > 0 ? Math.max(4, score) : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {analytics.communicationTrend.length >= 2 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                Communication score across last {analytics.communicationTrend.length} sessions
              </p>
              <div className="h-24">
                <CommunicationSparkSvg points={analytics.communicationTrend} />
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Track Breakdown
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {categoryAverages.length} tracks practiced
            </span>
          </div>

          {categoryAverages.length === 0 ? (
            <div className="h-44 flex items-center justify-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-500 dark:text-slate-400">
              Complete a session in any track to compare averages.
            </div>
          ) : (
            <div className="space-y-4">
              {categoryAverages.map((cat) => (
                <div key={cat.id}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate pr-3">
                      {cat.name}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {cat.avg}% · {cat.count} {cat.count === 1 ? 'run' : 'runs'}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 dark:bg-[#162033] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        cat.avg >= 75
                          ? 'bg-emerald-500'
                          : cat.avg >= 55
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`}
                      style={{ width: `${Math.max(4, cat.avg)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Engagement: Readiness Goal, Streak & Badges */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Readiness Goal &amp; Streak
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                Target average: {targetScore}/100
              </p>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 text-xs font-semibold font-mono tabular-nums">
              <Flame className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              {currentStreak}d streak
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Current Average:{' '}
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {analytics.averageScore}/100
                </span>
              </span>
              <span className="font-mono text-slate-500 dark:text-slate-400">
                {analytics.completedInterviews === 0
                  ? 'Start practicing'
                  : targetGap <= 0
                  ? 'Target reached'
                  : `${targetGap} pts to goal`}
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 dark:bg-[#162033] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  analytics.averageScore >= targetScore ? 'bg-emerald-500' : 'bg-blue-500'
                }`}
                style={{ width: `${Math.max(4, Math.min(100, analytics.averageScore))}%` }}
              />
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400">
            Longest streak:{' '}
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
              {longestStreak} days
            </span>
          </p>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Milestone Badges
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {earnedBadges.size}/{BADGE_CATALOG.length} earned
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {BADGE_CATALOG.map((badge) => {
              const unlocked = earnedBadges.has(badge.id);
              return (
                <div
                  key={badge.id}
                  className={`p-3 rounded-lg border flex items-start gap-2.5 ${
                    unlocked
                      ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700/60'
                      : 'bg-slate-50 dark:bg-[#162033] border-slate-200 dark:border-slate-800 opacity-70'
                  }`}
                >
                  <Award
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      unlocked
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {badge.label}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                      {badge.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Strongest Topics & Practice These Next */}
      {(analytics.strongestTopics.length > 0 || analytics.weakestTopics.length > 0) && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {analytics.strongestTopics.length > 0 && (
            <div
              className={`${
                analytics.weakestTopics.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12'
              } bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6`}
            >
              <div className="flex items-center justify-between gap-4 mb-4">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Strongest Topics
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">75%+ average</span>
              </div>
              <div className="space-y-3">
                {analytics.strongestTopics.map((topic) => (
                  <div
                    key={topic.categoryId}
                    className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {topic.categoryName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {topic.sessionCount} {topic.sessionCount === 1 ? 'session' : 'sessions'}
                      </p>
                    </div>
                    <span className="text-sm font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                      {topic.avgScore}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {analytics.weakestTopics.length > 0 && (
            <div
              className={`${
                analytics.strongestTopics.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'
              } bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6`}
            >
              <div className="flex items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Practice These Next
                  </h2>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Tracks scoring below 80% average
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {analytics.weakestTopics.map((topic) => (
                  <div
                    key={topic.categoryId}
                    className="p-4 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-700/80 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {topic.categoryName}
                        </p>
                        <span className="text-xs font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400 shrink-0">
                          {topic.avgScore}%
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                        Focus:{' '}
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {topic.weakDimension}
                        </span>{' '}
                        ({topic.sessionCount} {topic.sessionCount === 1 ? 'run' : 'runs'})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartSetup('pro', topic.categoryId)}
                      className="w-full px-3 min-h-[38px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 cursor-pointer"
                    >
                      Practice Track
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

const formatShortChartDate = (ts: unknown): string => {
  const ms = getMillis(ts);
  if (!ms) return 'Now';
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const ScoreTrendSvg: React.FC<{ sessions: InterviewSession[] }> = ({ sessions }) => {
  const width = 560;
  const height = 200;
  const padX = 40;
  const padY = 22;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const points = sessions.map((s, idx) => {
    const x = sessions.length === 1 ? padX + plotW / 2 : padX + (idx / (sessions.length - 1)) * plotW;
    const y = padY + plotH - (Math.max(0, Math.min(100, s.overallScore)) / 100) * plotH;
    return { x, y, score: s.overallScore, label: formatShortChartDate(s.createdAt) };
  });

  const polyline = points.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPath =
    points.length > 1
      ? `M ${points[0].x},${padY + plotH} L ${points.map((p) => `${p.x},${p.y}`).join(' L ')} L ${
          points[points.length - 1].x
        },${padY + plotH} Z`
      : '';

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-full"
      role="img"
      aria-label="Session score trend chart"
    >
      {[0, 25, 50, 75, 100].map((tick) => {
        const y = padY + plotH - (tick / 100) * plotH;
        return (
          <g key={tick}>
            <line
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              className="stroke-slate-200 dark:stroke-slate-800"
              strokeWidth="1"
            />
            <text
              x={padX - 8}
              y={y + 4}
              textAnchor="end"
              className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
            >
              {tick}
            </text>
          </g>
        );
      })}
      {areaPath && <path d={areaPath} fill="#3b82f6" fillOpacity="0.14" />}
      {points.length > 1 && (
        <polyline fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeLinejoin="round" points={polyline} />
      )}
      {points.map((p, idx) => (
        <g key={idx}>
          <circle
            cx={p.x}
            cy={p.y}
            r="4.5"
            fill="#3b82f6"
            className="stroke-white dark:stroke-slate-900"
            strokeWidth="2"
          />
          <text
            x={p.x}
            y={height - 4}
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
          >
            {p.label}
          </text>
        </g>
      ))}
    </svg>
  );
};

const CommunicationSparkSvg: React.FC<{
  points: Array<{ label: string; communicationScore: number }>;
}> = ({ points }) => {
  const width = 420;
  const height = 84;
  const padX = 28;
  const padY = 12;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2 - 14;

  const coords = points.map((p, idx) => {
    const x = points.length === 1 ? padX + plotW / 2 : padX + (idx / (points.length - 1)) * plotW;
    const y = padY + plotH - (Math.max(0, Math.min(100, p.communicationScore)) / 100) * plotH;
    return { x, y, score: p.communicationScore, label: p.label };
  });

  const line = coords.map((c) => `${c.x},${c.y}`).join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-full"
      role="img"
      aria-label="Communication trend chart"
    >
      <line
        x1={padX}
        y1={padY + plotH / 2}
        x2={width - padX}
        y2={padY + plotH / 2}
        className="stroke-slate-200 dark:stroke-slate-800"
        strokeWidth="1"
      />
      <polyline fill="none" stroke="#0ea5e9" strokeWidth="2" strokeLinejoin="round" points={line} />
      {coords.map((c, i) => (
        <g key={i}>
          <circle
            cx={c.x}
            cy={c.y}
            r="3.5"
            fill="#0ea5e9"
            className="stroke-white dark:stroke-slate-900"
            strokeWidth="1.5"
          />
          <text
            x={c.x}
            y={height - 2}
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-[9px] font-mono"
          >
            {c.label}
          </text>
        </g>
      ))}
    </svg>
  );
};

const ActivityBarChart: React.FC<{ buckets: ActivityBucket[] }> = ({ buckets }) => {
  const maxCount = Math.max(1, ...buckets.map((b) => b.count));
  const totalCount = buckets.reduce((sum, b) => sum + b.count, 0);

  return (
    <div className="space-y-4">
      <div className="h-44 flex items-end justify-between gap-2 pt-4">
        {buckets.map((bucket) => {
          const heightPct =
            bucket.count > 0 ? Math.max(16, Math.round((bucket.count / maxCount) * 100)) : 6;
          return (
            <div
              key={bucket.label}
              className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
            >
              <span className="text-[10px] font-mono tabular-nums text-slate-700 dark:text-slate-300">
                {bucket.count > 0 ? bucket.count : ''}
              </span>
              <div className="w-full max-w-[34px] h-28 flex items-end bg-slate-100 dark:bg-[#162033] rounded-md overflow-hidden p-0.5">
                <div
                  className={`w-full rounded-sm transition-all ${
                    bucket.count > 0 ? 'bg-blue-500' : 'bg-slate-200 dark:bg-slate-800'
                  }`}
                  style={{ height: `${heightPct}%` }}
                  title={`${bucket.label}: ${bucket.count} session(s)${
                    bucket.avgScore > 0 ? ` · avg ${bucket.avgScore}%` : ''
                  }`}
                />
              </div>
              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-full">
                {bucket.label}
              </span>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
        <span>Total in window</span>
        <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
          {totalCount} {totalCount === 1 ? 'completed session' : 'completed sessions'}
        </span>
      </div>
    </div>
  );
};
