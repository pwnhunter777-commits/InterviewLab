import React, { useState } from 'react';
import { Moon, Plus, Sun, UserCheck, X } from 'lucide-react';
import {
  DifficultyTier,
  ExperienceLevel,
  InterviewerPersonality,
  InterviewLanguage,
  ResumeSummary,
  ThemeMode,
  UserPreferences,
  UserProfile,
} from '../types/interview';
import { LANGUAGE_LIST } from '../data/languages';
import { INTERVIEWER_PERSONALITIES } from '../data/rolePacks';
import { ResumeUploadPanel } from './ResumeUploadPanel';

const AVATAR_PRESETS = [
  { id: 'avatar:blue', label: 'Cobalt', bgClass: 'bg-blue-600' },
  { id: 'avatar:emerald', label: 'Emerald', bgClass: 'bg-emerald-600' },
  { id: 'avatar:violet', label: 'Violet', bgClass: 'bg-violet-600' },
  { id: 'avatar:amber', label: 'Amber', bgClass: 'bg-amber-600' },
  { id: 'avatar:rose', label: 'Rose', bgClass: 'bg-rose-600' },
  { id: 'avatar:slate', label: 'Slate', bgClass: 'bg-slate-700' },
];

interface ProfileSetupViewProps {
  initialName: string;
  email: string;
  existingProfile?: UserProfile | null;
  onSave: (data: {
    displayName: string;
    targetRole: string;
    experienceLevel: ExperienceLevel;
    preferredLanguage: InterviewLanguage;
    targetScore: number;
    education?: string;
    skills?: string[];
    avatarUrl?: string;
    weeklyGoalSessions?: number;
    preferences?: UserPreferences;
    resumeSummary?: ResumeSummary | null;
  }) => Promise<void>;
  onUpdateResume?: (resumeSummary: ResumeSummary | null) => Promise<void>;
  onCancel?: () => void;
  isFirebaseAuthenticated?: boolean;
  onGoogleSignIn?: () => Promise<void>;
  signingIn?: boolean;
  theme?: ThemeMode;
  onChangeTheme?: (next: ThemeMode) => void;
}

