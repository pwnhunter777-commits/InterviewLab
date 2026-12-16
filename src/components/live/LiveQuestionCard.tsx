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
    <div className="bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-ink">
              {question.isFollowUp ? 'Follow-up Question' : 'Interview Question'}
            </p>
            {question.isFollowUp && (
              <span className="text-xs font-medium text-accent">
                Probing Follow-up
              </span>
            )}
            {difficultyNotice && (
              <span className="text-xs font-medium text-accent">
                {difficultyNotice}
              </span>
            )}
          </div>
          <p className="text-xs text-muted mt-0.5 tabular-nums">
            {question.difficulty}, {timeLimitSec}s target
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 cursor-pointer"
              >
                <RotateCw
                  className={`w-3.5 h-3.5 text-accent ${
                    tts.speaking ? 'animate-spin' : ''
                  }`}
                />
                <span>Repeat Question</span>
              </button>
              <button
                type="button"
                onClick={tts.onToggleMute}
                aria-label={tts.muted ? 'Unmute interviewer voice' : 'Mute interviewer voice'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 cursor-pointer"
              >
                {tts.muted ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-muted" />
                    <span>Muted</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-accent" />
                    <span>Voice On</span>
                  </>
                )}
              </button>
              {tts.voices.length > 1 && (
                <select
                  aria-label="Interviewer voice"
                  value={tts.selectedVoiceUri}
                  onChange={(e) => tts.onSelectVoice(e.target.value)}
                  className="max-w-[150px] px-2.5 py-1.5 min-h-[36px] text-xs border border-line rounded-lg bg-canvas text-ink focus:border-accent focus:outline-none"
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-accent hover:opacity-85 cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>
                {showHint ? 'Hide Hints' : question.isCoding ? 'Coding Hints' : 'Keywords Hint'}
              </span>
            </button>
          )}
        </div>
      </div>

      <h2 className="text-lg font-semibold text-ink leading-snug">
        {question.prompt}
      </h2>

      {showHint && canShowHint && (
        <div className="p-3.5 bg-canvas border border-line rounded-lg text-xs text-muted space-y-2">
          {mode === 'demo' && question.expectedKeywords.length > 0 && (
            <p>
              <span className="font-semibold text-ink">
                Key concepts to address:{' '}
              </span>
              {question.expectedKeywords.join(', ')}
            </p>
          )}
          {question.codingHints && question.codingHints.length > 0 && (
            <div>
              <p className="font-semibold text-accent mb-1">
                Algorithmic Hints:
              </p>
              <ul className="space-y-1">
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
