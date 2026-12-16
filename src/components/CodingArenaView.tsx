import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  Lightbulb,
  Loader2,
  LogIn,
  Play,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import {
  CodingLanguage,
  CodingSubmission,
  DifficultyLevel,
  EvaluationResult,
  UserProfile,
} from '../types/interview';
import { CODING_CHALLENGES, CODING_LANGUAGE_LABELS } from '../data/codingChallenges';
import { canRunInBrowserWorker, runJavaScriptInWorker, SandboxRunResult } from '../services/codeSandbox';
import {
  evaluateCodingAnswer,
  executeCodeSandbox,
  getCodingHint,
  isAuthRequiredError,
} from '../services/interviewApi';
import { formatFirestoreDate } from '../services/firestoreService';
import { LazyCodeEditor } from './live/LazyCodeEditor';

interface CodingArenaViewProps {
  profile: UserProfile;
  submissions: CodingSubmission[];
  isFirebaseAuthenticated: boolean;
  onGoogleSignIn: () => Promise<void>;
  signingIn: boolean;
  onSaveSubmission: (
    sub: Omit<CodingSubmission, 'id' | 'userId' | 'createdAt'>
  ) => Promise<CodingSubmission | null>;
  onNotify?: (msg: string) => void;
}

const LANGUAGES: CodingLanguage[] = ['javascript', 'python', 'java', 'c', 'cpp'];

