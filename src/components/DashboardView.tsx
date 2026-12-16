import React, { useMemo, useState } from 'react';
import {
  Award,
  Code2,
  Flame,
  Play,
  Plus,
  Target,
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

  // Recent 8 completed sessions chronological for trajectory chart
  const chartData = useMemo(() => [...completedSessions].slice(0, 8).reverse(), [completedSessions]);

  const targetScore = profile.targetScore ?? 75;
  const currentStreak = profile.currentStreakDays ?? 0;
  const earnedBadges = new Set(profile.badges || []);
  const targetGap = targetScore - analytics.averageScore;

  const activeBuckets =
    activityWindow === 'weekly' ? analytics.weeklyActivity : analytics.monthlyActivity;

  const latestAts = resumeAnalyses[0] || null;
  const activeRoadmap = careerRoadmaps[0] || null;

  return (
    <div className="space-y-6">
      {/* Welcome & Quick Mode Actions */}
      <section className="bg-surface border border-line rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight">
            Welcome back, {profile.displayName.split(' ')[0]}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('coding')}
              className="inline-flex items-center gap-2 px-4 min-h-[42px] text-sm font-medium text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Code2 className="w-4 h-4 text-accent" />
              Coding Studio
            </button>
          )}
          <button
            type="button"
            onClick={() => onStartSetup('demo')}
            className="inline-flex items-center gap-2 px-4 min-h-[42px] text-sm font-medium text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4 text-accent" />
            Demo Mode (2 Qs)
          </button>
          <button
            type="button"
            onClick={() => onStartSetup('pro')}
            className="inline-flex items-center gap-2 px-4 min-h-[42px] text-sm font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Pro Mode Interview
          </button>
        </div>
      </section>

      {/* Placement Readiness */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-12 bg-surface border border-line rounded-xl p-4 flex flex-col justify-between gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-bold font-mono tabular-nums text-accent">
                {readiness.overallScore}
              </span>
              <span className="text-xs font-mono text-muted">/ 100</span>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('readiness')}
                className="px-3 py-1.5 text-xs font-semibold text-accent bg-accent/10 border border-accent/40 rounded-lg hover:bg-accent/20 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Readiness Hub
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {readiness.components.map((comp) => (
              <div key={comp.key} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted truncate pr-2">
                    {comp.label.split(' ')[0]}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-ink">
                    {comp.hasData ? `${comp.score}%` : '—'}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-canvas rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      comp.score >= 75
                        ? 'bg-accent'
                        : comp.score >= 45
                        ? 'bg-accent/70'
                        : 'bg-muted/40'
                    }`}
                    style={{ width: `${comp.hasData ? Math.max(6, comp.score) : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface border border-line rounded-xl p-5">
          <p className="text-xs font-medium text-muted">Total Interviews</p>
          <p className="text-2xl font-bold text-ink font-mono tabular-nums mt-2">
            {loading ? '—' : analytics.completedInterviews}
            <span className="text-xs font-normal text-muted ml-1.5">
              / {analytics.totalInterviews} started
            </span>
          </p>
          <p className="text-xs text-muted mt-1.5 font-mono tabular-nums">
            {analytics.incompleteInterviews > 0
              ? `${analytics.incompleteInterviews} incomplete, `
              : ''}
            {completedSessions.filter((s) => s.mode === 'pro').length} Pro,{' '}
            {completedSessions.filter((s) => s.mode === 'demo').length} Demo
          </p>
        </div>

        <div className="bg-surface border border-line rounded-xl p-5">
          <p className="text-xs font-medium text-muted">
            Average &amp; Highest Score
          </p>
          <p className="text-2xl font-bold text-ink font-mono tabular-nums mt-2">
            {loading
              ? '—'
              : analytics.completedInterviews > 0
              ? `${analytics.averageScore}/100`
              : 'No data'}
          </p>
          {analytics.completedInterviews > 0 && (
            <p className="text-xs text-muted mt-1.5 font-mono tabular-nums">
              Best: {analytics.highestScore}/100
            </p>
          )}
        </div>

        <div className="bg-surface border border-line rounded-xl p-5">
          <p className="text-xs font-medium text-muted">
            Speaking Pace &amp; Coding
          </p>
          <p className="text-2xl font-bold text-ink font-mono tabular-nums mt-2">
            {loading ? '—' : analytics.avgWpm > 0 ? `${analytics.avgWpm} WPM` : 'No pace'}
          </p>
          <p className="text-xs text-muted mt-1.5 font-mono tabular-nums">
            {codingSubmissions.length} coding arena runs
          </p>
        </div>

        <div className="bg-surface border border-line rounded-xl p-5">
          <p className="text-xs font-medium text-muted">
            Questions Evaluated
          </p>
          <p className="text-2xl font-bold text-ink font-mono tabular-nums mt-2">
            {loading ? '—' : analytics.totalQuestionsAnswered}
          </p>
          <button
            type="button"
            onClick={onOpenQuestionBank}
            className="text-xs font-medium text-accent hover:opacity-85 mt-1.5 cursor-pointer"
          >
            Manage question bank
          </button>
        </div>
      </section>

      {/* Resume ATS & Active Roadmap Quick Cards */}
      {onNavigate && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-surface border border-line rounded-xl p-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-accent">
                <span>Latest Resume ATS Benchmark</span>
              </div>
              {latestAts && (
                <>
                  <p className="text-lg font-bold font-mono tabular-nums text-ink mt-1">
                    {latestAts.atsScore}/100 ATS, {latestAts.roleMatchScore}% role fit
                  </p>
                  <p className="text-xs text-muted truncate mt-0.5">
                    {latestAts.fileName} — {latestAts.targetRole}
                  </p>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('resume-ats')}
              className="px-3.5 min-h-[38px] text-xs font-semibold text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {latestAts ? 'View Analysis' : 'Scan Resume'}
            </button>
          </div>

          <div className="bg-surface border border-line rounded-xl p-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-accent">
                <span>Active Career Roadmap</span>
              </div>
              {activeRoadmap && (
                <>
                  <p className="text-lg font-bold font-mono tabular-nums text-ink mt-1">
                    {activeRoadmap.progressPercent}% complete, {activeRoadmap.durationWeeks} weeks
                  </p>
                  <p className="text-xs text-muted truncate mt-0.5">
                    {activeRoadmap.targetRole}
                  </p>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('roadmap')}
              className="px-3.5 min-h-[38px] text-xs font-semibold text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {activeRoadmap ? 'Open Roadmap' : 'Build Roadmap'}
            </button>
          </div>
        </section>
      )}

      {/* Primary Charts Row: Score Trajectory & Weekly/Monthly Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-surface border border-line rounded-xl p-4">
          <div className="flex items-center justify-between gap-3 mb-2.5">
            <h2 className="text-sm font-semibold text-ink">
              Score Trajectory
            </h2>
          </div>

          {chartData.length === 0 ? (
            <div className="h-32 flex flex-col items-center justify-center border border-dashed border-line rounded-lg text-center px-4">
              <p className="text-xs font-medium text-muted mb-2.5">
                No completed sessions yet
              </p>
              <button
                type="button"
                onClick={() => onStartSetup('demo')}
                className="px-3 py-1.5 text-xs font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 cursor-pointer"
              >
                Start First Demo Interview
              </button>
            </div>
          ) : (
            <div className="h-36">
              <ScoreTrendSvg sessions={chartData} />
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-surface border border-line rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h2 className="text-sm font-semibold text-ink">
              Practice Activity
            </h2>
            <div className="inline-flex items-center gap-1 p-0.5 bg-canvas border border-line rounded-lg">
              <button
                type="button"
                onClick={() => setActivityWindow('weekly')}
                className={`px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                  activityWindow === 'weekly'
                    ? 'bg-accent text-on-accent'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Weekly
              </button>
              <button
                type="button"
                onClick={() => setActivityWindow('monthly')}
                className={`px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                  activityWindow === 'monthly'
                    ? 'bg-accent text-on-accent'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Monthly
              </button>
            </div>
          </div>

          <ActivityBarChart buckets={activeBuckets} />
        </div>
      </section>

      {/* Skill Breakdown & Communication Progress */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-12 bg-surface border border-line rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-ink">
              Skill Breakdown &amp; Communication Trend
            </h2>
            {analytics.codingPerformance.codingSessions > 0 && (
              <span className="inline-flex items-center gap-1.5 text-xs font-mono text-accent">
                <Code2 className="w-3.5 h-3.5" />
                Best Coding: {analytics.codingPerformance.highestCodingScore}%
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                ['Technical Relevance', analytics.skillBreakdown.relevance, 'bg-accent'],
                ['Keyword Coverage', analytics.skillBreakdown.keywords, 'bg-accent/80'],
                ['Communication Clarity', analytics.skillBreakdown.communication, 'bg-accent/60'],
              ] as const
            ).map(([label, score, barColor]) => (
              <div key={label}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-muted">{label}</span>
                  <span className="font-mono tabular-nums font-semibold text-ink">
                    {analytics.completedInterviews > 0 ? `${score}%` : '—'}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-canvas rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${barColor}`}
                    style={{ width: `${score > 0 ? Math.max(4, score) : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {analytics.communicationTrend.length >= 2 && (
            <div className="pt-2 border-t border-line">
              <p className="text-[11px] text-muted mb-1.5">
                Communication score across last {analytics.communicationTrend.length} sessions
              </p>
              <div className="h-16">
                <CommunicationSparkSvg points={analytics.communicationTrend} />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Engagement: Readiness Goal, Streak & Badges */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-surface border border-line rounded-xl p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-ink">
              Readiness Goal &amp; Streak
            </h2>
            <div className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-accent/10 border border-accent/40 text-accent text-[11px] font-semibold font-mono tabular-nums">
              <Flame className="w-3 h-3 text-accent" />
              {currentStreak}d streak
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-medium text-muted">
                Current Average:{' '}
                <span className="font-mono font-semibold text-ink">
                  {analytics.averageScore}/100
                </span>
              </span>
              <span className="font-mono text-muted">
                {analytics.completedInterviews === 0
                  ? 'Start practicing'
                  : targetGap <= 0
                  ? 'Target reached'
                  : `${targetGap} pts to goal`}
              </span>
            </div>
            <div className="w-full h-1.5 bg-canvas rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all bg-accent"
                style={{ width: `${Math.max(4, Math.min(100, analytics.averageScore))}%` }}
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-surface border border-line rounded-xl p-4">
          <div className="flex items-center justify-between gap-3 mb-2.5">
            <div className="flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-accent" />
              <h2 className="text-sm font-semibold text-ink">
                Milestone Badges
              </h2>
            </div>
            <span className="text-[11px] font-mono text-muted">
              {earnedBadges.size}/{BADGE_CATALOG.length} earned
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {BADGE_CATALOG.map((badge) => {
              const unlocked = earnedBadges.has(badge.id);
              return (
                <div
                  key={badge.id}
                  className={`p-2 rounded-lg border flex items-start gap-2 ${
                    unlocked
                      ? 'bg-accent/10 border-accent/40'
                      : 'bg-canvas border-line opacity-70'
                  }`}
                >
                  <Award
                    className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                      unlocked
                        ? 'text-accent'
                        : 'text-muted'
                    }`}
                  />
                  <div>
                    <p className="text-[11px] font-semibold text-ink leading-tight">
                      {badge.label}
                    </p>
                    <p className="text-[10px] text-muted mt-0.5 leading-snug">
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
              } bg-surface border border-line rounded-xl p-6`}
            >
              <div className="flex items-center justify-between gap-4 mb-4">
                <h2 className="text-base font-semibold text-ink">
                  Strongest Topics
                </h2>
                <span className="text-xs text-muted">75%+ average</span>
              </div>
              <div className="space-y-3">
                {analytics.strongestTopics.map((topic) => (
                  <div
                    key={topic.categoryId}
                    className="p-3.5 rounded-lg bg-canvas border border-line flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink truncate">
                        {topic.categoryName}
                      </p>
                      <p className="text-xs text-muted">
                        {topic.sessionCount} {topic.sessionCount === 1 ? 'session' : 'sessions'}
                      </p>
                    </div>
                    <span className="text-sm font-mono tabular-nums font-bold text-accent shrink-0">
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
              } bg-surface border border-line rounded-xl p-6`}
            >
              <div className="flex items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-accent" />
                  <h2 className="text-base font-semibold text-ink">
                    Practice These Next
                  </h2>
                </div>
                <span className="text-xs text-muted">
                  Tracks scoring below 80% average
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {analytics.weakestTopics.map((topic) => (
                  <div
                    key={topic.categoryId}
                    className="p-4 rounded-lg bg-canvas border border-line flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-ink truncate">
                          {topic.categoryName}
                        </p>
                        <span className="text-xs font-mono tabular-nums font-bold text-ink shrink-0">
                          {topic.avgScore}%
                        </span>
                      </div>
                      <p className="text-xs text-muted mt-1">
                        Focus:{' '}
                        <span className="font-medium text-ink">
                          {topic.weakDimension}
                        </span>{' '}
                        ({topic.sessionCount} {topic.sessionCount === 1 ? 'run' : 'runs'})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartSetup('pro', topic.categoryId)}
                      className="w-full px-3 min-h-[38px] text-xs font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 cursor-pointer"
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
              className="stroke-line"
              strokeWidth="1"
            />
            <text
              x={padX - 8}
              y={y + 4}
              textAnchor="end"
              className="fill-muted text-[10px] font-mono"
            >
              {tick}
            </text>
          </g>
        );
      })}
      {areaPath && <path d={areaPath} fill="var(--accent)" fillOpacity="0.14" />}
      {points.length > 1 && (
        <polyline fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" points={polyline} />
      )}
      {points.map((p, idx) => (
        <g key={idx}>
          <circle
            cx={p.x}
            cy={p.y}
            r="4.5"
            fill="var(--accent)"
            className="stroke-surface"
            strokeWidth="2"
          />
          <text
            x={p.x}
            y={height - 4}
            textAnchor="middle"
            className="fill-muted text-[10px] font-mono"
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
        className="stroke-line"
        strokeWidth="1"
      />
      <polyline fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" points={line} />
      {coords.map((c, i) => (
        <g key={i}>
          <circle
            cx={c.x}
            cy={c.y}
            r="3.5"
            fill="var(--accent)"
            className="stroke-surface"
            strokeWidth="1.5"
          />
          <text
            x={c.x}
            y={height - 2}
            textAnchor="middle"
            className="fill-muted text-[9px] font-mono"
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

  return (
    <div className="space-y-2">
      <div className="h-28 flex items-end justify-between gap-1.5 pt-2">
        {buckets.map((bucket) => {
          const heightPct =
            bucket.count > 0 ? Math.max(16, Math.round((bucket.count / maxCount) * 100)) : 6;
          return (
            <div
              key={bucket.label}
              className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
            >
              <span className="text-[10px] font-mono tabular-nums text-ink">
                {bucket.count > 0 ? bucket.count : ''}
              </span>
              <div className="w-full max-w-[26px] h-16 flex items-end bg-canvas rounded-md overflow-hidden p-0.5">
                <div
                  className={`w-full rounded-sm transition-all ${
                    bucket.count > 0 ? 'bg-accent' : 'bg-line'
                  }`}
                  style={{ height: `${heightPct}%` }}
                  title={`${bucket.label}: ${bucket.count} session(s)${
                    bucket.avgScore > 0 ? `, avg ${bucket.avgScore}%` : ''
                  }`}
                />
              </div>
              <span className="text-[10px] font-mono text-muted truncate max-w-full">
                {bucket.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
