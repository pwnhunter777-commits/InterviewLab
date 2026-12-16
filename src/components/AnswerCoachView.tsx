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
          <h1 className="text-xl font-bold text-ink">
            AI Answer Improvement Coach
          </h1>
        </div>

        <button
          type="button"
          onClick={onPracticeInStudio}
          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          <span>Practice in Live Studio</span>
        </button>
      </div>

      {!isFirebaseAuthenticated && (
        <div className="p-4 rounded-xl bg-accent/10 border border-accent/40 text-xs text-ink flex flex-wrap items-center justify-between gap-3">
          <span>
            Google Sign-In is required to analyze and rewrite answers with Gemini AI.
          </span>
          <button
            type="button"
            onClick={onGoogleSignIn}
            disabled={signingIn}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-canvas border border-line text-xs text-ink flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-accent" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="font-semibold text-accent hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-4 h-fit"
        >
          <div className="space-y-2">
            <label
              htmlFor="coach-question"
              className="block text-xs font-medium text-ink"
            >
              Interview Question
            </label>
            <textarea
              id="coach-question"
              rows={2}
              required
              value={questionPrompt}
              onChange={(e) => setQuestionPrompt(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-canvas border border-line rounded-lg text-ink focus:border-accent focus:outline-none"
            />
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_PROMPTS.map((sp, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setQuestionPrompt(sp)}
                  className="px-2 py-1 text-[11px] bg-canvas border border-line rounded text-muted hover:text-ink hover:border-accent cursor-pointer"
                >
                  Sample {i + 1}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="coach-draft"
              className="block text-xs font-medium text-ink mb-1"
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
              className="w-full px-3 py-2.5 text-sm bg-canvas border border-line rounded-lg text-ink placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={useStar}
              onChange={(e) => setUseStar(e.target.checked)}
              className="mt-0.5 rounded border-line accent-accent"
            />
            <span>
              <span className="font-semibold text-ink block">
                Evaluate &amp; Rewrite with STAR Framework
              </span>
            </span>
          </label>

          <button
            type="submit"
            disabled={coaching || !isFirebaseAuthenticated}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {coaching ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Coaching Answer...</span>
              </>
            ) : (
              <span>Analyze &amp; Upgrade Answer</span>
            )}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-5">
          {!activeSession ? (
            <div className="bg-surface border border-line rounded-xl p-10 text-center space-y-2">
              <MessageSquareText className="w-8 h-8 text-muted mx-auto" />
              <p className="text-sm font-semibold text-ink">
                No Coached Answers Yet
              </p>
              <p className="text-xs text-muted">
                Submit any draft answer on the left to receive grammar corrections, missing depth points, and a polished rewrite.
              </p>
            </div>
          ) : (
            <div className="bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
                <div>
                  <p className="text-xs text-muted">
                    {formatFirestoreDate(activeSession.createdAt)},{' '}
                    {activeSession.useStar ? 'STAR Structure Check' : 'Direct Clarity Review'}
                  </p>
                  <h2 className="text-base font-bold text-ink mt-0.5">
                    {activeSession.questionPrompt}
                  </h2>
                </div>
                <span className="text-2xl font-bold font-mono tabular-nums text-accent shrink-0">
                  {activeSession.qualityScore}/100
                </span>
              </div>

              {activeSession.starBreakdown && (
                <div className="p-4 rounded-lg bg-canvas border border-line grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {(
                    [
                      ['S: Situation', activeSession.starBreakdown.situation],
                      ['T: Task', activeSession.starBreakdown.task],
                      ['A: Action', activeSession.starBreakdown.action],
                      ['R: Result', activeSession.starBreakdown.result],
                    ] as const
                  ).map(([label, item]) => (
                    <div key={label} className="flex items-start gap-2">
                      {item.met ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                      ) : (
                        <CircleDashed className="w-3.5 h-3.5 text-muted shrink-0 mt-0.5" />
                      )}
                      <div>
                        <span className="font-semibold text-ink">
                          {label}:
                        </span>{' '}
                        <span className="text-muted">
                          {item.note || (item.met ? 'Covered' : 'Missing')}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="p-4 rounded-lg bg-accent/10 border border-accent/40 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-accent">
                    Rewritten High-Impact Answer
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopy(activeSession.rewrittenAnswer)}
                    className="inline-flex items-center gap-1 text-accent hover:underline cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedRewrite ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="text-ink leading-relaxed text-sm">
                  {activeSession.rewrittenAnswer}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-semibold text-ink mb-1.5">
                    Grammar &amp; Phrasing Fixes
                  </p>
                  <ul className="space-y-1 text-muted">
                    {activeSession.grammarFixes.length > 0 ? (
                      activeSession.grammarFixes.map((g, i) => <li key={i}>{g}</li>)
                    ) : (
                      <li>No major grammar errors detected.</li>
                    )}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold text-ink mb-1.5">
                    Missing Impact Details
                  </p>
                  <ul className="space-y-1 text-muted">
                    {activeSession.missingPoints.length > 0 ? (
                      activeSession.missingPoints.map((m, i) => <li key={i}>{m}</li>)
                    ) : (
                      <li>Core reasoning covered cleanly.</li>
                    )}
                  </ul>
                </div>
              </div>

              {activeSession.whyStronger && (
                <div className="pt-3 border-t border-line text-xs">
                  <p className="font-semibold text-ink mb-1">
                    Why This Revision Scores Higher
                  </p>
                  <p className="text-muted leading-relaxed">
                    {activeSession.whyStronger}
                  </p>
                </div>
              )}
            </div>
          )}

          {coachSessions.length > 1 && (
            <div className="bg-surface border border-line rounded-xl p-5 space-y-2.5">
              <h3 className="text-sm font-semibold text-ink">
                Coached Draft History ({coachSessions.length})
              </h3>
              <div className="divide-y divide-line max-h-52 overflow-y-auto">
                {coachSessions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveId(item.id)}
                    className="w-full text-left py-2 flex items-center justify-between gap-3 text-xs hover:text-accent cursor-pointer"
                  >
                    <span className="truncate text-ink">
                      {item.questionPrompt}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-accent shrink-0">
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
