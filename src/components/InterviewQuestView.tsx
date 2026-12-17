import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Gamepad2,
  Lock,
  RotateCcw,
  Star,
  XCircle,
} from 'lucide-react';
import {
  QUEST_LEVELS,
  QUEST_ROUND_SIZE,
  QUEST_UNLOCK_THRESHOLD,
  QuestLevel,
  QuestLevelId,
  QuestQuestion,
} from '../data/questQuestions';

interface InterviewQuestViewProps {
  userId: string;
}

type QuestScreen = 'MAP' | 'PLAYING' | 'RESULT' | 'STUDY';
type StarCount = 0 | 1 | 2 | 3;
type QuestProgressMap = Partial<Record<QuestLevelId, StarCount>>;

interface ShuffledRoundQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

function getStorageKey(userId: string): string {
  const safeUid = (userId || 'guest').trim() || 'guest';
  return `interviewlab:quest:stars:${safeUid}`;
}

function readStoredStars(userId: string): QuestProgressMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};

    const clean: QuestProgressMap = {};
    for (const level of QUEST_LEVELS) {
      const val = parsed[level.id];
      if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 3) {
        clean[level.id] = val as StarCount;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function writeStoredStars(userId: string, progress: QuestProgressMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(userId), JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildRoundQuestions(level: QuestLevel): ShuffledRoundQuestion[] {
  const selected = shuffleArray(level.questions).slice(0, QUEST_ROUND_SIZE);
  return selected.map((q: QuestQuestion) => {
    const indexedOptions = q.options.map((text, idx) => ({
      text,
      isCorrect: idx === q.correctIndex,
    }));
    const shuffledOptions = shuffleArray(indexedOptions);
    const correctIndex = shuffledOptions.findIndex((o) => o.isCorrect);

    return {
      id: q.id,
      question: q.question,
      options: shuffledOptions.map((o) => o.text),
      correctIndex: correctIndex >= 0 ? correctIndex : 0,
      explanation: q.explanation,
    };
  });
}

function computeStarsForFirstTry(firstTryCorrect: number): StarCount {
  if (firstTryCorrect >= 6) return 3;
  if (firstTryCorrect === 5) return 2;
  if (firstTryCorrect === 4) return 1;
  return 0;
}

function isLevelUnlocked(levelIndex: number, bestStars: QuestProgressMap): boolean {
  if (levelIndex === 0) return true;
  const previousLevel = QUEST_LEVELS[levelIndex - 1];
  return (bestStars[previousLevel.id] ?? 0) >= 1;
}

function StarRating({
  stars,
  sizeClass = 'w-4 h-4',
}: {
  stars: number;
  sizeClass?: string;
}) {
  return (
    <span className="inline-flex items-center gap-1" aria-label={`${stars} of 3 stars`}>
      {[1, 2, 3].map((slot) => {
        const earned = slot <= stars;
        return (
          <Star
            key={slot}
            className={`${sizeClass} ${
              earned
                ? 'text-amber-500 dark:text-amber-400 fill-current'
                : 'text-line'
            }`}
          />
        );
      })}
    </span>
  );
}

export const InterviewQuestView: React.FC<InterviewQuestViewProps> = ({ userId }) => {
  const [bestStars, setBestStars] = useState<QuestProgressMap>(() => readStoredStars(userId));
  const [screen, setScreen] = useState<QuestScreen>('MAP');
  const [activeLevelIndex, setActiveLevelIndex] = useState<number>(0);

  const [queue, setQueue] = useState<ShuffledRoundQuestion[]>([]);
  const [firstAttemptMap, setFirstAttemptMap] = useState<Record<string, boolean>>({});
  const [masteredCount, setMasteredCount] = useState<number>(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [lastEarnedStars, setLastEarnedStars] = useState<StarCount>(0);
  const [lastFirstTryCount, setLastFirstTryCount] = useState<number>(0);
  const [roundStep, setRoundStep] = useState<number>(0);

  useEffect(() => {
    setBestStars(readStoredStars(userId));
    setScreen('MAP');
    setQueue([]);
    setSelectedOption(null);
    setRoundStep(0);
  }, [userId]);

  const totalStarsEarned = useMemo(
    () => QUEST_LEVELS.reduce((sum, lvl) => sum + (bestStars[lvl.id] ?? 0), 0),
    [bestStars]
  );

  const activeLevel = QUEST_LEVELS[activeLevelIndex] ?? QUEST_LEVELS[0];
  const currentQuestion = queue[0] ?? null;
  const hasAnsweredCurrent = selectedOption !== null;
  const isCurrentRetry =
    currentQuestion !== null && firstAttemptMap[currentQuestion.id] === false;

  const startRound = (levelIndex: number) => {
    if (!isLevelUnlocked(levelIndex, bestStars)) return;
    const level = QUEST_LEVELS[levelIndex];
    setActiveLevelIndex(levelIndex);
    setQueue(buildRoundQuestions(level));
    setFirstAttemptMap({});
    setMasteredCount(0);
    setSelectedOption(null);
    setLastEarnedStars(0);
    setLastFirstTryCount(0);
    setRoundStep(0);
    setScreen('PLAYING');
  };

  const openStudy = (levelIndex: number) => {
    if (!isLevelUnlocked(levelIndex, bestStars)) return;
    setActiveLevelIndex(levelIndex);
    setScreen('STUDY');
  };

  const handleSelectOption = (optionIndex: number) => {
    if (!currentQuestion || hasAnsweredCurrent) return;
    const isCorrect = optionIndex === currentQuestion.correctIndex;
    setSelectedOption(optionIndex);
    setFirstAttemptMap((prev) =>
      prev[currentQuestion.id] === undefined
        ? { ...prev, [currentQuestion.id]: isCorrect }
        : prev
    );
  };

  const handleContinue = () => {
    if (!currentQuestion || selectedOption === null) return;
    const isCorrect = selectedOption === currentQuestion.correctIndex;

    if (isCorrect) {
      const remaining = queue.slice(1);
      const nextMastered = masteredCount + 1;

      if (remaining.length === 0) {
        const firstTryCorrect = Object.values(firstAttemptMap).filter(Boolean).length;
        const stars = computeStarsForFirstTry(firstTryCorrect);
        const currentBest = bestStars[activeLevel.id] ?? 0;

        if (stars > currentBest) {
          const updated: QuestProgressMap = {
            ...bestStars,
            [activeLevel.id]: stars,
          };
          setBestStars(updated);
          writeStoredStars(userId, updated);
        }

        setMasteredCount(nextMastered);
        setLastFirstTryCount(firstTryCorrect);
        setLastEarnedStars(stars);
        setQueue([]);
        setSelectedOption(null);
        setScreen('RESULT');
        return;
      }

      setMasteredCount(nextMastered);
      setQueue(remaining);
      setSelectedOption(null);
      setRoundStep((n) => n + 1);
      return;
    }

    // Missed question returns at the end of the round until answered correctly
    const requeued = [...queue.slice(1), currentQuestion];
    setQueue(requeued);
    setSelectedOption(null);
    setRoundStep((n) => n + 1);
  };

  if (screen === 'PLAYING' && currentQuestion) {
    const progressPercent = Math.round((masteredCount / QUEST_ROUND_SIZE) * 100);
    const isCorrectSelection =
      selectedOption !== null && selectedOption === currentQuestion.correctIndex;

    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setScreen('MAP')}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-[40px] text-xs font-medium text-ink bg-surface border border-line rounded-lg hover:bg-canvas cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All levels</span>
          </button>

          <div className="text-right">
            <p className="text-sm font-semibold text-ink">
              Level {activeLevel.levelNumber}: {activeLevel.title}
            </p>
            <p className="text-xs font-mono tabular-nums text-muted">
              {masteredCount} / {QUEST_ROUND_SIZE} completed · {queue.length} left
            </p>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="bg-surface border border-line rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-ink">
              {isCurrentRetry ? 'Reviewing missed question' : 'Round progress'}
            </span>
            <span className="font-mono tabular-nums font-semibold text-accent">
              {progressPercent}%
            </span>
          </div>
          <div
            className="w-full h-2.5 bg-canvas border border-line rounded-full overflow-hidden"
            role="progressbar"
            aria-valuenow={masteredCount}
            aria-valuemin={0}
            aria-valuemax={QUEST_ROUND_SIZE}
          >
            <div
              className="h-full bg-accent rounded-full transition-transform duration-200 origin-left"
              style={{
                width: '100%',
                transform: `scaleX(${masteredCount / QUEST_ROUND_SIZE})`,
              }}
            />
          </div>
        </div>

        {/* Question Card */}
        <section className="bg-surface border border-line rounded-xl p-5 sm:p-6 space-y-5">
          <h2 className="text-base sm:text-lg font-bold text-ink leading-snug">
            {currentQuestion.question}
          </h2>

          <div className="space-y-2.5">
            {currentQuestion.options.map((optionText, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrectOption = idx === currentQuestion.correctIndex;

              let optionStyle =
                'bg-canvas border-line text-ink hover:border-accent/60';
              if (hasAnsweredCurrent) {
                if (isCorrectOption) {
                  optionStyle = 'bg-accent/15 border-accent text-ink';
                } else if (isSelected) {
                  optionStyle =
                    'bg-red-500/10 border-red-600 dark:border-red-400 text-ink';
                } else {
                  optionStyle = 'bg-canvas border-line text-muted opacity-75';
                }
              }

              return (
                <button
                  key={`${roundStep}-${currentQuestion.id}-${idx}`}
                  type="button"
                  disabled={hasAnsweredCurrent}
                  onClick={() => handleSelectOption(idx)}
                  className={`w-full text-left p-3.5 sm:p-4 min-h-[48px] rounded-lg border transition-colors flex items-start justify-between gap-3 ${
                    hasAnsweredCurrent ? 'cursor-default' : 'cursor-pointer'
                  } ${optionStyle}`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="font-mono tabular-nums text-xs font-semibold text-muted pt-0.5 shrink-0">
                      {OPTION_LETTERS[idx]}.
                    </span>
                    <span className="text-sm leading-relaxed">{optionText}</span>
                  </div>

                  {hasAnsweredCurrent && isCorrectOption && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent shrink-0 pt-0.5">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Correct</span>
                    </span>
                  )}

                  {hasAnsweredCurrent && isSelected && !isCorrectOption && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400 shrink-0 pt-0.5">
                      <XCircle className="w-4 h-4" />
                      <span>Your choice</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {hasAnsweredCurrent && (
            <div className="pt-4 border-t border-line space-y-4">
              <div className="p-4 rounded-lg bg-canvas border border-line space-y-1.5">
                <p
                  className={`text-xs font-semibold ${
                    isCorrectSelection
                      ? 'text-accent'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {isCorrectSelection
                    ? 'Correct answer'
                    : 'Not quite — this question will return at the end of the round'}
                </p>
                <p className="text-sm text-ink leading-relaxed">
                  {currentQuestion.explanation}
                </p>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleContinue}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 cursor-pointer whitespace-nowrap"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  if (screen === 'RESULT') {
    const nextLevelIndex = activeLevelIndex + 1;
    const hasNextLevel = nextLevelIndex < QUEST_LEVELS.length;
    const nextLevelUnlocked =
      hasNextLevel && isLevelUnlocked(nextLevelIndex, bestStars);
    const unlockedThisRound = lastEarnedStars >= 1;

    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <section className="bg-surface border border-line rounded-xl p-6 sm:p-8 space-y-6 text-center">
          <div className="space-y-2">
            <p className="text-sm font-medium text-muted">
              Level {activeLevel.levelNumber}: {activeLevel.title}
            </p>
            <h1 className="text-2xl font-bold text-ink">
              {unlockedThisRound ? 'Round complete' : 'Round finished — keep practicing'}
            </h1>
          </div>

          <div className="flex flex-col items-center gap-3 py-2">
            <StarRating stars={lastEarnedStars} sizeClass="w-8 h-8" />
            <p className="text-lg font-mono tabular-nums font-bold text-ink">
              {lastFirstTryCount} / {QUEST_ROUND_SIZE} correct on the first try
            </p>
            <p className="text-sm text-muted max-w-md">
              {unlockedThisRound
                ? hasNextLevel
                  ? `You earned ${lastEarnedStars} ${
                      lastEarnedStars === 1 ? 'star' : 'stars'
                    } and unlocked Level ${nextLevelIndex + 1}: ${
                      QUEST_LEVELS[nextLevelIndex].title
                    }.`
                  : `You earned ${lastEarnedStars} ${
                      lastEarnedStars === 1 ? 'star' : 'stars'
                    } on the final round.`
                : `Score at least ${QUEST_UNLOCK_THRESHOLD} of ${QUEST_ROUND_SIZE} on the first try to earn a star and unlock the next level.`}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-line">
            {hasNextLevel && (
              <button
                type="button"
                disabled={!nextLevelUnlocked}
                onClick={() => startRound(nextLevelIndex)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              >
                {!nextLevelUnlocked && <Lock className="w-4 h-4" />}
                <span>Next level</span>
                {nextLevelUnlocked && <ArrowRight className="w-4 h-4" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => startRound(activeLevelIndex)}
              className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap ${
                !hasNextLevel || !nextLevelUnlocked
                  ? 'text-on-accent bg-accent hover:opacity-90'
                  : 'text-ink bg-canvas border border-line hover:border-accent/50'
              }`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play again</span>
            </button>

            <button
              type="button"
              onClick={() => openStudy(activeLevelIndex)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-accent" />
              <span>Study answers</span>
            </button>

            <button
              type="button"
              onClick={() => setScreen('MAP')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>All levels</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (screen === 'STUDY') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-ink">
              Level {activeLevel.levelNumber}: {activeLevel.title} — Study Guide
            </h1>
            <p className="text-sm text-muted mt-0.5">
              All {activeLevel.questions.length} questions, verified answers, and explanations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setScreen('MAP')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-[40px] text-xs font-medium text-ink bg-surface border border-line rounded-lg hover:bg-canvas cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All levels</span>
            </button>
            <button
              type="button"
              onClick={() => startRound(activeLevelIndex)}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-[40px] text-xs font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 cursor-pointer whitespace-nowrap"
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Play round</span>
            </button>
          </div>
        </div>

        <div className="space-y-4">
          {activeLevel.questions.map((item, qIndex) => (
            <article
              key={item.id}
              className="bg-surface border border-line rounded-xl p-5 space-y-3"
            >
              <h2 className="text-sm sm:text-base font-bold text-ink">
                {qIndex + 1}. {item.question}
              </h2>

              <ul className="space-y-1.5">
                {item.options.map((opt, optIdx) => {
                  const isCorrect = optIdx === item.correctIndex;
                  return (
                    <li
                      key={`${item.id}-opt-${optIdx}`}
                      className={`px-3 py-2 rounded-lg text-xs sm:text-sm flex items-start justify-between gap-3 ${
                        isCorrect
                          ? 'bg-accent/10 border border-accent/40 text-ink font-medium'
                          : 'bg-canvas text-muted'
                      }`}
                    >
                      <span>
                        <span className="font-mono mr-2">{OPTION_LETTERS[optIdx]}.</span>
                        {opt}
                      </span>
                      {isCorrect && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Answer</span>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>

              <p className="text-xs sm:text-sm text-muted pt-2 border-t border-line leading-relaxed">
                <strong className="text-ink">Explanation:</strong> {item.explanation}
              </p>
            </article>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-ink">Interview Quest</h1>
        </div>

        <div className="flex items-center gap-3 bg-surface border border-line rounded-xl px-4 py-2.5 shrink-0">
          <Star className="w-4 h-4 text-amber-500 dark:text-amber-400 fill-current shrink-0" />
          <span className="text-sm font-mono tabular-nums font-bold text-ink">
            {totalStarsEarned} / {QUEST_LEVELS.length * 3} stars
          </span>
        </div>
      </div>

      <section className="bg-surface border border-line rounded-xl p-4 sm:p-5 text-xs sm:text-sm text-muted flex flex-wrap items-center justify-between gap-2">
        <span>
          Each round picks {QUEST_ROUND_SIZE} random questions. Missed questions return at the end until answered correctly.
        </span>
        <span className="font-medium text-ink">
          4+ first-try = 1 star (unlocks next) · 5 = 2 stars · 6 = 3 stars
        </span>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {QUEST_LEVELS.map((level, index) => {
          const unlocked = isLevelUnlocked(index, bestStars);
          const stars = bestStars[level.id] ?? 0;

          return (
            <section
              key={level.id}
              className={`bg-surface border border-line rounded-xl p-5 flex flex-col justify-between gap-4 ${
                unlocked ? '' : 'opacity-75'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-mono tabular-nums font-semibold text-muted">
                    Level {level.levelNumber} · {level.questions.length} questions
                  </span>
                  <StarRating stars={stars} />
                </div>

                <h2 className="text-base font-bold text-ink">{level.title}</h2>
                <p className="text-xs sm:text-sm text-muted leading-relaxed">
                  {level.summary}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-line">
                {unlocked ? (
                  <>
                    <button
                      type="button"
                      onClick={() => startRound(index)}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-[40px] text-xs font-semibold text-on-accent bg-accent rounded-lg hover:opacity-90 cursor-pointer whitespace-nowrap"
                    >
                      <span>{stars > 0 ? 'Play again' : 'Start level'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openStudy(index)}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-[40px] text-xs font-medium text-ink bg-canvas border border-line rounded-lg hover:border-accent/50 cursor-pointer whitespace-nowrap"
                    >
                      <span>Study answers</span>
                    </button>
                  </>
                ) : (
                  <div className="inline-flex items-center gap-2 text-xs text-muted min-h-[40px]">
                    <span>
                      Earn at least 1 star in Level {level.levelNumber - 1} to unlock
                    </span>
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
