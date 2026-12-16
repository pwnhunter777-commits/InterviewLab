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
        ['S · Situation', evaluation.star.situation],
        ['T · Task', evaluation.star.task],
        ['A · Action', evaluation.star.action],
        ['R · Result', evaluation.star.result],
      ] as const)
    : null;

  const hasExtendedScores =
    evaluation.grammarScore !== undefined ||
    evaluation.vocabularyScore !== undefined ||
    evaluation.confidenceScore !== undefined ||
    evaluation.structureScore !== undefined ||
    evaluation.answerQualityScore !== undefined;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Question Evaluation</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {evaluation.measurementNotes}
          </p>
        </div>
        <span className="text-2xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400 shrink-0">
          {evaluation.overallQuestionScore}/100
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center py-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Relevance</p>
          <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            {evaluation.relevanceScore}%
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Keywords</p>
          <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            {evaluation.keywordScore}%
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Communication</p>
          <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            {evaluation.communicationScore}%
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Filler Words</p>
          <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            {fillerStats
              ? `${fillerStats.fillerCount} (${fillerStats.fillerRatePer100Words}/100w)`
              : '—'}
          </p>
        </div>
      </div>

      {hasExtendedScores && (
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center text-xs">
            {evaluation.grammarScore !== undefined && (
              <div>
                <p className="text-slate-500 dark:text-slate-400">Grammar</p>
                <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {evaluation.grammarScore}%
                </p>
              </div>
            )}
            {evaluation.vocabularyScore !== undefined && (
              <div>
                <p className="text-slate-500 dark:text-slate-400">Vocabulary</p>
                <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {evaluation.vocabularyScore}%
                </p>
              </div>
            )}
            {evaluation.confidenceScore !== undefined && (
              <div>
                <p className="text-slate-500 dark:text-slate-400">Verbal Fluency</p>
                <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {evaluation.confidenceScore}%
                </p>
              </div>
            )}
            {evaluation.structureScore !== undefined && (
              <div>
                <p className="text-slate-500 dark:text-slate-400">Structure</p>
                <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {evaluation.structureScore}%
                </p>
              </div>
            )}
            {evaluation.answerQualityScore !== undefined && (
              <div>
                <p className="text-slate-500 dark:text-slate-400">Answer Quality</p>
                <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {evaluation.answerQualityScore}%
                </p>
              </div>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
            Verbal fluency score reflects transcript structure and measured speech pace/pauses—never facial emotion claims.
          </p>
        </div>
      )}

      <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
        {evaluation.aiFeedback}
      </p>

      {(evaluation.technicalFeedback || evaluation.communicationFeedback) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {evaluation.technicalFeedback && (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-800 space-y-1">
              <p className="font-semibold text-blue-600 dark:text-blue-400">Technical Accuracy</p>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                {evaluation.technicalFeedback}
              </p>
            </div>
          )}
          {evaluation.communicationFeedback && (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-800 space-y-1">
              <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                Communication Delivery
              </p>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                {evaluation.communicationFeedback}
              </p>
            </div>
          )}
        </div>
      )}

      {evaluation.evaluationDisclaimer && (
        <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs">
          <p className="font-semibold text-amber-600 dark:text-amber-400">
            {evaluation.evaluationDisclaimer}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {evaluation.timeComplexity && (
              <p className="text-slate-700 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Time Complexity:
                </span>{' '}
                <span className="font-mono text-blue-700 dark:text-blue-300">
                  {evaluation.timeComplexity}
                </span>
              </p>
            )}
            {evaluation.spaceComplexity && (
              <p className="text-slate-700 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Space Complexity:
                </span>{' '}
                <span className="font-mono text-blue-700 dark:text-blue-300">
                  {evaluation.spaceComplexity}
                </span>
              </p>
            )}
          </div>
          {evaluation.correctness && (
            <p className="text-slate-700 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-slate-100">Correctness:</span>{' '}
              {evaluation.correctness}
            </p>
          )}
          {evaluation.edgeCases && (
            <p className="text-slate-700 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-slate-100">Edge Cases:</span>{' '}
              {evaluation.edgeCases}
            </p>
          )}
          {evaluation.styleFeedback && (
            <p className="text-slate-700 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-slate-100">Style:</span>{' '}
              {evaluation.styleFeedback}
            </p>
          )}
          {evaluation.mistakesExplanation && (
            <div className="pt-1 border-t border-slate-200 dark:border-slate-800">
              <p className="font-semibold text-amber-700 dark:text-amber-300 mb-0.5">
                Mistakes &amp; Missing Cases
              </p>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                {evaluation.mistakesExplanation}
              </p>
            </div>
          )}
          {evaluation.betterSolution && (
            <div className="pt-1 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
              <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                Optimal Solution Strategy
              </p>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                {evaluation.betterSolution}
              </p>
              {evaluation.betterSolutionCode && (
                <pre className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-100 overflow-x-auto leading-relaxed">
                  {evaluation.betterSolutionCode}
                </pre>
              )}
            </div>
          )}
        </div>
      )}

      {starEntries && (
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-800 space-y-2">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            STAR Behavioral Check
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {starEntries.map(([label, item]) => (
              <div key={label} className="flex items-start gap-2">
                {item.met ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <CircleDashed className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{label}:</span>{' '}
                  <span className="text-slate-700 dark:text-slate-300">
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
          <p className="font-semibold text-emerald-600 dark:text-emerald-400 mb-1.5">Strengths</p>
          <ul className="space-y-1 text-slate-700 dark:text-slate-300 list-disc pl-4">
            {evaluation.strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-semibold text-amber-600 dark:text-amber-400 mb-1.5">Improvements</p>
          <ul className="space-y-1 text-slate-700 dark:text-slate-300 list-disc pl-4">
            {evaluation.improvements.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      </div>

      {(evaluation.modelAnswer || evaluation.improvedAnswer) && (
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setShowSampleAnswers((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-500 dark:hover:text-blue-300 cursor-pointer"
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
                <div className="p-3.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900">
                  <p className="font-semibold text-blue-700 dark:text-blue-300 mb-1">
                    Rewritten Version of Your Answer
                  </p>
                  <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                    {evaluation.improvedAnswer}
                  </p>
                </div>
              )}
              {evaluation.modelAnswer && (
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-800">
                  <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                    Model Benchmark Answer
                  </p>
                  <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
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
