import { describe, expect, it } from 'vitest';
import {
  QUEST_LEVELS,
  QUEST_ROUND_SIZE,
  QUEST_UNLOCK_THRESHOLD,
} from '../questQuestions';

describe('src/data/questQuestions', () => {
  it('defines 5 ordered levels with 10 unique, well-formed questions each', () => {
    expect(QUEST_LEVELS).toHaveLength(5);
    expect(QUEST_ROUND_SIZE).toBe(6);
    expect(QUEST_UNLOCK_THRESHOLD).toBe(4);

    const seenIds = new Set<string>();
    QUEST_LEVELS.forEach((level, idx) => {
      expect(level.levelNumber).toBe(idx + 1);
      expect(level.questions).toHaveLength(10);

      level.questions.forEach((q) => {
        expect(seenIds.has(q.id)).toBe(false);
        seenIds.add(q.id);
        expect(q.question.trim().length).toBeGreaterThan(10);
        expect(q.options).toHaveLength(4);
        q.options.forEach((opt) => {
          expect(opt.trim().length).toBeGreaterThan(0);
        });
        expect(new Set(q.options).size).toBe(4);
        expect([0, 1, 2, 3]).toContain(q.correctIndex);
        expect(q.explanation.trim().length).toBeGreaterThan(10);
      });
    });
  });
});
