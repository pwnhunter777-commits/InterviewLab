import React, { useMemo, useState } from 'react';
import { AlertCircle, Award, Flame, ShieldCheck, Target, Trophy, Zap } from 'lucide-react';
import {
  CareerRoadmap,
  CoachSession,
  CodingSubmission,
  InterviewSession,
  LeaderboardEntry,
  ResumeAtsAnalysis,
  UserProfile,
} from '../types/interview';
import {
  BADGE_CATALOG,
  computePlacementReadiness,
  computeXpFromActivity,
  getDailyChallenge,
  getLocalDateYmd,
  parseTimestampMs,
} from '../utils/interviewAnalytics';

interface ReadinessGamificationViewProps {
  profile: UserProfile;
  sessions: InterviewSession[];
  codingSubmissions: CodingSubmission[];
  resumeAnalyses: ResumeAtsAnalysis[];
  coachSessions: CoachSession[];
  roadmaps: CareerRoadmap[];
  leaderboardEntries: LeaderboardEntry[];
  onNavigate: (
    route: 'setup' | 'coding' | 'resume-ats' | 'coach' | 'roadmap' | 'profile'
  ) => void;
  onToggleLeaderboardOptIn: (optIn: boolean) => Promise<void>;
}

export const ReadinessGamificationView: React.FC<ReadinessGamificationViewProps> = ({
  profile,
  sessions,
  codingSubmissions,
  resumeAnalyses,
  coachSessions,
  roadmaps,
  leaderboardEntries,
  onNavigate,
  onToggleLeaderboardOptIn,
}) => {
  const [savingOptIn, setSavingOptIn] = useState(false);
  const [optInError, setOptInError] = useState<string | null>(null);

  const handleToggleOptIn = async (checked: boolean) => {
    setOptInError(null);
    setSavingOptIn(true);
    try {
      await onToggleLeaderboardOptIn(checked);
    } catch (err) {
      setOptInError(err instanceof Error ? err.message : 'Failed to update leaderboard preference.');
    } finally {
      setSavingOptIn(false);
    }
  };

  const readiness = useMemo(
    () =>
      computePlacementReadiness({
        profile,
        sessions,
        codingSubmissions,
        resumeAnalyses,
        roadmaps,
      }),
    [codingSubmissions, profile, resumeAnalyses, roadmaps, sessions]
  );

  const xpInfo = useMemo(
    () =>
      computeXpFromActivity({
        sessions,
        codingSubmissions,
        resumeAnalyses,
        coachSessions,
        roadmaps,
        longestStreakDays: profile.longestStreakDays || 0,
      }),
    [coachSessions, codingSubmissions, profile.longestStreakDays, resumeAnalyses, roadmaps, sessions]
  );

  const dailyChallenge = useMemo(
    () =>
      getDailyChallenge({
        sessions,
        codingSubmissions,
        resumeAnalyses,
        coachSessions,
        roadmaps,
      }),
    [coachSessions, codingSubmissions, resumeAnalyses, roadmaps, sessions]
  );

  const weeklyCompletedCount = useMemo(() => {
    const now = new Date();
    const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime();
    return sessions.filter((s) => {
      if (s.status !== 'completed') return false;
      const ms = parseTimestampMs(s.createdAt);
      if (ms !== null) return ms >= weekAgo;
      return profile.lastPracticeDate === getLocalDateYmd(now);
    }).length;
  }, [profile.lastPracticeDate, sessions]);

  const weeklyGoal = profile.weeklyGoalSessions ?? 5;
  const earnedBadges = new Set(profile.badges || []);
  const optedIn = Boolean(profile.preferences?.leaderboardOptIn);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Placement Readiness &amp; Gamification
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Track your weighted readiness score, XP progression, daily challenge, milestone badges, and opt-in rankings.
        </p>
      </div>

      {/* Placement Readiness Weighted Dashboard */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div>
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
              {readiness.tierLabel} · {profile.targetRole}
            </p>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              Placement Readiness Score
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Strongest: <span className="font-medium text-slate-800 dark:text-slate-200">{readiness.strongestArea}</span> · Next focus:{' '}
              <span className="font-medium text-slate-800 dark:text-slate-200">{readiness.weakestArea}</span>
            </p>
          </div>
          <div className="flex items-baseline gap-2 shrink-0">
            <span className="text-4xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
              {readiness.overallScore}
            </span>
            <span className="text-sm font-mono text-slate-500 dark:text-slate-400">/ 100</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {readiness.components.map((comp) => (
            <div
              key={comp.key}
              className="p-4 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-800 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {comp.label} ({comp.weightPercent}%)
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                  {comp.score}%
                </span>
              </div>
              <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    comp.score >= 75
                      ? 'bg-emerald-500'
                      : comp.score >= 45
                      ? 'bg-blue-500'
                      : 'bg-amber-500'
                  }`}
                  style={{ width: `${comp.score}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{comp.detail}</p>
            </div>
          ))}
        </div>

        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0d1424] border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
          <p>
            <strong className="text-slate-800 dark:text-slate-200">Formula:</strong>{' '}
            {readiness.formulaSummary}
          </p>
          <p>{readiness.disclaimer}</p>
        </div>
      </section>

      {/* XP, Level, Weekly Goal & Daily Challenge */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Zap className="w-5 h-5 text-amber-500" />
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Level {xpInfo.level} Candidate
                </h2>
                <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {xpInfo.totalXp.toLocaleString()} Total XP
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-mono font-semibold text-amber-600 dark:text-amber-400">
              <Flame className="w-4 h-4" />
              <span>{profile.currentStreakDays || 0}d streak</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-400">Progress to Level {xpInfo.level + 1}</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {xpInfo.currentLevelXp} / {xpInfo.nextLevelXp} XP
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-200 dark:bg-[#162033] rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-500 rounded-full"
                style={{ width: `${Math.round((xpInfo.currentLevelXp / xpInfo.nextLevelXp) * 100)}%` }}
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-400">Weekly Mock Session Goal</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {weeklyCompletedCount} / {weeklyGoal} sessions
              </span>
            </div>
            <div className="w-full h-2 bg-slate-200 dark:bg-[#162033] rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full"
                style={{ width: `${Math.min(100, Math.round((weeklyCompletedCount / Math.max(1, weeklyGoal)) * 100))}%` }}
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                <Target className="w-4 h-4" />
                Today&apos;s Daily Challenge
              </span>
              <span className="text-xs font-mono font-semibold text-amber-600 dark:text-amber-400">
                +{dailyChallenge.xpBonus} XP Bonus
              </span>
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {dailyChallenge.title}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {dailyChallenge.description}
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <span
              className={`text-xs font-semibold ${
                dailyChallenge.completedToday
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {dailyChallenge.completedToday ? 'Completed Today' : 'Pending Today'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate(dailyChallenge.targetRoute)}
              className="px-4 py-2 min-h-[38px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 cursor-pointer"
            >
              {dailyChallenge.ctaLabel}
            </button>
          </div>
        </div>
      </section>

      {/* Badges */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-blue-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Achievement Badges
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {earnedBadges.size}/{BADGE_CATALOG.length} unlocked
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {BADGE_CATALOG.map((badge) => {
            const unlocked = earnedBadges.has(badge.id);
            return (
              <div
                key={badge.id}
                className={`p-3.5 rounded-lg border flex items-start gap-2.5 ${
                  unlocked
                    ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-700/60'
                    : 'bg-slate-50 dark:bg-[#162033] border-slate-200 dark:border-slate-800 opacity-70'
                }`}
              >
                <Award
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    unlocked ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                  }`}
                />
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {badge.label}
                    </p>
                    <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400">
                      +{badge.xpReward} XP
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                    {badge.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Opt-In Community Leaderboard */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Opt-In Candidate Leaderboard
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              Shares only display name, target role, XP, level, readiness score, and streak—never email or transcripts.
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={optedIn}
              disabled={savingOptIn}
              onChange={(e) => void handleToggleOptIn(e.target.checked)}
              className="rounded border-slate-400 dark:border-slate-600 text-blue-600 focus:ring-blue-500 disabled:opacity-60"
            />
            <span>{savingOptIn ? 'Saving...' : 'Share my score on leaderboard'}</span>
          </label>
        </div>

        {optInError && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{optInError}</span>
            </div>
            <button
              type="button"
              onClick={() => setOptInError(null)}
              className="font-semibold hover:underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {leaderboardEntries.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            No opted-in leaderboard entries yet. Enable sharing above to appear on the rankings.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">Rank</th>
                  <th className="py-2 px-3 font-medium">Candidate</th>
                  <th className="py-2 px-3 font-medium">Target Role</th>
                  <th className="py-2 px-3 text-right font-medium">Level</th>
                  <th className="py-2 px-3 text-right font-medium">Readiness</th>
                  <th className="py-2 pl-3 text-right font-medium">XP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {leaderboardEntries.map((entry, idx) => {
                  const isYou = entry.uid === profile.uid;
                  return (
                    <tr
                      key={entry.uid}
                      className={isYou ? 'bg-blue-50 dark:bg-blue-950/30 font-semibold' : ''}
                    >
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        #{idx + 1}
                      </td>
                      <td className="py-2.5 px-3 text-slate-900 dark:text-slate-100">
                        {entry.displayName} {isYou ? '(You)' : ''}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                        {entry.targetRole}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        L{entry.level}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        {entry.readinessScore}/100
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-blue-600 dark:text-blue-400">
                        {entry.xp.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
