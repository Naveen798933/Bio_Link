// @vitest-environment jsdom
import { it, expect } from 'vitest';
import { drills, record, daysBack, activity, dateKey } from '../utils/practice';
it('keeps theory days free of drills and supplies two valid questions per coding day', () => {
  expect(Object.keys(drills).map(Number)).toEqual([
    3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
  ]);
  for (const { predict, bug } of Object.values(drills))
    for (const q of [predict, bug]) {
      expect(q.choices[q.answer]).toBeTruthy();
      expect(new Set(q.choices).size).toBe(q.choices.length);
    }
});
it('counts only first answers per account and counts runs separately', () => {
  record('a', { id: '4-bug', correct: false });
  record('a', { id: '4-bug', correct: true });
  record('a');
  expect(activity('a')[dateKey(new Date())]).toEqual({
    runs: 1,
    answers: { '4-bug': false },
  });
  expect(activity('b')).toEqual({});
});
it('uses local dates across year boundaries', () =>
  expect(daysBack(new Date(2026, 0, 1))[0]).toBe('2025-12-05'));
