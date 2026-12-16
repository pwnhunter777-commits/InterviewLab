import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, CircleDashed } from 'lucide-react';
import { EvaluationResult } from '../../types/interview';

interface LiveEvaluationCardProps {
  evaluation: EvaluationResult;
  fillerStats?: {
    fillerCount: number;
    fillerRatePer100Words: number;
  };
  extraContent?: React.ReactNode;
}

export const LiveEvaluationCard: React.FC<LiveEvaluationCardProps> = ({
  evaluation,
  fillerStats,
  extraContent,
}) => {
  const [showSampleAnswers, setShowSampleAnswers] = useState(false);

  const starEntries = evaluation.star
    ? ([
        ['S: Situation', evaluation.star.situation],
        ['T: Task', evaluation.star.task],
        ['A: Action', evaluation.star.action],
        ['R: Result', evaluation.star.result],
      ] as const)
    : null;

  const hasExtendedScores =
    evaluation.grammarScore !== undefined ||
    evaluation.vocabularyScore !== undefined ||
    evaluation.confidenceScore !== undefined ||
    evaluation.structureScore !== undefined ||
    evaluation.answerQualityScore !== undefined;

  return (
    <div className="bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-4 border-b border-line pb-4">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-ink">Question Evaluation</h3>
          <p className="text-xs text-muted mt-0.5">
            {evaluation.measurementNotes}
          </p>
        </div>
        <span className="text-2xl font-bold font-mono tabular-nums text-accent shrink-0">
          {evaluation.overallQuestionScore}/100
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center py-2 border-b border-line">
        <div>
          <p className="text-xs text-muted">Relevance</p>
          <p className="text-base font-semibold font-mono tabular-nums text-ink mt-0.5">
            {evaluation.relevanceScore}%
          </p>
        </div>
        <div>
          <p className="text-xs text-muted">Keywords</p>
          <p className="text-base font-semibold font-mono tabular-nums text-ink mt-0.5">
            {evaluation.keywordScore}%
          </p>
        </div>
        <div>
          <p className="text-xs text-muted">Communication</p>
          <p className="text-base font-semibold font-mono tabular-nums text-ink mt-0.5">
            {evaluation.communicationScore}%
          </p>
        </div>
        <div>
          <p className="text-xs text-muted">Filler Words</p>
          <p className="text-base font-semibold font-mono tabular-nums text-ink mt-0.5">
            {fillerStats
              ? `${fillerStats.fillerCount} (${fillerStats.fillerRatePer100Words}/100w)`
              : '—'}
          </p>
        </div>
      </div>

      {hasExtendedScores && (
        <div className="p-3 rounded-lg bg-canvas border border-line space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center text-xs">
            {evaluation.grammarScore !== undefined && (
              <div>
                <p className="text-muted">Grammar</p>
                <p className="font-mono font-semibold tabular-nums text-ink mt-0.5">
                  {evaluation.grammarScore}%
                </p>
              </div>
            )}
            {evaluation.vocabularyScore !== undefined && (
              <div>
                <p className="text-muted">Vocabulary</p>
                <p className="font-mono font-semibold tabular-nums text-ink mt-0.5">
                  {evaluation.vocabularyScore}%
                </p>
              </div>
            )}
            {evaluation.confidenceScore !== undefined && (
              <div>
                <p className="text-muted">Verbal Fluency</p>
                <p className="font-mono font-semibold tabular-nums text-ink mt-0.5">
                  {evaluation.confidenceScore}%
                </p>
              </div>
            )}
            {evaluation.structureScore !== undefined && (
              <div>
                <p className="text-muted">Structure</p>
                <p className="font-mono font-semibold tabular-nums text-ink mt-0.5">
                  {evaluation.structureScore}%
                </p>
              </div>
            )}
            {evaluation.answerQualityScore !== undefined && (
              <div>
                <p className="text-muted">Answer Quality</p>
                <p className="font-mono font-semibold tabular-nums text-ink mt-0.5">
                  {evaluation.answerQualityScore}%
                </p>
              </div>
            )}
          </div>
          <p className="text-[11px] text-muted text-center">
            Verbal fluency score reflects transcript structure and measured speech pace/pauses—never facial emotion claims.
          </p>
        </div>
      )}

      <p className="text-sm text-ink leading-relaxed">
        {evaluation.aiFeedback}
      </p>

      {(evaluation.technicalFeedback || evaluation.communicationFeedback) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {evaluation.technicalFeedback && (
            <div className="p-3 rounded-lg bg-canvas border border-line space-y-1">
              <p className="font-semibold text-accent">Technical Accuracy</p>
              <p className="text-muted leading-relaxed">
                {evaluation.technicalFeedback}
              </p>
            </div>
          )}
          {evaluation.communicationFeedback && (
            <div className="p-3 rounded-lg bg-canvas border border-line space-y-1">
              <p className="font-semibold text-accent">
                Communication Delivery
              </p>
              <p className="text-muted leading-relaxed">
                {evaluation.communicationFeedback}
              </p>
            </div>
          )}
        </div>
      )}

      {evaluation.evaluationDisclaimer && (
        <div className="p-4 rounded-lg bg-canvas border border-line space-y-2.5 text-xs">
          <p className="font-semibold text-ink">
            {evaluation.evaluationDisclaimer}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {evaluation.timeComplexity && (
              <p className="text-muted">
                <span className="font-semibold text-ink">
                  Time Complexity:
                </span>{' '}
                <span className="font-mono text-accent">
                  {evaluation.timeComplexity}
                </span>
              </p>
            )}
            {evaluation.spaceComplexity && (
              <p className="text-muted">
                <span className="font-semibold text-ink">
                  Space Complexity:
                </span>{' '}
                <span className="font-mono text-accent">
                  {evaluation.spaceComplexity}
                </span>
              </p>
            )}
          </div>
          {evaluation.correctness && (
            <p className="text-muted">
              <span className="font-semibold text-ink">Correctness:</span>{' '}
              {evaluation.correctness}
            </p>
          )}
          {evaluation.edgeCases && (
            <p className="text-muted">
              <span className="font-semibold text-ink">Edge Cases:</span>{' '}
              {evaluation.edgeCases}
            </p>
          )}
          {evaluation.styleFeedback && (
            <p className="text-muted">
              <span className="font-semibold text-ink">Style:</span>{' '}
              {evaluation.styleFeedback}
            </p>
          )}
          {evaluation.mistakesExplanation && (
            <div className="pt-1 border-t border-line">
              <p className="font-semibold text-ink mb-0.5">
                Mistakes &amp; Missing Cases
              </p>
              <p className="text-muted leading-relaxed">
                {evaluation.mistakesExplanation}
              </p>
            </div>
          )}
          {evaluation.betterSolution && (
            <div className="pt-1 border-t border-line space-y-1.5">
              <p className="font-semibold text-accent">
                Optimal Solution Strategy
              </p>
              <p className="text-muted leading-relaxed">
                {evaluation.betterSolution}
              </p>
              {evaluation.betterSolutionCode && (
                <pre className="p-3 rounded-lg bg-surface border border-line text-[11px] font-mono text-ink overflow-x-auto leading-relaxed">
                  {evaluation.betterSolutionCode}
                </pre>
              )}
            </div>
          )}
        </div>
      )}

      {starEntries && (
        <div className="p-3.5 rounded-lg bg-canvas border border-line space-y-2">
          <p className="text-xs font-semibold text-ink">
            STAR Behavioral Check
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {starEntries.map(([label, item]) => (
              <div key={label} className="flex items-start gap-2">
                {item.met ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                ) : (
                  <CircleDashed className="w-3.5 h-3.5 text-muted shrink-0 mt-0.5" />
                )}
                <div>
                  <span className="font-semibold text-ink">{label}:</span>{' '}
                  <span className="text-muted">
                    {item.note || (item.met ? 'Covered' : 'Missing')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {extraContent}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-1">
        <div>
          <p className="font-semibold text-accent mb-1.5">Strengths</p>
          <ul className="space-y-1 text-muted">
            {evaluation.strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-semibold text-ink mb-1.5">Improvements</p>
          <ul className="space-y-1 text-muted">
            {evaluation.improvements.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      </div>

      {(evaluation.modelAnswer || evaluation.improvedAnswer) && (
        <div className="pt-2 border-t border-line">
          <button
            type="button"
            onClick={() => setShowSampleAnswers((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:opacity-85 cursor-pointer"
          >
            {showSampleAnswers ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
            <span>
              {showSampleAnswers
                ? 'Hide Model & Rewritten Answer'
                : 'View Model Answer & Rewritten Version'}
            </span>
          </button>

          {showSampleAnswers && (
            <div className="mt-3 space-y-3 text-xs">
              {evaluation.improvedAnswer && (
                <div className="p-3.5 rounded-lg bg-accent/10 border border-accent/40">
                  <p className="font-semibold text-accent mb-1">
                    Rewritten Version of Your Answer
                  </p>
                  <p className="text-ink leading-relaxed">
                    {evaluation.improvedAnswer}
                  </p>
                </div>
              )}
              {evaluation.modelAnswer && (
                <div className="p-3.5 rounded-lg bg-canvas border border-line">
                  <p className="font-semibold text-ink mb-1">
                    Model Benchmark Answer
                  </p>
                  <p className="text-muted leading-relaxed">
                    {evaluation.modelAnswer}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
