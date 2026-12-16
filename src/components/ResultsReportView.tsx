import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleDashed,
  Download,
  FileDown,
  Loader2,
  Printer,
  Share2,
} from 'lucide-react';
import {
  InterviewQuestion,
  InterviewSession,
  SessionResponse,
  TranscriptSource,
  UserProfile,
} from '../types/interview';
import { formatFirestoreDate } from '../services/firestoreService';
import { generateCodingPdfReport, generateInterviewPdfReport } from '../utils/pdfReport';
import { downloadShareableScorecard } from '../utils/shareableScorecard';

const TRANSCRIPT_SOURCE_LABELS: Record<TranscriptSource, string> = {
  gemini_audio: 'Gemini audio',
  web_speech: 'Browser speech',
  manual_text: 'Typed',
  unavailable: 'None',
};

interface ResultsReportViewProps {
  session: InterviewSession;
  responses: SessionResponse[];
  profile?: UserProfile | null;
  loading: boolean;
  onBack: () => void;
  onStartNew: () => void;
}

export const ResultsReportView: React.FC<ResultsReportViewProps> = ({
  session,
  responses,
  profile,
  loading,
  onBack,
  onStartNew,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(
    responses[0]?.id || responses[0]?.questionId || null
  );
  const [openSampleIds, setOpenSampleIds] = useState<Record<string, boolean>>({});
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingCodingKey, setDownloadingCodingKey] = useState<string | null>(null);
  const [downloadingCard, setDownloadingCard] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const toggleSampleAnswer = (key: string) => {
    setOpenSampleIds((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleDownloadPdf = async () => {
    setExportError(null);
    setDownloadingPdf(true);
    try {
      await generateInterviewPdfReport({ session, responses, profile });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to generate PDF report.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadCodingPdf = async (resp: SessionResponse, key: string) => {
    if (!resp.submittedCode) return;
    setExportError(null);
    setDownloadingCodingKey(key);
    try {
      const syntheticQuestion: InterviewQuestion = {
        id: resp.questionId || key,
        ownerId: session.userId,
        categoryId: session.categoryId,
        prompt: resp.questionPrompt,
        difficulty: 'Medium',
        expectedKeywords: [...resp.matchedKeywords, ...resp.missingKeywords],
        idealAnswerGuide: '',
        isCoding: true,
      };
      await generateCodingPdfReport({
        question: syntheticQuestion,
        codeLanguage: resp.codeLanguage || 'python',
        submittedCode: resp.submittedCode,
        transcript: resp.transcript,
        evaluation: {
          relevanceScore: resp.relevanceScore,
          keywordScore: resp.keywordScore,
          communicationScore: resp.communicationScore,
          overallQuestionScore: resp.overallQuestionScore,
          matchedKeywords: resp.matchedKeywords,
          missingKeywords: resp.missingKeywords,
          aiFeedback: resp.aiFeedback,
          technicalFeedback: resp.technicalFeedback,
          communicationFeedback: resp.communicationFeedback,
          strengths: resp.strengths,
          improvements: resp.improvements,
          measurementNotes: resp.measurementNotes,
          mistakesExplanation: resp.mistakesExplanation,
          betterSolution: resp.betterSolution,
          betterSolutionCode: resp.betterSolutionCode,
        },
        candidateName: profile?.displayName,
      });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to generate coding PDF report.');
    } finally {
      setDownloadingCodingKey(null);
    }
  };

  const handleDownloadScorecard = async () => {
    setExportError(null);
    setDownloadingCard(true);
    try {
      await downloadShareableScorecard({ session, profile });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to generate scorecard PNG.');
    } finally {
      setDownloadingCard(false);
    }
  };

  const handleDownloadJson = () => {
    const payload = {
      session,
      responses,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `interview-report-${session.id}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const totalFillers =
    session.totalFillerCount !== undefined
      ? session.totalFillerCount
      : responses.reduce((a, r) => a + (r.fillerCount || 0), 0);
  const totalWords = responses.reduce((a, r) => a + (r.wordCount || 0), 0);
  const avgFillerRate =
    session.avgFillerRatePer100 !== undefined
      ? session.avgFillerRatePer100
      : totalWords > 0
      ? Number(((totalFillers / totalWords) * 100).toFixed(1))
      : 0;

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadScorecard}
            disabled={downloadingCard || loading}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            {downloadingCard ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Share2 className="w-3.5 h-3.5" />
            )}
            Scorecard PNG
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf || loading}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            {downloadingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileDown className="w-3.5 h-3.5" />
            )}
            Download PDF
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Report
          </button>
          <button
            type="button"
            onClick={onStartNew}
            className="px-4 min-h-[38px] text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 cursor-pointer"
          >
            New Interview
          </button>
        </div>
      </div>

      {exportError && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{exportError}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportError(null)}
            className="font-semibold hover:underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Executive Summary Banner */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 print:bg-white print:border-slate-300 print:text-slate-900">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 border-b border-slate-200 dark:border-slate-800 pb-6 print:border-slate-200">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-1 print:text-slate-600">
              {session.mode === 'pro'
                ? 'Pro Mode'
                : session.mode === 'timed_mock'
                ? 'Timed Full Mock'
                : 'Demo Mode'}{' '}
              · {session.categoryName}
              {session.difficultyTier ? ` · ${session.difficultyTier}` : ''}
              {session.personality ? ` · ${session.personality.replace('_', ' ')}` : ''}
              {session.companyStyleName ? ` · ${session.companyStyleName}` : ''} ·{' '}
              {formatFirestoreDate(session.createdAt)}
            </p>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 print:text-slate-900">
              Interview Performance Report
            </h1>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400 print:text-blue-700">
              {session.overallScore}
            </span>
            <span className="text-sm font-mono text-slate-500 dark:text-slate-400 print:text-slate-600">
              / 100 Overall
            </span>
          </div>
        </div>

        {/* 6-Metric Breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 py-6 border-b border-slate-200 dark:border-slate-800 print:border-slate-200">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 print:text-slate-600">
              Relevance
            </p>
            <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1 print:text-slate-900">
              {session.relevanceScore}%
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 print:text-slate-600">
              Keyword Match
            </p>
            <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1 print:text-slate-900">
              {session.keywordCoverageScore}%
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 print:text-slate-600">
              Communication
            </p>
            <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1 print:text-slate-900">
              {session.clarityScore}%
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 print:text-slate-600">
              Avg Speaking Pace
            </p>
            <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1 print:text-slate-900">
              {session.avgWpm} WPM
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 print:text-slate-600">
              Filler Words
            </p>
            <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1 print:text-slate-900">
              {totalFillers}{' '}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400 print:text-slate-600">
                ({avgFillerRate}/100w)
              </span>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 print:text-slate-600">
              Total Speaking Time
            </p>
            <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1 print:text-slate-900">
              {session.totalDurationSec}s
            </p>
          </div>
        </div>

        {/* Executive Feedback & Strengths/Improvements */}
        <div className="pt-6 space-y-6">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2 print:text-slate-900">
              Executive AI Assessment
            </h2>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed print:text-slate-700">
              {session.summaryFeedback || 'Session evaluation completed.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-700/80 print:bg-slate-50 print:border-slate-200">
              <h3 className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mb-2 print:text-emerald-800">
                Key Strengths Observed
              </h3>
              <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-4 print:text-slate-700">
                {session.topStrengths.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-700/80 print:bg-slate-50 print:border-slate-200">
              <h3 className="text-xs font-semibold text-amber-700 dark:text-amber-400 mb-2 print:text-amber-800">
                Actionable Next Improvements
              </h3>
              <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-4 print:text-slate-700">
                {session.topImprovements.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Per-Question Score Chart */}
      {responses.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 print:bg-white print:border-slate-300">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1 print:text-slate-900">
            Question-by-Question Score Breakdown
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5 print:text-slate-600">
            Comparing overall score, content relevance, and keyword coverage across questions
          </p>
          <div className="space-y-4">
            {responses.map((resp, idx) => (
              <div key={resp.id || idx} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate pr-4 print:text-slate-800">
                    Q{idx + 1}: {resp.questionPrompt}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 shrink-0 print:text-slate-900">
                    {resp.overallQuestionScore}/100
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 dark:bg-[#162033] rounded-full overflow-hidden print:bg-slate-100">
                  <div
                    className={`h-full rounded-full ${
                      resp.overallQuestionScore >= 75
                        ? 'bg-emerald-500'
                        : resp.overallQuestionScore >= 55
                        ? 'bg-blue-500'
                        : 'bg-amber-500'
                    }`}
                    style={{ width: `${Math.max(3, resp.overallQuestionScore)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Detailed Question Audit List */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden print:bg-white print:border-slate-300">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 print:border-slate-200">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
            Detailed Question &amp; Telemetry Audit
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 print:text-slate-600">
            Explicitly separates directly measured audio/video signals from AI rubric evaluations
          </p>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-14 bg-slate-100 dark:bg-[#162033] rounded animate-pulse" />
            ))}
          </div>
        ) : responses.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No individual question records were found for this session.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 print:divide-slate-200">
            {responses.map((resp, idx) => {
              const key = resp.id || resp.questionId || String(idx);
              const isOpen = expandedId === key;
              const sampleOpen = Boolean(openSampleIds[key]);
              const starEntries = resp.star
                ? ([
                    ['S · Situation', resp.star.situation],
                    ['T · Task', resp.star.task],
                    ['A · Action', resp.star.action],
                    ['R · Result', resp.star.result],
                  ] as const)
                : null;
              const hasExtendedScores =
                typeof resp.grammarScore === 'number' ||
                typeof resp.vocabularyScore === 'number' ||
                typeof resp.confidenceScore === 'number' ||
                typeof resp.structureScore === 'number' ||
                typeof resp.answerQualityScore === 'number';

              return (
                <div key={key} className="p-6">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : key)}
                    className="w-full flex items-start justify-between gap-4 text-left cursor-pointer"
                  >
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mb-1 print:text-slate-600">
                        {resp.isFollowUp ? 'Follow-up · ' : `Question ${idx + 1} · `}
                        {resp.speakingDurationSec}s · {resp.wpm} WPM · Voice: {resp.voiceClarityLabel}
                        {resp.fillerCount !== undefined
                          ? ` · ${resp.fillerCount} fillers (${resp.fillerRatePer100 ?? 0}/100w)`
                          : ''}{' '}
                        · {resp.eyeContactStatus}
                      </p>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                        {resp.questionPrompt}
                      </h3>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-100 print:text-slate-900">
                        {resp.overallQuestionScore}/100
                      </span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-slate-400 print:hidden" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 print:hidden" />
                      )}
                    </div>
                  </button>

                  <div
                    className={`${
                      isOpen ? 'block' : 'hidden print:block'
                    } mt-5 pt-5 border-t border-slate-200 dark:border-slate-800 space-y-5 text-sm print:border-slate-200`}
                  >
                    {/* Measured Telemetry Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-700/80 rounded-lg p-4 text-xs print:bg-slate-50 print:border-slate-200">
                      <div>
                        <p className="text-slate-500 dark:text-slate-400 print:text-slate-600">
                          Speaking Duration
                        </p>
                        <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5 print:text-slate-900">
                          {resp.speakingDurationSec}s ({resp.wordCount} words)
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 dark:text-slate-400 print:text-slate-600">
                          Pace &amp; Pauses
                        </p>
                        <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5 print:text-slate-900">
                          {resp.wpm} WPM · {resp.pauseCount} pauses
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 dark:text-slate-400 print:text-slate-600">
                          Filler Words
                        </p>
                        <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5 print:text-slate-900">
                          {resp.fillerCount !== undefined
                            ? `${resp.fillerCount} (${resp.fillerRatePer100 ?? 0}/100w)`
                            : '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 dark:text-slate-400 print:text-slate-600">
                          Voice Level (Measured)
                        </p>
                        <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5 print:text-slate-900">
                          {resp.voiceClarityLabel} ({resp.voiceClarityDb} dBFS)
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 dark:text-slate-400 print:text-slate-600">
                          Face Position (Approx. Cue)
                        </p>
                        <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5 print:text-slate-900">
                          {resp.eyeContactRatio >= 0
                            ? `${resp.eyeContactRatio}% face centered`
                            : 'Unavailable'}
                        </p>
                      </div>
                    </div>

                    {/* Extended AI Sub-scores */}
                    {hasExtendedScores && (
                      <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-700/80 space-y-2 print:bg-slate-50 print:border-slate-200">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 print:text-slate-800">
                            AI Rubric Sub-Scores
                          </p>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 print:text-slate-500">
                            Verbal Fluency reflects transcript phrasing only (not emotion or body language)
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                          {(
                            [
                              ['Grammar', resp.grammarScore],
                              ['Vocabulary', resp.vocabularyScore],
                              ['Verbal Fluency', resp.confidenceScore],
                              ['Structure', resp.structureScore],
                              ['Answer Quality', resp.answerQualityScore],
                            ] as const
                          ).map(([label, val]) =>
                            typeof val === 'number' ? (
                              <div key={label}>
                                <p className="text-slate-500 dark:text-slate-400 print:text-slate-600">
                                  {label}
                                </p>
                                <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5 print:text-slate-900">
                                  {val}/100
                                </p>
                              </div>
                            ) : null
                          )}
                        </div>
                      </div>
                    )}

                    {starEntries && (
                      <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-700/80 space-y-2 print:bg-slate-50 print:border-slate-200">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 print:text-slate-800">
                          STAR Behavioral Breakdown
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          {starEntries.map(([label, item]) => (
                            <div key={label} className="flex items-start gap-2">
                              {item.met ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 print:text-emerald-700" />
                              ) : (
                                <CircleDashed className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 print:text-amber-600" />
                              )}
                              <div>
                                <span className="font-semibold text-slate-800 dark:text-slate-200 print:text-slate-800">
                                  {label}:
                                </span>{' '}
                                <span className="text-slate-600 dark:text-slate-400 print:text-slate-600">
                                  {item.note || (item.met ? 'Covered' : 'Missing')}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 print:text-slate-700">
                        Captured Transcript (
                        {TRANSCRIPT_SOURCE_LABELS[resp.transcriptSource] || 'None'})
                      </p>
                      <p className="text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-700/80 rounded-lg p-3.5 leading-relaxed print:bg-slate-50 print:border-slate-200 print:text-slate-700">
                        {resp.transcript || 'No transcript recorded.'}
                      </p>
                    </div>

                    {resp.submittedCode && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 print:text-slate-700">
                            Submitted Code ({resp.codeLanguage || 'python'})
                          </p>
                          <button
                            type="button"
                            onClick={() => handleDownloadCodingPdf(resp, key)}
                            disabled={downloadingCodingKey === key}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800/70 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/60 disabled:opacity-50 print:hidden cursor-pointer"
                          >
                            {downloadingCodingKey === key ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <FileDown className="w-3.5 h-3.5" />
                            )}
                            Download Coding PDF
                          </button>
                        </div>
                        <pre className="text-xs font-mono bg-slate-900 dark:bg-[#060b16] border border-slate-800 text-slate-100 rounded-lg p-3.5 overflow-x-auto leading-relaxed print:bg-slate-100 print:text-slate-900">
                          {resp.submittedCode}
                        </pre>
                        {resp.codeReviewNote && (
                          <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-700/80 rounded-lg p-3 print:bg-slate-50 print:text-slate-700">
                            {resp.codeReviewNote}
                          </p>
                        )}
                        {resp.mistakesExplanation && (
                          <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs print:bg-amber-50 print:border-amber-200">
                            <p className="font-semibold text-amber-800 dark:text-amber-300 mb-1 print:text-amber-800">
                              Mistakes &amp; Edge-Case Gaps
                            </p>
                            <p className="text-slate-700 dark:text-slate-300 leading-relaxed print:text-slate-700">
                              {resp.mistakesExplanation}
                            </p>
                          </div>
                        )}
                        {(resp.betterSolution || resp.betterSolutionCode) && (
                          <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-xs space-y-2 print:bg-emerald-50 print:border-emerald-200">
                            <p className="font-semibold text-emerald-800 dark:text-emerald-300 print:text-emerald-800">
                              Better Optimal Solution
                            </p>
                            {resp.betterSolution && (
                              <p className="text-slate-700 dark:text-slate-300 leading-relaxed print:text-slate-700">
                                {resp.betterSolution}
                              </p>
                            )}
                            {resp.betterSolutionCode && (
                              <pre className="text-xs font-mono bg-slate-900 dark:bg-[#060b16] border border-slate-800 text-slate-100 rounded-lg p-3 overflow-x-auto leading-relaxed print:bg-slate-100 print:text-slate-900">
                                {resp.betterSolutionCode}
                              </pre>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div>
                        <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1 print:text-slate-800">
                          Matched Keywords
                        </p>
                        <p className="text-emerald-700 dark:text-emerald-400 print:text-emerald-800">
                          {resp.matchedKeywords.length > 0
                            ? resp.matchedKeywords.join(' · ')
                            : 'None matched'}
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1 print:text-slate-800">
                          Missed Keywords
                        </p>
                        <p className="text-slate-600 dark:text-slate-400 print:text-slate-600">
                          {resp.missingKeywords.length > 0
                            ? resp.missingKeywords.join(' · ')
                            : 'All key concepts covered'}
                        </p>
                      </div>
                    </div>

                    {(resp.technicalFeedback || resp.communicationFeedback) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        {resp.technicalFeedback && (
                          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-700/80 print:bg-slate-50 print:border-slate-200">
                            <p className="font-semibold text-blue-700 dark:text-blue-300 mb-1 print:text-blue-800">
                              Technical Feedback
                            </p>
                            <p className="text-slate-700 dark:text-slate-300 leading-relaxed print:text-slate-700">
                              {resp.technicalFeedback}
                            </p>
                          </div>
                        )}
                        {resp.communicationFeedback && (
                          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-700/80 print:bg-slate-50 print:border-slate-200">
                            <p className="font-semibold text-sky-700 dark:text-sky-300 mb-1 print:text-sky-800">
                              Communication Feedback
                            </p>
                            <p className="text-slate-700 dark:text-slate-300 leading-relaxed print:text-slate-700">
                              {resp.communicationFeedback}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    <div>
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1 print:text-slate-800">
                        AI Evaluation &amp; Feedback
                      </p>
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed print:text-slate-700">
                        {resp.aiFeedback}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 print:text-slate-500">
                        Transparency Note: {resp.measurementNotes} · Audio not stored
                      </p>
                    </div>

                    {(resp.modelAnswer || resp.improvedAnswer) && (
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 print:border-slate-200">
                        <button
                          type="button"
                          onClick={() => toggleSampleAnswer(key)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-500 dark:hover:text-blue-300 print:hidden cursor-pointer"
                        >
                          {sampleOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                          {sampleOpen
                            ? 'Hide Model Answer & Rewritten Version'
                            : 'Show Model Answer & Rewritten Version'}
                        </button>

                        <div
                          className={`${
                            sampleOpen ? 'block' : 'hidden print:block'
                          } mt-3 space-y-3 text-xs`}
                        >
                          {resp.improvedAnswer && (
                            <div className="p-3.5 rounded-lg bg-blue-50 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-800/60 print:bg-blue-50/50 print:border-blue-100">
                              <p className="font-semibold text-blue-800 dark:text-blue-300 mb-1 print:text-blue-900">
                                Rewritten Version of Your Answer
                              </p>
                              <p className="text-slate-700 dark:text-slate-300 leading-relaxed print:text-slate-700">
                                {resp.improvedAnswer}
                              </p>
                            </div>
                          )}
                          {resp.modelAnswer && (
                            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-700/80 print:bg-slate-50 print:border-slate-200">
                              <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1 print:text-slate-900">
                                Model Benchmark Answer
                              </p>
                              <p className="text-slate-700 dark:text-slate-300 leading-relaxed print:text-slate-700">
                                {resp.modelAnswer}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
