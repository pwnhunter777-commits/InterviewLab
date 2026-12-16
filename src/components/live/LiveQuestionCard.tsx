import React from 'react';
import { Lightbulb, RotateCw, Volume2, VolumeX } from 'lucide-react';
import { InterviewMode, InterviewQuestion } from '../../types/interview';

interface LiveQuestionCardProps {
  question: InterviewQuestion;
  mode: InterviewMode;
  timeLimitSec: number;
  showHint: boolean;
  onToggleHint: () => void;
  tts?: {
    supported: boolean;
    muted: boolean;
    speaking: boolean;
    voices: SpeechSynthesisVoice[];
    selectedVoiceUri: string;
    onSelectVoice: (uri: string) => void;
    onToggleMute: () => void;
    onReplay: () => void;
  };
  difficultyNotice?: string | null;
  extraControls?: React.ReactNode;
}

export const LiveQuestionCard: React.FC<LiveQuestionCardProps> = ({
  question,
  mode,
  timeLimitSec,
  showHint,
  onToggleHint,
  tts,
  difficultyNotice,
  extraControls,
}) => {
  const canShowHint =
    (mode === 'demo' && question.expectedKeywords.length > 0) ||
    Boolean(question.codingHints && question.codingHints.length > 0);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {question.isFollowUp ? 'Follow-up Question' : 'Interview Question'}
            </p>
            {question.isFollowUp && (
              <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
                · Probing Follow-up
              </span>
            )}
            {difficultyNotice && (
              <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                · {difficultyNotice}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {question.difficulty} · {timeLimitSec}s target
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tts?.supported && (
            <>
              <button
                type="button"
                onClick={tts.onReplay}
                title="Repeat question audio"
                aria-label="Repeat question audio"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCw
                  className={`w-3.5 h-3.5 text-blue-600 dark:text-blue-400 ${
                    tts.speaking ? 'animate-spin' : ''
                  }`}
                />
                <span>Repeat Question</span>
              </button>
              <button
                type="button"
                onClick={tts.onToggleMute}
                aria-label={tts.muted ? 'Unmute interviewer voice' : 'Mute interviewer voice'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#162033] border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                {tts.muted ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                    <span>Muted</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Voice On</span>
                  </>
                )}
              </button>
              {tts.voices.length > 1 && (
                <select
                  aria-label="Interviewer voice"
                  value={tts.selectedVoiceUri}
                  onChange={(e) => tts.onSelectVoice(e.target.value)}
                  className="max-w-[150px] px-2.5 py-1.5 min-h-[36px] text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-slate-100 dark:bg-[#162033] text-slate-800 dark:text-slate-200 focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Default Voice</option>
                  {tts.voices.slice(0, 8).map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              )}
            </>
          )}
          {extraControls}
          {canShowHint && (
            <button
              type="button"
              onClick={onToggleHint}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-500 dark:hover:text-blue-300 cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>
                {showHint ? 'Hide Hints' : question.isCoding ? 'Coding Hints' : 'Keywords Hint'}
              </span>
            </button>
          )}
        </div>
      </div>

      <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 leading-snug">
        {question.prompt}
      </h2>

      {showHint && canShowHint && (
        <div className="p-3.5 bg-slate-50 dark:bg-[#162033] border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-700 dark:text-slate-300 space-y-2">
          {mode === 'demo' && question.expectedKeywords.length > 0 && (
            <p>
              <span className="font-semibold text-slate-900 dark:text-white">
                Key concepts to address:{' '}
              </span>
              {question.expectedKeywords.join(', ')}
            </p>
          )}
          {question.codingHints && question.codingHints.length > 0 && (
            <div>
              <p className="font-semibold text-blue-600 dark:text-blue-400 mb-1">
                Algorithmic Hints:
              </p>
              <ul className="list-disc pl-4 space-y-1">
                {question.codingHints.map((hint, idx) => (
                  <li key={idx}>{hint}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