export const CodingArenaView: React.FC<CodingArenaViewProps> = ({
  profile,
  submissions,
  isFirebaseAuthenticated,
  onGoogleSignIn,
  signingIn,
  onSaveSubmission,
  onNotify,
}) => {
  const [difficultyFilter, setDifficultyFilter] = useState<'All' | DifficultyLevel>('All');
  const [selectedId, setSelectedId] = useState(CODING_CHALLENGES[0].id);
  const [language, setLanguage] = useState<CodingLanguage>('javascript');
  const [code, setCode] = useState(CODING_CHALLENGES[0].starterCode.javascript);
  const [explanation, setExplanation] = useState('');

  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<SandboxRunResult | null>(null);

  const [hintLevel, setHintLevel] = useState(0);
  const [hintText, setHintText] = useState<string | null>(null);
  const [loadingHint, setLoadingHint] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [aiReview, setAiReview] = useState<EvaluationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filteredChallenges = useMemo(
    () =>
      difficultyFilter === 'All'
        ? CODING_CHALLENGES
        : CODING_CHALLENGES.filter((c) => c.difficulty === difficultyFilter),
    [difficultyFilter]
  );

  const challenge = useMemo(
    () => CODING_CHALLENGES.find((c) => c.id === selectedId) || CODING_CHALLENGES[0],
    [selectedId]
  );

  const selectChallenge = (nextId: string) => {
    const next = CODING_CHALLENGES.find((c) => c.id === nextId);
    if (!next) return;
    setSelectedId(next.id);
    setCode(next.starterCode[language] || '');
    setRunResult(null);
    setAiReview(null);
    setHintLevel(0);
    setHintText(null);
    setError(null);
  };

  const handleLanguageChange = (nextLang: CodingLanguage) => {
    const prevStarter = challenge.starterCode[language] || '';
    setLanguage(nextLang);
    if (!code.trim() || code.trim() === prevStarter.trim()) {
      setCode(challenge.starterCode[nextLang] || '');
    }
    setRunResult(null);
  };

  const handleRunCode = async () => {
    setError(null);
    setRunning(true);
    try {
      if (canRunInBrowserWorker(language)) {
        const res = await runJavaScriptInWorker({
          code,
          functionName: challenge.jsFunctionName,
          testCases: challenge.testCases,
        });
        setRunResult(res);
      } else if (!isFirebaseAuthenticated) {
        setRunResult({
          executionMode: 'ai_static_review',
          ranTests: false,
          results: [],
          passedCount: 0,
          totalCount: challenge.testCases.length,
          stdout: '',
          stderr: '',
          note: `JavaScript executes natively inside an isolated browser Web Worker offline. Server sandbox & AI code review for ${CODING_LANGUAGE_LABELS[language]} require Google Sign-In.`,
        });
      } else {
        const proxyRes = await executeCodeSandbox({
          language,
          sourceCode: code,
          stdin: challenge.testCases[0]?.input || '',
        });
        setRunResult({
          executionMode: proxyRes.sandboxConfigured ? 'external_sandbox' : 'ai_static_review',
          ranTests: false,
          results: [],
          passedCount: 0,
          totalCount: challenge.testCases.length,
          stdout: proxyRes.stdout || '',
          stderr: proxyRes.stderr || '',
          runtimeMs: proxyRes.runtimeMs,
          note:
            proxyRes.message ||
            proxyRes.statusDescription ||
            'Completed sandbox execution.',
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run code.');
    } finally {
      setRunning(false);
    }
  };

  const handleRequestHint = async () => {
    const nextLevel = Math.min(3, hintLevel + 1);
    setError(null);
    if (!isFirebaseAuthenticated) {
      const localHint = challenge.hints[(nextLevel - 1) % challenge.hints.length];
      setHintLevel(nextLevel);
      setHintText(`${localHint} (Built-in problem hint · Sign in with Google for code-aware AI hints)`);
      return;
    }

    setLoadingHint(true);
    try {
      const res = await getCodingHint({
        questionPrompt: `${challenge.title}: ${challenge.prompt}`,
        codeLanguage: language,
        submittedCode: code,
        hintLevel: nextLevel,
        language: profile.preferredLanguage || 'en',
      });
      setHintLevel(nextLevel);
      setHintText(`${res.focusArea ? `[${res.focusArea}] ` : ''}${res.hint}`);
    } catch (err) {
      const fallback = challenge.hints[0];
      setHintText(fallback || 'Break the problem into invariants and check edge cases.');
      if (isAuthRequiredError(err)) {
        setError('Sign in with Google for context-aware Gemini hints.');
      }
    } finally {
      setLoadingHint(false);
    }
  };

  const handleSubmitForReview = async () => {
    setError(null);
    setSubmitting(true);
    try {
      let currentRun = runResult;
      if (canRunInBrowserWorker(language) && !currentRun) {
        currentRun = await runJavaScriptInWorker({
          code,
          functionName: challenge.jsFunctionName,
          testCases: challenge.testCases,
        });
        setRunResult(currentRun);
      }

      if (!isFirebaseAuthenticated) {
        if (!currentRun?.ranTests) {
          setError(
            'Sign in with Google to submit code for Gemini AI complexity & edge-case review, or switch to JavaScript to run test cases locally.'
          );
          return;
        }
        const passScore = Math.round(
          (currentRun.passedCount / Math.max(1, currentRun.totalCount)) * 100
        );
        await onSaveSubmission({
          questionId: challenge.id,
          questionTitle: challenge.title,
          questionPrompt: challenge.prompt,
          language,
          code,
          executionMode: 'browser_js_worker',
          passedCount: currentRun.passedCount,
          totalCount: currentRun.totalCount,
          runtimeMs: currentRun.runtimeMs,
          score: passScore,
          timeComplexity: 'Sign in for AI analysis',
          spaceComplexity: 'Sign in for AI analysis',
          aiFeedback: `Executed in isolated browser Web Worker: ${currentRun.passedCount}/${currentRun.totalCount} structured test case(s) passed.`,
        });
        onNotify?.('Local Web Worker test run saved to Coding Studio history.');
        return;
      }

      const evalRes = await evaluateCodingAnswer({
        questionPrompt: `${challenge.title}: ${challenge.prompt}`,
        difficulty: challenge.difficulty,
        expectedKeywords: challenge.expectedKeywords,
        idealAnswerGuide: challenge.idealAnswerGuide,
        codeLanguage: language,
        submittedCode: code,
        transcript: explanation.trim() || `Solution in ${CODING_LANGUAGE_LABELS[language]}`,
        measuredTelemetry: {
          speakingDurationSec: 0,
          wordCount: explanation.trim().split(/\s+/).filter(Boolean).length,
          wpm: 0,
          pauseCount: 0,
          avgSilenceRatio: 0,
          voiceClarityLabel: 'Unavailable',
          voiceClarityDb: -100,
          eyeContactRatio: -1,
          eyeContactStatus: 'Unavailable',
          facePresenceRatio: -1,
        },
        language: profile.preferredLanguage || 'en',
      });

      setAiReview(evalRes);
      await onSaveSubmission({
        questionId: challenge.id,
        questionTitle: challenge.title,
        questionPrompt: challenge.prompt,
        language,
        code,
        executionMode: currentRun?.ranTests ? currentRun.executionMode : 'ai_static_review',
        passedCount: currentRun?.passedCount ?? 0,
        totalCount: currentRun?.totalCount ?? challenge.testCases.length,
        runtimeMs: currentRun?.runtimeMs,
        score: evalRes.overallQuestionScore,
        timeComplexity: evalRes.timeComplexity || challenge.expectedComplexity.time,
        spaceComplexity: evalRes.spaceComplexity || challenge.expectedComplexity.space,
        aiFeedback: evalRes.aiFeedback,
        betterSolutionCode: evalRes.betterSolutionCode,
      });
      onNotify?.('Coding submission scored and saved!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit code for review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            AI Coding Interview Studio
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Solve curated DSA challenges across Python, JavaScript, Java, C, and C++ with live JS test execution and AI code review.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shrink-0">
          {(['All', 'Easy', 'Medium', 'Hard'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDifficultyFilter(d)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                difficultyFilter === d
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      {!isFirebaseAuthenticated && (
        <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/80 text-xs text-blue-900 dark:text-blue-200 flex flex-wrap items-center justify-between gap-3">
          <span>
            JavaScript test suites run locally in your browser Web Worker. Sign in with Google for Gemini AI complexity reviews and progressive code hints.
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

      {/* Problem Selector Strip */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {filteredChallenges.map((c) => {
          const active = c.id === challenge.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => selectChallenge(c.id)}
              className={`px-3.5 py-2 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {c.title} · {c.difficulty}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Prompt, Test Cases & Recent Submissions */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <p className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                {challenge.topic} · {challenge.difficulty} · Target {challenge.expectedComplexity.time} Time
              </p>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
                {challenge.title}
              </h2>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {challenge.prompt}
            </p>

            <div className="space-y-1.5 text-xs">
              <p className="font-semibold text-slate-900 dark:text-slate-100">Constraints</p>
              <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-400">
                {challenge.constraints.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Test Cases
              </p>
              {challenge.testCases.map((tc, i) => (
                <div
                  key={i}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-800 text-xs font-mono space-y-0.5"
                >
                  <p className="text-slate-700 dark:text-slate-300 break-all">
                    <span className="text-slate-500">Input:</span> {tc.input}
                  </p>
                  <p className="text-emerald-700 dark:text-emerald-400 break-all">
                    <span className="text-slate-500">Expected:</span> {tc.expectedOutput}
                  </p>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleRequestHint}
                disabled={loadingHint}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-950/60 cursor-pointer"
              >
                {loadingHint ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Lightbulb className="w-3.5 h-3.5" />
                )}
                <span>
                  {hintLevel === 0 ? 'Get AI Hint' : `Next Hint (${Math.min(3, hintLevel)}/3)`}
                </span>
              </button>
            </div>

            {hintText && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                {hintText}
              </div>
            )}
          </div>

          {submissions.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent Coding Submissions ({submissions.length})
              </h3>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-60 overflow-y-auto">
                {submissions.slice(0, 8).map((sub) => (
                  <div key={sub.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {sub.questionTitle} · {sub.language.toUpperCase()}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {sub.timeComplexity} · {formatFirestoreDate(sub.createdAt)}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums font-bold text-blue-600 dark:text-blue-400 shrink-0">
                      {sub.score}/100
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Code Editor, Output & AI Review */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-blue-500" />
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Solution Workspace
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Select coding language"
                  value={language}
                  onChange={(e) => handleLanguageChange(e.target.value as CodingLanguage)}
                  className="px-3 py-1.5 min-h-[38px] text-xs font-medium bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {CODING_LANGUAGE_LABELS[lang]}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setCode(challenge.starterCode[language] || '')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[38px] text-xs font-medium bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <LazyCodeEditor value={code} language={language} onChange={setCode} />

            <div>
              <label
                htmlFor="coding-notes"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Walkthrough &amp; Complexity Note (Optional)
              </label>
              <input
                id="coding-notes"
                type="text"
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="Briefly summarize your approach, time/space complexity, and edge cases..."
                className="w-full px-3 py-2 min-h-[38px] text-xs bg-slate-50 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={handleRunCode}
                disabled={running}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[42px] text-xs font-semibold bg-slate-100 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {running ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                ) : (
                  <Play className="w-3.5 h-3.5 text-emerald-500" />
                )}
                <span>
                  {canRunInBrowserWorker(language) ? 'Run JS Tests' : 'Check / Run Code'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleSubmitForReview}
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[42px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{submitting ? 'Reviewing...' : 'Submit & AI Review'}</span>
              </button>
            </div>
          </div>

          {/* Sandbox Run Results */}
          {runResult && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Execution Output
                </h3>
                {runResult.runtimeMs !== undefined && (
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {runResult.runtimeMs} ms
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300">{runResult.note}</p>

              {runResult.stderr && (
                <pre className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-mono text-rose-800 dark:text-rose-200 overflow-x-auto">
                  {runResult.stderr}
                </pre>
              )}

              {runResult.stdout && (
                <pre className="p-3 rounded-lg bg-slate-50 dark:bg-[#060B16] border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-800 dark:text-slate-200 overflow-x-auto">
                  {runResult.stdout}
                </pre>
              )}

              {runResult.results.length > 0 && (
                <div className="space-y-2">
                  {runResult.results.map((r) => (
                    <div
                      key={r.index}
                      className={`p-3 rounded-lg border text-xs flex items-start justify-between gap-3 ${
                        r.passed
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70'
                          : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70'
                      }`}
                    >
                      <div className="font-mono space-y-0.5 min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          Case #{r.index}: {r.input}
                        </p>
                        <p className="text-slate-600 dark:text-slate-300">
                          Expected: {r.expectedOutput} · Actual: {r.actualOutput}
                        </p>
                      </div>
                      {r.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Gemini AI Code Review */}
          {aiReview && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    AI Code Quality &amp; Complexity Review
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Time: {aiReview.timeComplexity || 'N/A'} · Space:{' '}
                    {aiReview.spaceComplexity || 'N/A'}
                  </p>
                </div>
                <span className="text-2xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
                  {aiReview.overallQuestionScore}/100
                </span>
              </div>

              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {aiReview.aiFeedback}
              </p>

              {aiReview.mistakesExplanation && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs">
                  <p className="font-semibold text-amber-800 dark:text-amber-300 mb-1">
                    Edge Cases &amp; Improvements
                  </p>
                  <p className="text-slate-700 dark:text-slate-300">
                    {aiReview.mistakesExplanation}
                  </p>
                </div>
              )}

              {aiReview.betterSolutionCode && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Optimal Reference Implementation
                  </p>
                  <pre className="p-3 rounded-lg bg-slate-50 dark:bg-[#060B16] border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-800 dark:text-slate-200 overflow-x-auto">
                    {aiReview.betterSolutionCode}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
