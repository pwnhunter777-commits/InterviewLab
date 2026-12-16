import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckSquare,
  Compass,
  Loader2,
  LogIn,
  Square,
  Trash2,
} from 'lucide-react';
import { CareerRoadmap, ExperienceLevel, UserProfile } from '../types/interview';
import { generateCareerRoadmap, isAuthRequiredError } from '../services/interviewApi';

interface CareerRoadmapViewProps {
  profile: UserProfile;
  roadmaps: CareerRoadmap[];
  isFirebaseAuthenticated: boolean;
  onGoogleSignIn: () => Promise<void>;
  signingIn: boolean;
  onSaveRoadmap: (
    roadmap: Omit<CareerRoadmap, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => Promise<CareerRoadmap | null>;
  onToggleTask: (roadmapId: string, weekNumber: number, taskText: string) => Promise<void>;
  onDeleteRoadmap: (roadmapId: string) => Promise<void>;
  onNotify?: (msg: string) => void;
}

export const CareerRoadmapView: React.FC<CareerRoadmapViewProps> = ({
  profile,
  roadmaps,
  isFirebaseAuthenticated,
  onGoogleSignIn,
  signingIn,
  onSaveRoadmap,
  onToggleTask,
  onDeleteRoadmap,
  onNotify,
}) => {
  const initialSkills = (
    profile.skills?.length
      ? profile.skills
      : profile.resumeSummary?.skills || ['JavaScript', 'SQL', 'Data Structures']
  ).join(', ');

  const [targetRole, setTargetRole] = useState(profile.targetRole || 'Software Engineer');
  const [education, setEducation] = useState(
    profile.education || profile.resumeSummary?.education || 'B.Tech / B.E. Computer Science'
  );
  const [skillsInput, setSkillsInput] = useState(initialSkills);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(profile.experienceLevel);
  const [interests, setInterests] = useState('Backend APIs, System Design, Clean Coding');
  const [durationWeeks, setDurationWeeks] = useState(6);

  const [generating, setGenerating] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(roadmaps[0]?.id || null);

  const activeRoadmap = useMemo(() => {
    if (roadmaps.length === 0) return null;
    return roadmaps.find((r) => r.id === selectedId) || roadmaps[0];
  }, [roadmaps, selectedId]);

  const handleToggleSafe = async (roadmapId: string, weekNumber: number, taskText: string) => {
    setError(null);
    setBusyAction(true);
    try {
      await onToggleTask(roadmapId, weekNumber, taskText);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update roadmap task.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteSafe = async (roadmapId: string) => {
    setError(null);
    setBusyAction(true);
    try {
      await onDeleteRoadmap(roadmapId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete roadmap.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setGenerating(true);
    try {
      const skills = skillsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20);
      const generated = await generateCareerRoadmap({
        targetRole: targetRole.trim() || profile.targetRole,
        currentEducation: education.trim() || 'Undergraduate',
        currentSkills: skills,
        experienceLevel,
        careerInterests: interests.trim() || targetRole,
        durationWeeks,
        language: profile.preferredLanguage || 'en',
      });
      const saved = await onSaveRoadmap(generated);
      if (saved) setSelectedId(saved.id);
      onNotify?.('Personalized career roadmap generated and saved.');
    } catch (err) {
      if (isAuthRequiredError(err)) {
        setError('Google Sign-In is required to generate personalized roadmaps with Gemini AI.');
      } else {
        setError(err instanceof Error ? err.message : 'Failed to generate roadmap.');
      }
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          AI Career Roadmap Generator
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Build a week-by-week preparation schedule with projects, interview drills, and trackable progress.
        </p>
      </div>

      {!isFirebaseAuthenticated && (
        <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/80 text-xs text-blue-900 dark:text-blue-200 flex flex-wrap items-center justify-between gap-3">
          <span>
            Google Sign-In is required to generate new AI roadmaps. Existing saved roadmaps remain checkable offline.
          </span>
          <button
            type="button"
            onClick={onGoogleSignIn}
            disabled={signingIn}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="font-semibold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form */}
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4 h-fit"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Generate Plan
          </h2>

          <div>
            <label
              htmlFor="rm-role"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Target Job Role
            </label>
            <input
              id="rm-role"
              type="text"
              required
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="w-full px-3 py-2 min-h-[40px] text-sm bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="rm-edu"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Education / Degree
            </label>
            <input
              id="rm-edu"
              type="text"
              required
              value={education}
              onChange={(e) => setEducation(e.target.value)}
              className="w-full px-3 py-2 min-h-[40px] text-sm bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="rm-skills"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Current Skills (comma-separated)
            </label>
            <textarea
              id="rm-skills"
              rows={2}
              value={skillsInput}
              onChange={(e) => setSkillsInput(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="rm-exp"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Level
              </label>
              <select
                id="rm-exp"
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
                className="w-full px-2.5 py-2 min-h-[40px] text-xs bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="Student">Student</option>
                <option value="Fresher">Fresher</option>
                <option value="Mid-Level">Mid-Level</option>
                <option value="Senior">Senior</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="rm-weeks"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Duration (Weeks)
              </label>
              <select
                id="rm-weeks"
                value={durationWeeks}
                onChange={(e) => setDurationWeeks(Number(e.target.value))}
                className="w-full px-2.5 py-2 min-h-[40px] text-xs bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none font-mono"
              >
                {[2, 4, 6, 8, 10, 12].map((w) => (
                  <option key={w} value={w}>
                    {w} Weeks
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="rm-interests"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Career Focus / Interests
            </label>
            <input
              id="rm-interests"
              type="text"
              value={interests}
              onChange={(e) => setInterests(e.target.value)}
              className="w-full px-3 py-2 min-h-[40px] text-xs bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={generating || !isFirebaseAuthenticated}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Building Roadmap...</span>
              </>
            ) : (
              <>
                <Compass className="w-4 h-4" />
                <span>Generate Career Roadmap</span>
              </>
            )}
          </button>
        </form>

        {/* Active Roadmap Display */}
        <div className="lg:col-span-8 space-y-5">
          {roadmaps.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              {roadmaps.map((rm) => (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => setSelectedId(rm.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                    activeRoadmap?.id === rm.id
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {rm.targetRole} ({rm.durationWeeks}w · {rm.progressPercent}%)
                </button>
              ))}
            </div>
          )}

          {!activeRoadmap ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
              <Compass className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                No Career Roadmap Created Yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configure your target role and current skill stack on the left to generate a tailored weekly study plan.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {activeRoadmap.experienceLevel} · {activeRoadmap.durationWeeks}-Week Plan
                    </p>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {activeRoadmap.targetRole} Roadmap
                    </h2>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete roadmap"
                    disabled={busyAction}
                    onClick={() => handleDeleteSafe(activeRoadmap.id)}
                    className="p-2 text-slate-400 hover:text-rose-500 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {activeRoadmap.overview}
                </p>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600 dark:text-slate-400">
                      Overall Completion Progress
                    </span>
                    <span className="font-mono tabular-nums font-bold text-blue-600 dark:text-blue-400">
                      {activeRoadmap.progressPercent}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200 dark:bg-[#162033] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full transition-all"
                      style={{ width: `${activeRoadmap.progressPercent}%` }}
                    />
                  </div>
                </div>

                {activeRoadmap.recommendedProjects.length > 0 && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      Recommended Portfolio Projects
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                      {activeRoadmap.recommendedProjects.map((p, idx) => (
                        <li key={idx}>{p}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Weekly Milestones */}
              <div className="space-y-4">
                {activeRoadmap.weeks.map((week) => {
                  const doneSet = new Set(week.completedTasks || []);
                  return (
                    <div
                      key={week.weekNumber}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          Week {week.weekNumber}: {week.title}
                        </h3>
                        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {week.completedTasks?.length || 0}/{week.tasks.length} tasks
                        </span>
                      </div>

                      {week.focusSkills.length > 0 && (
                        <p className="text-xs text-blue-700 dark:text-blue-400">
                          Focus Skills: {week.focusSkills.join(' · ')}
                        </p>
                      )}

                      <div className="space-y-2">
                        {week.tasks.map((taskText) => {
                          const checked = doneSet.has(taskText);
                          return (
                            <button
                              key={taskText}
                              type="button"
                              disabled={busyAction}
                              onClick={() =>
                                handleToggleSafe(activeRoadmap.id, week.weekNumber, taskText)
                              }
                              className="w-full text-left flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600 disabled:opacity-60 transition-colors cursor-pointer"
                            >
                              {checked ? (
                                <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                              )}
                              <span
                                className={`text-xs leading-relaxed ${
                                  checked
                                    ? 'line-through text-slate-400 dark:text-slate-500'
                                    : 'text-slate-800 dark:text-slate-200'
                                }`}
                              >
                                {taskText}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
                        {week.projectTask && (
                          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-800">
                            <p className="font-semibold text-slate-900 dark:text-slate-100 mb-0.5">
                              Weekly Build Milestone
                            </p>
                            <p className="text-slate-600 dark:text-slate-300">{week.projectTask}</p>
                          </div>
                        )}
                        {week.interviewTask && (
                          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-800">
                            <p className="font-semibold text-slate-900 dark:text-slate-100 mb-0.5">
                              Mock Interview Drill
                            </p>
                            <p className="text-slate-600 dark:text-slate-300">
                              {week.interviewTask}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
