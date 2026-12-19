import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Info,
  MessageSquare,
  Printer,
  Sparkles,
  Target,
} from 'lucide-react';
import { GdResult } from '../../types/interview';

interface GdReportViewProps {
  result: GdResult;
  onBackToArena: () => void;
}

const DIMENSION_LABELS: Array<{ key: keyof GdResult['categoryScores']; label: string }> = [
  { key: 'communication', label: 'Communication' },
  { key: 'contentRelevance', label: 'Content Relevance' },
  { key: 'clarity', label: 'Clarity' },
  { key: 'participation', label: 'Participation' },
  { key: 'leadership', label: 'Leadership' },
  { key: 'teamwork', label: 'Teamwork' },
  { key: 'listeningAndInteraction', label: 'Listening & Interaction' },
];

export const GdReportView: React.FC<GdReportViewProps> = ({ result, onBackToArena }) => {
  const isInsufficient = result.evaluationBasis === 'insufficient_data';
  const isTextOnly = result.evaluationBasis === 'text_only';

  const basisLabel =
    result.evaluationBasis === 'voice_and_chat'
      ? 'Voice Transcript + Meeting Chat'
      : result.evaluationBasis === 'voice_only'
      ? 'Consented Voice Transcript'
      : result.evaluationBasis === 'text_only'
      ? 'Limited: Meeting Chat Only'
      : 'Insufficient Participation Data';

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button
          type="button"
          onClick={onBackToArena}
          className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] text-xs font-semibold btn-brand-secondary rounded-lg cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Group Discussion Arena</span>
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] text-xs font-semibold btn-brand-secondary rounded-lg cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>Print / Save PDF</span>
        </button>
      </div>

      {/* Header Score Card */}
      <div className="bg-surface border border-line rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 text-xs text-muted font-mono">
              <span>{result.roomCode}</span>
              <span>•</span>
              <span>{basisLabel}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-ink font-display break-words">
              {result.topic}
            </h1>
          </div>

          <div className="shrink-0 bg-brand-soft border border-accent/35 rounded-xl px-5 py-3 text-center">
            <div className="text-[11px] uppercase tracking-wider text-muted font-semibold">
              Overall GD Score
            </div>
            <div className="text-3xl font-bold text-brand-gradient tabular-nums font-display mt-0.5">
              {result.overallScore}
              <span className="text-sm font-normal text-muted"> / 100</span>
            </div>
          </div>
        </div>

        {(isInsufficient || isTextOnly) && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
              isInsufficient
                ? 'bg-red-500/10 border-red-500/30 text-ink'
                : 'bg-amber-500/10 border-amber-500/30 text-ink'
            }`}
          >
            <AlertTriangle
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                isInsufficient ? 'text-red-500' : 'text-amber-500'
              }`}
            />
            <div>
              <p className="font-semibold">
                {isInsufficient
                  ? 'No Spoken or Written Contributions Recorded'
                  : 'Limited Text-Only Evaluation'}
              </p>
              <p className="text-muted mt-0.5">{result.evaluationNote}</p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-5 pt-2 border-t border-line text-xs text-muted">
          <div className="inline-flex items-center gap-1.5 tabular-nums">
            <Clock className="w-3.5 h-3.5 text-accent" />
            <span>Measured speaking time: {result.speakingDurationSec}s</span>
          </div>
          <div className="inline-flex items-center gap-1.5 tabular-nums">
            <MessageSquare className="w-3.5 h-3.5 text-accent" />
            <span>Chat contributions: {result.chatMessageCount}</span>
          </div>
        </div>
      </div>

      {/* Category Scores Grid */}
      <div className="bg-surface border border-line rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-accent" />
          <h2 className="text-base font-bold text-ink font-display">
            Dimension Breakdown
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {DIMENSION_LABELS.map((dim) => {
            const val = result.categoryScores[dim.key] ?? 0;
            return (
              <div key={dim.key} className="p-3.5 rounded-xl bg-canvas border border-line space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-ink">{dim.label}</span>
                  <span className="text-accent tabular-nums">{val}/100</span>
                </div>
                <div className="h-2 rounded-full bg-surface border border-line overflow-hidden">
                  <div
                    className="h-full bg-brand-bar transition-all duration-500"
                    style={{ width: `${Math.max(0, Math.min(100, val))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Summary & Observation */}
      <div className="bg-surface border border-line rounded-2xl p-6 space-y-3">
        <h2 className="text-base font-bold text-ink font-display">Executive Summary</h2>
        <p className="text-sm text-ink leading-relaxed">{result.summary}</p>
        <div className="p-3 rounded-lg bg-canvas border border-line text-xs text-muted flex items-start gap-2">
          <Info className="w-4 h-4 text-accent shrink-0 mt-0.5" />
          <span>{result.evaluationNote}</span>
        </div>
      </div>

      {/* Strengths, Weaknesses, Improvements */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-surface border border-line rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-ink">
            <CheckCircle2 className="w-4 h-4 text-accent" />
            <span>Strengths</span>
          </div>
          {result.strengths.length > 0 ? (
            <ul className="space-y-2 text-xs text-ink">
              {result.strengths.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-accent font-bold">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted">No spoken or chat strengths observed.</p>
          )}
        </div>

        <div className="bg-surface border border-line rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-ink">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            <span>Gaps & Weaknesses</span>
          </div>
          {result.weaknesses.length > 0 ? (
            <ul className="space-y-2 text-xs text-ink">
              {result.weaknesses.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-amber-500 font-bold">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted">No specific gaps flagged.</p>
          )}
        </div>

        <div className="bg-surface border border-line rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-ink">
            <Target className="w-4 h-4 text-accent" />
            <span>Actionable Improvements</span>
          </div>
          {result.improvements.length > 0 ? (
            <ul className="space-y-2 text-xs text-ink">
              {result.improvements.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-accent font-bold">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted">Keep practicing structured group discussions.</p>
          )}
        </div>
      </div>
    </div>
  );
};
