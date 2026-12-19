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
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadScorecard}
            disabled={downloadingCard || loading}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] text-xs font-semibold text-ink bg-surface border border-line rounded-lg hover:bg-canvas disabled:opacity-50 cursor-pointer"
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
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] text-xs font-semibold text-ink bg-surface border border-line rounded-lg hover:bg-canvas disabled:opacity-50 cursor-pointer"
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
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] text-xs font-medium text-ink bg-surface border border-line rounded-lg hover:bg-canvas cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] text-xs font-medium text-ink bg-surface border border-line rounded-lg hover:bg-canvas cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Report
          </button>
          <button
            type="button"
            onClick={onStartNew}
            className="px-4 min-h-[38px] text-xs font-semibold btn-brand-primary rounded-lg hover:opacity-90 cursor-pointer"
          >
            New Interview
          </button>
        </div>
      </div>

      {exportError && (
        <div className="p-3.5 rounded-xl bg-canvas border border-line text-xs text-ink flex items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-accent" />
            <span>{exportError}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportError(null)}
            className="font-semibold text-accent hover:underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Executive Summary Banner */}
      <section className="bg-surface border border-line rounded-xl p-6 sm:p-8 print:bg-[#FFFFFF] print:border-[#D6E0F2] print:text-[#020D2F]">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 border-b border-line pb-6 print:border-[#D6E0F2]">
          <div>
            <p className="text-xs text-muted mb-1 print:text-[#465475]">
              {session.mode === 'pro'
                ? 'Pro Mode'
                : session.mode === 'timed_mock'
                ? 'Timed Full Mock'
                : 'Demo Mode'}
              , {session.categoryName}
              {session.difficultyTier ? `, ${session.difficultyTier}` : ''}
              {session.personality ? `, ${session.personality.replace('_', ' ')}` : ''}
              {session.companyStyleName ? `, ${session.companyStyleName}` : ''},{' '}
              {formatFirestoreDate(session.createdAt)}
            </p>
            <h1 className="text-2xl font-bold text-ink print:text-[#020D2F]">
              Interview Performance Report
            </h1>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-bold font-mono tabular-nums text-accent print:text-[#1C59C7]">
              {session.overallScore}
            </span>
            <span className="text-sm font-mono text-muted print:text-[#465475]">
              / 100 Overall
            </span>
          </div>
        </div>

        {/* 6-Metric Breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 py-6 border-b border-line print:border-[#D6E0F2]">
          <div>
            <p className="text-xs text-muted print:text-[#465475]">
              Relevance
            </p>
            <p className="text-xl font-semibold font-mono tabular-nums text-ink mt-1 print:text-[#020D2F]">
              {session.relevanceScore}%
            </p>
          </div>
          <div>
            <p className="text-xs text-muted print:text-[#465475]">
              Keyword Match
            </p>
            <p className="text-xl font-semibold font-mono tabular-nums text-ink mt-1 print:text-[#020D2F]">
              {session.keywordCoverageScore}%
            </p>
          </div>
          <div>
            <p className="text-xs text-muted print:text-[#465475]">
              Communication
            </p>
            <p className="text-xl font-semibold font-mono tabular-nums text-ink mt-1 print:text-[#020D2F]">
              {session.clarityScore}%
            </p>
          </div>
          <div>
            <p className="text-xs text-muted print:text-[#465475]">
              Avg Speaking Pace
            </p>
            <p className="text-xl font-semibold font-mono tabular-nums text-ink mt-1 print:text-[#020D2F]">
              {session.avgWpm} WPM
            </p>
          </div>
          <div>
            <p className="text-xs text-muted print:text-[#465475]">
              Filler Words
            </p>
            <p className="text-xl font-semibold font-mono tabular-nums text-ink mt-1 print:text-[#020D2F]">
              {totalFillers}{' '}
              <span className="text-xs font-normal text-muted print:text-[#465475]">
                ({avgFillerRate}/100w)
              </span>
            </p>
          </div>
          <div>
            <p className="text-xs text-muted print:text-[#465475]">
              Total Speaking Time
            </p>
            <p className="text-xl font-semibold font-mono tabular-nums text-ink mt-1 print:text-[#020D2F]">
              {session.totalDurationSec}s
            </p>
          </div>
        </div>

        {/* Executive Feedback & Strengths/Improvements */}
        <div className="pt-6 space-y-6">
          <div>
            <h2 className="text-sm font-semibold text-ink mb-2 print:text-[#020D2F]">
              Executive AI Assessment
            </h2>
            <p className="text-sm text-ink leading-relaxed print:text-[#020D2F]">
              {session.summaryFeedback || 'Session evaluation completed.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-4 rounded-lg bg-canvas border border-line print:bg-[#F3F6FC] print:border-[#D6E0F2]">
              <h3 className="text-xs font-semibold text-accent mb-2 print:text-[#1C59C7]">
                Key Strengths Observed
              </h3>
              <ul className="space-y-1.5 text-sm text-ink print:text-[#020D2F]">
                {session.topStrengths.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-lg bg-canvas border border-line print:bg-[#F3F6FC] print:border-[#D6E0F2]">
              <h3 className="text-xs font-semibold text-ink mb-2 print:text-[#020D2F]">
                Actionable Next Improvements
              </h3>
              <ul className="space-y-1.5 text-sm text-ink print:text-[#020D2F]">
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
        <section className="bg-surface border border-line rounded-xl p-6 print:bg-[#FFFFFF] print:border-[#D6E0F2]">
          <h2 className="text-base font-semibold text-ink mb-1 print:text-[#020D2F]">
            Question-by-Question Score Breakdown
          </h2>
          <p className="text-xs text-muted mb-5 print:text-[#465475]">
            Comparing overall score, content relevance, and keyword coverage across questions
          </p>
          <div className="space-y-4">
            {responses.map((resp, idx) => (
              <div key={resp.id || idx} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-ink truncate pr-4 print:text-[#020D2F]">
                    Q{idx + 1}: {resp.questionPrompt}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-ink shrink-0 print:text-[#020D2F]">
                    {resp.overallQuestionScore}/100
                  </span>
                </div>
                <div className="w-full h-2.5 bg-canvas rounded-full overflow-hidden print:bg-[#F3F6FC]">
                  <div
                    className={`h-full rounded-full ${
                      resp.overallQuestionScore >= 75
                        ? 'bg-accent print:bg-[#1C59C7]'
                        : resp.overallQuestionScore >= 55
                        ? 'bg-accent/70 print:bg-[#1C59C7]'
                        : 'bg-muted print:bg-[#465475]'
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
      <section className="bg-surface border border-line rounded-xl overflow-hidden print:bg-[#FFFFFF] print:border-[#D6E0F2]">
        <div className="px-6 py-4 border-b border-line print:border-[#D6E0F2]">
          <h2 className="text-base font-semibold text-ink print:text-[#020D2F]">
            Detailed Question &amp; Telemetry Audit
          </h2>
          <p className="text-xs text-muted print:text-[#465475]">
            Explicitly separates directly measured audio/video signals from AI rubric evaluations
          </p>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-14 bg-canvas rounded animate-pulse" />
            ))}
          </div>
        ) : responses.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted">
            No individual question records were found for this session.
          </div>
        ) : (
          <div className="divide-y divide-line print:divide-[#D6E0F2]">
            {responses.map((resp, idx) => {
              const key = resp.id || resp.questionId || String(idx);
              const isOpen = expandedId === key;
              const sampleOpen = Boolean(openSampleIds[key]);
              const starEntries = resp.star
                ? ([
                    ['S: Situation', resp.star.situation],
                    ['T: Task', resp.star.task],
                    ['A: Action', resp.star.action],
                    ['R: Result', resp.star.result],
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
                      <p className="text-xs text-muted mb-1 print:text-[#465475]">
                        {resp.isFollowUp ? 'Follow-up, ' : `Question ${idx + 1}, `}
                        {resp.speakingDurationSec}s, {resp.wpm} WPM, Voice: {resp.voiceClarityLabel}
                        {resp.fillerCount !== undefined
                          ? `, ${resp.fillerCount} fillers (${resp.fillerRatePer100 ?? 0}/100w)`
                          : ''}
                        , {resp.eyeContactStatus}
                      </p>
                      <h3 className="text-sm font-semibold text-ink print:text-[#020D2F]">
                        {resp.questionPrompt}
                      </h3>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono tabular-nums text-sm font-bold text-ink print:text-[#020D2F]">
                        {resp.overallQuestionScore}/100
                      </span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-muted print:hidden" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-muted print:hidden" />
                      )}
                    </div>
                  </button>

                  <div
                    className={`${
                      isOpen ? 'block' : 'hidden print:block'
                    } mt-5 pt-5 border-t border-line space-y-5 text-sm print:border-[#D6E0F2]`}
                  >
                    {/* Measured Telemetry Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 bg-canvas border border-line rounded-lg p-4 text-xs print:bg-[#F3F6FC] print:border-[#D6E0F2]">
                      <div>
                        <p className="text-muted print:text-[#465475]">
                          Speaking Duration
                        </p>
                        <p className="font-mono tabular-nums font-semibold text-ink mt-0.5 print:text-[#020D2F]">
                          {resp.speakingDurationSec}s ({resp.wordCount} words)
                        </p>
                      </div>
                      <div>
                        <p className="text-muted print:text-[#465475]">
                          Pace &amp; Pauses
                        </p>
                        <p className="font-mono tabular-nums font-semibold text-ink mt-0.5 print:text-[#020D2F]">
                          {resp.wpm} WPM, {resp.pauseCount} pauses
                        </p>
                      </div>
                      <div>
                        <p className="text-muted print:text-[#465475]">
                          Filler Words
                        </p>
                        <p className="font-mono tabular-nums font-semibold text-ink mt-0.5 print:text-[#020D2F]">
                          {resp.fillerCount !== undefined
                            ? `${resp.fillerCount} (${resp.fillerRatePer100 ?? 0}/100w)`
                            : '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted print:text-[#465475]">
                          Voice Level (Measured)
                        </p>
                        <p className="font-mono tabular-nums font-semibold text-ink mt-0.5 print:text-[#020D2F]">
                          {resp.voiceClarityLabel} ({resp.voiceClarityDb} dBFS)
                        </p>
                      </div>
                      <div>
                        <p className="text-muted print:text-[#465475]">
                          Face Position (Approx. Cue)
                        </p>
                        <p className="font-mono tabular-nums font-semibold text-ink mt-0.5 print:text-[#020D2F]">
                          {resp.eyeContactRatio >= 0
                            ? `${resp.eyeContactRatio}% face centered`
                            : 'Unavailable'}
                        </p>
                      </div>
                    </div>

                    {/* Extended AI Sub-scores */}
                    {hasExtendedScores && (
                      <div className="p-4 rounded-lg bg-canvas border border-line space-y-2 print:bg-[#F3F6FC] print:border-[#D6E0F2]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-ink print:text-[#020D2F]">
                            AI Rubric Sub-Scores
                          </p>
                          <span className="text-[11px] text-muted print:text-[#465475]">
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
                                <p className="text-muted print:text-[#465475]">
                                  {label}
                                </p>
                                <p className="font-mono tabular-nums font-semibold text-ink mt-0.5 print:text-[#020D2F]">
                                  {val}/100
                                </p>
                              </div>
                            ) : null
                          )}
                        </div>
                      </div>
                    )}

                    {starEntries && (
                      <div className="p-4 rounded-lg bg-canvas border border-line space-y-2 print:bg-[#F3F6FC] print:border-[#D6E0F2]">
                        <p className="text-xs font-semibold text-ink print:text-[#020D2F]">
                          STAR Behavioral Breakdown
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          {starEntries.map(([label, item]) => (
                            <div key={label} className="flex items-start gap-2">
                              {item.met ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5 print:text-[#1C59C7]" />
                              ) : (
                                <CircleDashed className="w-3.5 h-3.5 text-muted shrink-0 mt-0.5 print:text-[#465475]" />
                              )}
                              <div>
                                <span className="font-semibold text-ink print:text-[#020D2F]">
                                  {label}:
                                </span>{' '}
                                <span className="text-muted print:text-[#465475]">
                                  {item.note || (item.met ? 'Covered' : 'Missing')}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <p className="text-xs font-semibold text-ink mb-1 print:text-[#020D2F]">
                        Captured Transcript (
                        {TRANSCRIPT_SOURCE_LABELS[resp.transcriptSource] || 'None'})
                      </p>
                      <p className="text-sm text-ink bg-canvas border border-line rounded-lg p-3.5 leading-relaxed print:bg-[#F3F6FC] print:border-[#D6E0F2] print:text-[#020D2F]">
                        {resp.transcript || 'No transcript recorded.'}
                      </p>
                    </div>

                    {resp.submittedCode && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-ink print:text-[#020D2F]">
                            Submitted Code ({resp.codeLanguage || 'python'})
                          </p>
                          <button
                            type="button"
                            onClick={() => handleDownloadCodingPdf(resp, key)}
                            disabled={downloadingCodingKey === key}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-accent bg-accent/10 border border-accent/40 rounded-lg hover:bg-accent/15 disabled:opacity-50 print:hidden cursor-pointer"
                          >
                            {downloadingCodingKey === key ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <FileDown className="w-3.5 h-3.5" />
                            )}
                            Download Coding PDF
                          </button>
                        </div>
                        <pre className="text-xs font-mono bg-canvas border border-line text-ink rounded-lg p-3.5 overflow-x-auto leading-relaxed print:bg-[#F3F6FC] print:border-[#D6E0F2] print:text-[#020D2F]">
                          {resp.submittedCode}
                        </pre>
                        {resp.codeReviewNote && (
                          <p className="text-xs text-ink bg-canvas border border-line rounded-lg p-3 print:bg-[#F3F6FC] print:border-[#D6E0F2] print:text-[#020D2F]">
                            {resp.codeReviewNote}
                          </p>
                        )}
                        {resp.mistakesExplanation && (
                          <div className="p-3.5 rounded-lg bg-canvas border border-line text-xs print:bg-[#F3F6FC] print:border-[#D6E0F2]">
                            <p className="font-semibold text-ink mb-1 print:text-[#020D2F]">
                              Mistakes &amp; Edge-Case Gaps
                            </p>
                            <p className="text-ink leading-relaxed print:text-[#020D2F]">
                              {resp.mistakesExplanation}
                            </p>
                          </div>
                        )}
                        {(resp.betterSolution || resp.betterSolutionCode) && (
                          <div className="p-3.5 rounded-lg bg-accent/10 border border-accent/40 text-xs space-y-2 print:bg-[#F3F6FC] print:border-[#D6E0F2]">
                            <p className="font-semibold text-accent print:text-[#1C59C7]">
                              Better Optimal Solution
                            </p>
                            {resp.betterSolution && (
                              <p className="text-ink leading-relaxed print:text-[#020D2F]">
                                {resp.betterSolution}
                              </p>
                            )}
                            {resp.betterSolutionCode && (
                              <pre className="text-xs font-mono bg-canvas border border-line text-ink rounded-lg p-3 overflow-x-auto leading-relaxed print:bg-[#FFFFFF] print:border-[#D6E0F2] print:text-[#020D2F]">
                                {resp.betterSolutionCode}
                              </pre>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div>
                        <p className="font-semibold text-ink mb-1 print:text-[#020D2F]">
                          Matched Keywords
                        </p>
                        <p className="text-accent print:text-[#1C59C7]">
                          {resp.matchedKeywords.length > 0
                            ? resp.matchedKeywords.join(', ')
                            : 'None matched'}
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold text-ink mb-1 print:text-[#020D2F]">
                          Missed Keywords
                        </p>
                        <p className="text-muted print:text-[#465475]">
                          {resp.missingKeywords.length > 0
                            ? resp.missingKeywords.join(', ')
                            : 'All key concepts covered'}
                        </p>
                      </div>
                    </div>

                    {(resp.technicalFeedback || resp.communicationFeedback) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        {resp.technicalFeedback && (
                          <div className="p-3.5 rounded-lg bg-canvas border border-line print:bg-[#F3F6FC] print:border-[#D6E0F2]">
                            <p className="font-semibold text-accent mb-1 print:text-[#1C59C7]">
                              Technical Feedback
                            </p>
                            <p className="text-ink leading-relaxed print:text-[#020D2F]">
                              {resp.technicalFeedback}
                            </p>
                          </div>
                        )}
                        {resp.communicationFeedback && (
                          <div className="p-3.5 rounded-lg bg-canvas border border-line print:bg-[#F3F6FC] print:border-[#D6E0F2]">
                            <p className="font-semibold text-accent mb-1 print:text-[#1C59C7]">
                              Communication Feedback
                            </p>
                            <p className="text-ink leading-relaxed print:text-[#020D2F]">
                              {resp.communicationFeedback}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    <div>
                      <p className="text-xs font-semibold text-ink mb-1 print:text-[#020D2F]">
                        AI Evaluation &amp; Feedback
                      </p>
                      <p className="text-sm text-ink leading-relaxed print:text-[#020D2F]">
                        {resp.aiFeedback}
                      </p>
                      <p className="text-xs text-muted mt-2 print:text-[#465475]">
                        Transparency Note: {resp.measurementNotes} (Audio not stored)
                      </p>
                    </div>

                    {(resp.modelAnswer || resp.improvedAnswer) && (
                      <div className="pt-3 border-t border-line print:border-[#D6E0F2]">
                        <button
                          type="button"
                          onClick={() => toggleSampleAnswer(key)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline print:hidden cursor-pointer"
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
                            <div className="p-3.5 rounded-lg bg-accent/10 border border-accent/40 print:bg-[#F3F6FC] print:border-[#D6E0F2]">
                              <p className="font-semibold text-accent mb-1 print:text-[#1C59C7]">
                                Rewritten Version of Your Answer
                              </p>
                              <p className="text-ink leading-relaxed print:text-[#020D2F]">
                                {resp.improvedAnswer}
                              </p>
                            </div>
                          )}
                          {resp.modelAnswer && (
                            <div className="p-3.5 rounded-lg bg-canvas border border-line print:bg-[#F3F6FC] print:border-[#D6E0F2]">
                              <p className="font-semibold text-ink mb-1 print:text-[#020D2F]">
                                Model Benchmark Answer
                              </p>
                              <p className="text-ink leading-relaxed print:text-[#020D2F]">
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
