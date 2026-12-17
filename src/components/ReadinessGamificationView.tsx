import React, { useMemo, useState } from 'react';
import { AlertCircle, Award, CheckCircle2 } from 'lucide-react';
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
        <h1 className="text-xl font-bold text-ink">
          Placement Readiness &amp; Gamification
        </h1>
      </div>

      {/* Placement Readiness Weighted Dashboard */}
      <section className="bg-surface border border-line rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-line pb-5">
          <div>
            <p className="text-xs font-medium text-accent">
              {readiness.tierLabel}, {profile.targetRole}
            </p>
            <h2 className="text-lg font-bold text-ink mt-0.5">
              Placement Readiness Score
            </h2>
          </div>
          <div className="flex items-baseline gap-2 shrink-0">
            <span className="text-4xl font-bold font-mono tabular-nums text-accent">
              {readiness.overallScore}
            </span>
            <span className="text-sm font-mono text-muted">/ 100</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {readiness.components.map((comp) => (
            <div
              key={comp.key}
              className="p-4 rounded-lg bg-canvas border border-line space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-ink">
                  {comp.label} ({comp.weightPercent}%)
                </span>
                <span className="font-mono tabular-nums font-bold text-ink">
                  {comp.score}%
                </span>
              </div>
              <div className="w-full h-2 bg-surface border border-line rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    comp.score >= 75
                      ? 'bg-accent'
                      : comp.score >= 45
                      ? 'bg-accent/70'
                      : 'bg-muted'
                  }`}
                  style={{ width: `${comp.score}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="p-3.5 rounded-lg bg-canvas border border-line text-[11px] text-muted space-y-1">
          <p>
            <strong className="text-ink">Formula:</strong>{' '}
            {readiness.formulaSummary}
          </p>
        </div>
      </section>

      {/* XP, Level, Weekly Goal & Daily Challenge */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-surface border border-line rounded-xl p-6 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-line">
            <h2 className="text-lg font-bold text-ink tracking-tight">
              Level {xpInfo.level} Candidate
            </h2>
            <span className="px-2.5 py-1 rounded-md bg-accent/10 border border-accent/25 text-xs font-mono tabular-nums font-semibold text-accent shrink-0">
              {profile.currentStreakDays || 0}d streak
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3.5">
            <div className="p-3.5 rounded-lg bg-canvas border border-line space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-muted">
                  Progress to Level {xpInfo.level + 1}
                </span>
                <span className="font-mono tabular-nums font-semibold text-ink">
                  {xpInfo.currentLevelXp} / {xpInfo.nextLevelXp} XP
                </span>
              </div>
              <div className="w-full h-2.5 bg-surface border border-line rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.round((xpInfo.currentLevelXp / Math.max(1, xpInfo.nextLevelXp)) * 100))}%`,
                  }}
                />
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-canvas border border-line space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-muted">
                  Weekly Mock Session Goal
                </span>
                <span className="font-mono tabular-nums font-semibold text-ink">
                  {weeklyCompletedCount} / {weeklyGoal} sessions
                </span>
              </div>
              <div className="w-full h-2.5 bg-surface border border-line rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.round((weeklyCompletedCount / Math.max(1, weeklyGoal)) * 100))}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 bg-surface border border-line rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                Today&apos;s Daily Challenge
              </span>
              <span className="text-xs font-mono font-semibold text-accent">
                +{dailyChallenge.xpBonus} XP Bonus
              </span>
            </div>
            <h2 className="text-base font-bold text-ink">
              {dailyChallenge.title}
            </h2>
            <p className="text-xs text-muted leading-relaxed">
              {dailyChallenge.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
            <button
              type="button"
              onClick={() => onNavigate(dailyChallenge.targetRoute)}
              className="px-4 py-2 min-h-[38px] text-xs font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 cursor-pointer"
            >
              {dailyChallenge.ctaLabel}
            </button>
            {dailyChallenge.completedToday && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Completed today</span>
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Badges */}
      <section className="bg-surface border border-line rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-ink">
              Achievement Badges
            </h2>
          </div>
          <span className="text-xs font-mono text-muted">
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
                    ? 'bg-accent/10 border-accent/40'
                    : 'bg-canvas border-line opacity-70'
                }`}
              >
                <Award
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    unlocked ? 'text-accent' : 'text-muted'
                  }`}
                />
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-ink">
                      {badge.label}
                    </p>
                    <span className="text-[10px] font-mono text-accent">
                      +{badge.xpReward} XP
                    </span>
                  </div>
                  <p className="text-[11px] text-muted mt-0.5">
                    {badge.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Opt-In Community Leaderboard */}
      <section className="bg-surface border border-line rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-line pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-ink">
                Opt-In Candidate Leaderboard
              </h2>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={optedIn}
              disabled={savingOptIn}
              onChange={(e) => void handleToggleOptIn(e.target.checked)}
              className="rounded border-line accent-accent disabled:opacity-60"
            />
            <span>{savingOptIn ? 'Saving...' : 'Share my score on leaderboard'}</span>
          </label>
        </div>

        {optInError && (
          <div className="p-3 rounded-lg bg-canvas border border-line text-xs text-ink flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-accent" />
              <span>{optInError}</span>
            </div>
            <button
              type="button"
              onClick={() => setOptInError(null)}
              className="font-semibold text-accent hover:underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {leaderboardEntries.length === 0 ? (
          <p className="text-xs text-muted py-4 text-center">
            No opted-in leaderboard entries yet. Enable sharing above to appear on the rankings.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="py-2 pr-3 font-medium">Rank</th>
                  <th className="py-2 px-3 font-medium">Candidate</th>
                  <th className="py-2 px-3 font-medium">Target Role</th>
                  <th className="py-2 px-3 text-right font-medium">Level</th>
                  <th className="py-2 px-3 text-right font-medium">Readiness</th>
                  <th className="py-2 pl-3 text-right font-medium">XP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {leaderboardEntries.map((entry, idx) => {
                  const isYou = entry.uid === profile.uid;
                  return (
                    <tr
                      key={entry.uid}
                      className={isYou ? 'bg-accent/10 font-semibold' : ''}
                    >
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-muted">
                        #{idx + 1}
                      </td>
                      <td className="py-2.5 px-3 text-ink">
                        {entry.displayName} {isYou ? '(You)' : ''}
                      </td>
                      <td className="py-2.5 px-3 text-muted">
                        {entry.targetRole}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-ink">
                        L{entry.level}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-accent">
                        {entry.readinessScore}/100
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-accent">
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