function getInitials(name: string): string {
  const parts = (name || 'U').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export const ProfileSetupView: React.FC<ProfileSetupViewProps> = ({
  initialName,
  email,
  existingProfile,
  onSave,
  onUpdateResume,
  onCancel,
  isFirebaseAuthenticated = true,
  onGoogleSignIn,
  signingIn = false,
  theme = 'dark',
  onChangeTheme,
}) => {
  const [displayName, setDisplayName] = useState(existingProfile?.displayName || initialName || '');
  const [targetRole, setTargetRole] = useState(existingProfile?.targetRole || 'Software Engineer');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(
    existingProfile?.experienceLevel || 'Student'
  );
  const [preferredLanguage, setPreferredLanguage] = useState<InterviewLanguage>(
    existingProfile?.preferredLanguage || 'en'
  );
  const [targetScore, setTargetScore] = useState<number>(existingProfile?.targetScore ?? 75);
  const [education, setEducation] = useState(existingProfile?.education || '');
  const [skills, setSkills] = useState<string[]>(existingProfile?.skills || []);
  const [skillInput, setSkillInput] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(existingProfile?.avatarUrl || 'avatar:blue');
  const [weeklyGoalSessions, setWeeklyGoalSessions] = useState<number>(
    existingProfile?.weeklyGoalSessions ?? 5
  );
  const [selectedTheme, setSelectedTheme] = useState<ThemeMode>(
    existingProfile?.preferences?.theme || theme || 'dark'
  );
  const [defaultPersonality, setDefaultPersonality] = useState<InterviewerPersonality>(
    existingProfile?.preferences?.defaultPersonality || 'technical'
  );
  const [defaultDifficultyTier, setDefaultDifficultyTier] = useState<DifficultyTier>(
    existingProfile?.preferences?.defaultDifficultyTier || 'Intermediate'
  );
  const [defaultDurationMin, setDefaultDurationMin] = useState<number>(
    existingProfile?.preferences?.defaultDurationMin ?? 15
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(
    existingProfile?.preferences?.notificationsEnabled ?? true
  );
  const [leaderboardOptIn, setLeaderboardOptIn] = useState<boolean>(
    existingProfile?.preferences?.leaderboardOptIn ?? false
  );
  const [resumeSummary, setResumeSummary] = useState<ResumeSummary | null>(
    existingProfile?.resumeSummary ?? null
  );
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleResumeChange = async (next: ResumeSummary | null) => {
    setResumeSummary(next);
    if (next && skills.length === 0 && next.skills.length > 0) {
      setSkills(next.skills.slice(0, 20));
    }
    if (existingProfile && onUpdateResume) {
      await onUpdateResume(next);
    }
  };

  const handleAddSkills = () => {
    const tokens = skillInput
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t.length > 0);
    if (tokens.length === 0) return;
    setSkills((prev) => {
      const seen = new Set(prev.map((s) => s.toLowerCase()));
      const merged = [...prev];
      for (const token of tokens) {
        if (!seen.has(token.toLowerCase()) && merged.length < 30) {
          seen.add(token.toLowerCase());
          merged.push(token);
        }
      }
      return merged;
    });
    setSkillInput('');
  };

  const handleRemoveSkill = (idx: number) => {
    setSkills((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleThemeSelect = (next: ThemeMode) => {
    setSelectedTheme(next);
    onChangeTheme?.(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || !targetRole.trim()) return;
    setSaving(true);
    setErr(null);
    try {
      await onSave({
        displayName: displayName.trim(),
        targetRole: targetRole.trim(),
        experienceLevel,
        preferredLanguage,
        targetScore: Math.max(0, Math.min(100, Math.round(Number(targetScore) || 75))),
        education: education.trim().slice(0, 120),
        skills: skills.slice(0, 30),
        avatarUrl,
        weeklyGoalSessions: Math.max(1, Math.min(21, Math.round(Number(weeklyGoalSessions) || 5))),
        preferences: {
          theme: selectedTheme,
          defaultPersonality,
          defaultDifficultyTier,
          defaultDurationMin,
          notificationsEnabled,
          leaderboardOptIn,
        },
        resumeSummary,
      });
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save candidate profile.');
    } finally {
      setSaving(false);
    }
  };

  const initials = getInitials(displayName);
  const currentAvatarClass =
    AVATAR_PRESETS.find((p) => p.id === avatarUrl)?.bgClass || 'bg-blue-600';

  return (
    <div className="min-h-[70vh] flex items-center justify-center py-4 sm:py-6 px-2 sm:px-4">
      <div className="max-w-3xl w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-lg flex items-center justify-center text-sm font-bold text-white shrink-0 ${currentAvatarClass}`}
            >
              {displayName.trim() ? initials : <UserCheck className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {existingProfile ? 'Profile, Preferences & Resume' : 'Complete Your Profile'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{email}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {AVATAR_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                aria-label={`Select ${preset.label} avatar`}
                onClick={() => setAvatarUrl(preset.id)}
                className={`w-7 h-7 rounded-md ${preset.bgClass} text-[10px] font-bold text-white flex items-center justify-center cursor-pointer transition-transform ${
                  avatarUrl === preset.id
                    ? 'ring-2 ring-offset-2 ring-blue-500 dark:ring-offset-slate-900 scale-105'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                {initials}
              </button>
            ))}
          </div>
        </div>

        {err && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-xs text-red-700 dark:text-red-200">
            {err}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profile-display-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name
              </label>
              <input
                id="profile-display-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your name"
                className="w-full px-3.5 py-2.5 min-h-[44px] text-sm text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="profile-target-role" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Target Role
              </label>
              <input
                id="profile-target-role"
                type="text"
                required
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Backend Python Developer, ML Engineer"
                className="w-full px-3.5 py-2.5 min-h-[44px] text-sm text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profile-education" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Education / Degree
              </label>
              <input
                id="profile-education"
                type="text"
                maxLength={120}
                value={education}
                onChange={(e) => setEducation(e.target.value)}
                placeholder="e.g. B.E. Computer Science (2026)"
                className="w-full px-3.5 py-2.5 min-h-[44px] text-sm text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="profile-weekly-goal" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Weekly Practice Goal (Sessions / Week)
              </label>
              <input
                id="profile-weekly-goal"
                type="number"
                min={1}
                max={21}
                value={weeklyGoalSessions}
                onChange={(e) =>
                  setWeeklyGoalSessions(Math.max(1, Math.min(21, Number(e.target.value) || 5)))
                }
                className="w-full px-3.5 py-2.5 min-h-[44px] text-sm text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg focus:border-blue-500 focus:outline-none font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="profile-experience-level" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Experience Level
              </label>
              <select
                id="profile-experience-level"
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
                className="w-full px-3.5 py-2.5 min-h-[44px] text-sm text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg focus:border-blue-500 focus:outline-none"
              >
                <option value="Student">Student (Final-Year / Intern)</option>
                <option value="Fresher">Fresher (0–1 Years)</option>
                <option value="Mid-Level">Intermediate / Mid-Level (2–5 Years)</option>
                <option value="Senior">Experienced / Senior (5+ Years)</option>
              </select>
            </div>

            <div>
              <label htmlFor="profile-language" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                App &amp; Interview Language
              </label>
              <select
                id="profile-language"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as InterviewLanguage)}
                className="w-full px-3.5 py-2.5 min-h-[44px] text-sm text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg focus:border-blue-500 focus:outline-none"
              >
                {LANGUAGE_LIST.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.nativeLabel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="profile-target-score" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Target Readiness Score (0–100)
              </label>
              <input
                id="profile-target-score"
                type="number"
                min={0}
                max={100}
                value={targetScore}
                onChange={(e) =>
                  setTargetScore(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                }
                className="w-full px-3.5 py-2.5 min-h-[44px] text-sm text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg focus:border-blue-500 focus:outline-none font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50 dark:bg-[#162033] space-y-2.5">
            <label htmlFor="profile-skills-input" className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
              Skills Inventory ({skills.length}/30)
            </label>
            <div className="flex gap-2">
              <input
                id="profile-skills-input"
                type="text"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSkills();
                  }
                }}
                placeholder="Add skills comma-separated (e.g. Python, React, SQL)"
                className="flex-1 px-3.5 py-2 min-h-[40px] text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddSkills}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
            {skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {skills.map((skill, idx) => (
                  <button
                    key={`${skill}-${idx}`}
                    type="button"
                    onClick={() => handleRemoveSkill(idx)}
                    title="Click to remove"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-red-400 hover:text-red-600 dark:hover:text-red-300 cursor-pointer"
                  >
                    <span>{skill}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50 dark:bg-[#162033] space-y-4">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Interview Defaults &amp; Appearance
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="pref-personality" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Default Interviewer Style
                </label>
                <select
                  id="pref-personality"
                  value={defaultPersonality}
                  onChange={(e) => setDefaultPersonality(e.target.value as InterviewerPersonality)}
                  className="w-full px-3 py-2 min-h-[40px] text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-blue-500 focus:outline-none"
                >
                  {INTERVIEWER_PERSONALITIES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pref-tier" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Default Difficulty Tier
                </label>
                <select
                  id="pref-tier"
                  value={defaultDifficultyTier}
                  onChange={(e) => setDefaultDifficultyTier(e.target.value as DifficultyTier)}
                  className="w-full px-3 py-2 min-h-[40px] text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-blue-500 focus:outline-none"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>

              <div>
                <label htmlFor="pref-duration" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Default Session Duration
                </label>
                <select
                  id="pref-duration"
                  value={defaultDurationMin}
                  onChange={(e) => setDefaultDurationMin(Number(e.target.value) || 15)}
                  className="w-full px-3 py-2 min-h-[40px] text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-blue-500 focus:outline-none"
                >
                  <option value={10}>10 minutes</option>
                  <option value={15}>15 minutes</option>
                  <option value={20}>20 minutes</option>
                  <option value={30}>30 minutes</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Theme:</span>
                <button
                  type="button"
                  onClick={() => handleThemeSelect('light')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                    selectedTheme === 'light'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => handleThemeSelect('dark')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                    selectedTheme === 'dark'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  Dark
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-5">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notificationsEnabled}
                    onChange={(e) => setNotificationsEnabled(e.target.checked)}
                    className="rounded border-slate-400 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Practice reminders</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={leaderboardOptIn}
                    onChange={(e) => setLeaderboardOptIn(e.target.checked)}
                    className="rounded border-slate-400 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Public readiness leaderboard</span>
                </label>
              </div>
            </div>
          </div>

          <ResumeUploadPanel
            resumeSummary={resumeSummary}
            onChange={handleResumeChange}
            targetRole={targetRole}
            experienceLevel={experienceLevel}
            isFirebaseAuthenticated={isFirebaseAuthenticated}
            onGoogleSignIn={onGoogleSignIn}
            signingIn={signingIn}
          />

          <div className="flex items-center justify-end gap-3 pt-2">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2.5 min-h-[44px] text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : existingProfile ? 'Save Profile & Settings' : 'Enter Practice Studio'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
