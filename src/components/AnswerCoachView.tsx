import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CircleDashed,
  Copy,
  Loader2,
  LogIn,
  MessageSquareText,
  Play,
  Sparkles,
} from 'lucide-react';
import { CoachSession, UserProfile } from '../types/interview';
import { coachInterviewAnswer, isAuthRequiredError } from '../services/interviewApi';
import { formatFirestoreDate } from '../services/firestoreService';

interface AnswerCoachViewProps {
  profile: UserProfile;
  coachSessions: CoachSession[];
  isFirebaseAuthenticated: boolean;
  onGoogleSignIn: () => Promise<void>;
  signingIn: boolean;
  onSaveCoachSession: (
    coach: Omit<CoachSession, 'id' | 'userId' | 'createdAt'>
  ) => Promise<CoachSession | null>;
  onPracticeInStudio: () => void;
  onNotify?: (msg: string) => void;
}

const SAMPLE_PROMPTS = [
  'Tell me about a time you resolved a difficult technical blocker under a tight deadline.',
  'Why do you want to join as a Software Engineer, and what makes your approach effective?',
  'Describe a project architecture decision where you had to weigh performance vs maintainability.',
];

export const AnswerCoachView: React.FC<AnswerCoachViewProps> = ({
  profile,
  coachSessions,
  isFirebaseAuthenticated,
  onGoogleSignIn,
  signingIn,
  onSaveCoachSession,
  onPracticeInStudio,
  onNotify,
}) => {
  const [questionPrompt, setQuestionPrompt] = useState(SAMPLE_PROMPTS[0]);
  const [draftAnswer, setDraftAnswer] = useState('');
  const [useStar, setUseStar] = useState(true);
  const [coaching, setCoaching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(coachSessions[0]?.id || null);
  const [copiedRewrite, setCopiedRewrite] = useState(false);

  const activeSession = useMemo(() => {
    if (coachSessions.length === 0) return null;
    return coachSessions.find((c) => c.id === activeId) || coachSessions[0];
  }, [activeId, coachSessions]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftAnswer.trim().length < 15) {
      setError('Enter at least 15 characters in your draft answer so the coach can analyze it.');
      return;
    }
    setError(null);
    setCoaching(true);
    try {
      const lang = profile.preferredLanguage || 'en';
      const result = await coachInterviewAnswer({
        questionPrompt: questionPrompt.trim(),
        draftAnswer: draftAnswer.trim(),
        useStar,
        targetRole: profile.targetRole,
        language: lang,
      });
      const saved = await onSaveCoachSession({
        questionPrompt: questionPrompt.trim(),
        draftAnswer: draftAnswer.trim(),
        useStar,
        language: lang,
        ...result,
      });
      if (saved) setActiveId(saved.id);
      onNotify?.('Coached answer saved to your library.');
    } catch (err) {
      if (isAuthRequiredError(err)) {
        setError('Google Sign-In is required to use the Gemini Answer Improvement Coach.');
      } else {
        setError(err instanceof Error ? err.message : 'Failed to coach answer.');
      }
    } finally {
      setCoaching(false);
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedRewrite(true);
      window.setTimeout(() => setCopiedRewrite(false), 2000);
    } catch {
      // Clipboard optional
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            AI Answer Improvement Coach
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Refine draft interview responses with grammar fixes, missing impact points, and structured STAR rewrites.
          </p>
        </div>

        <button
          type="button"
          onClick={onPracticeInStudio}
          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          <span>Practice in Live Studio</span>
        </button>
      </div>

      {!isFirebaseAuthenticated && (
        <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/80 text-xs text-blue-900 dark:text-blue-200 flex flex-wrap items-center justify-between gap-3">
          <span>
            Google Sign-In is required to analyze and rewrite answers with Gemini AI.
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
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4 h-fit"
        >
          <div className="space-y-2">
            <label
              htmlFor="coach-question"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Interview Question
            </label>
            <textarea
              id="coach-question"
              rows={2}
              required
              value={questionPrompt}
              onChange={(e) => setQuestionPrompt(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
            />
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_PROMPTS.map((sp, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setQuestionPrompt(sp)}
                  className="px-2 py-1 text-[11px] bg-slate-100 dark:bg-[#162033] border border-slate-200 dark:border-slate-700 rounded text-slate-600 dark:text-slate-300 hover:border-blue-500 cursor-pointer"
                >
                  Sample {i + 1}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="coach-draft"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Your Draft Answer
            </label>
            <textarea
              id="coach-draft"
              rows={6}
              required
              value={draftAnswer}
              onChange={(e) => setDraftAnswer(e.target.value)}
              placeholder="Write or paste your answer here as you would speak it..."
              className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={useStar}
              onChange={(e) => setUseStar(e.target.checked)}
              className="mt-0.5 rounded border-slate-400 dark:border-slate-600 text-blue-600 focus:ring-blue-500"
            />
            <span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                Evaluate &amp; Rewrite with STAR Framework
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                Checks Situation, Task, Action, and measurable Result.
              </span>
            </span>
          </label>

          <button
            type="submit"
            disabled={coaching || !isFirebaseAuthenticated}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
          >
            {coaching ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Coaching Answer...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Analyze &amp; Upgrade Answer</span>
              </>
            )}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-5">
          {!activeSession ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
              <MessageSquareText className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                No Coached Answers Yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Submit any draft answer on the left to receive grammar corrections, missing depth points, and a polished rewrite.
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatFirestoreDate(activeSession.createdAt)} ·{' '}
                    {activeSession.useStar ? 'STAR Structure Check' : 'Direct Clarity Review'}
                  </p>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    {activeSession.questionPrompt}
                  </h2>
                </div>
                <span className="text-2xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400 shrink-0">
                  {activeSession.qualityScore}/100
                </span>
              </div>

              {activeSession.starBreakdown && (
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {(
                    [
                      ['S · Situation', activeSession.starBreakdown.situation],
                      ['T · Task', activeSession.starBreakdown.task],
                      ['A · Action', activeSession.starBreakdown.action],
                      ['R · Result', activeSession.starBreakdown.result],
                    ] as const
                  ).map(([label, item]) => (
                    <div key={label} className="flex items-start gap-2">
                      {item.met ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <CircleDashed className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {label}:
                        </span>{' '}
                        <span className="text-slate-600 dark:text-slate-300">
                          {item.note || (item.met ? 'Covered' : 'Missing')}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="p-4 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-blue-900 dark:text-blue-300">
                    Rewritten High-Impact Answer
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopy(activeSession.rewrittenAnswer)}
                    className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-300 hover:underline cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedRewrite ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="text-slate-800 dark:text-slate-200 leading-relaxed text-sm">
                  {activeSession.rewrittenAnswer}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                    Grammar &amp; Phrasing Fixes
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {activeSession.grammarFixes.length > 0 ? (
                      activeSession.grammarFixes.map((g, i) => <li key={i}>{g}</li>)
                    ) : (
                      <li>No major grammar errors detected.</li>
                    )}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                    Missing Impact Details
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {activeSession.missingPoints.length > 0 ? (
                      activeSession.missingPoints.map((m, i) => <li key={i}>{m}</li>)
                    ) : (
                      <li>Core reasoning covered cleanly.</li>
                    )}
                  </ul>
                </div>
              </div>

              {activeSession.whyStronger && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
                  <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                    Why This Revision Scores Higher
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeSession.whyStronger}
                  </p>
                </div>
              )}
            </div>
          )}

          {coachSessions.length > 1 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Coached Draft History ({coachSessions.length})
              </h3>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-52 overflow-y-auto">
                {coachSessions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveId(item.id)}
                    className="w-full text-left py-2 flex items-center justify-between gap-3 text-xs hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                  >
                    <span className="truncate text-slate-800 dark:text-slate-200">
                      {item.questionPrompt}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                      {item.qualityScore}/100
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
