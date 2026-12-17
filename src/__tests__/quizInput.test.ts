import { expect, it, vi } from 'vitest';
import { inputLines, pythonError } from '../utils/quizInput';
import { QuizWrites } from '../utils/quizWrites';

it('keeps two-line sums and averages separate without adding a third read', () => {
  expect(inputLines('10\n5\n')).toEqual(['10', '5']);
  expect(inputLines('10\r\n20\r\n')).toEqual(['10', '20']);
  expect(inputLines('10 20')).toEqual(['10 20']);
});
it('distinguishes no input from intentional blank lines', () => {
  expect(inputLines('')).toEqual([]);
  expect(inputLines('\n')).toEqual(['']);
  expect(inputLines('a\n\nb')).toEqual(['a', '', 'b']);
});
it('explains errors without internal worker stack frames', () => {
  expect(pythonError('Traceback\nEOFError: EOF')).toContain('Sample Stdin');
  expect(pythonError('Traceback\nTypeError: bad')).toBe('TypeError: bad');
});
it('waits for the latest code and the tab event before grading', async () => {
  const queue = new QuizWrites();
  const order: string[] = [];
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  void queue.enqueue('q', async () => { await blocked; order.push('first'); });
  void queue.enqueue('q', async () => order.push('old'));
  void queue.enqueue('q', async () => order.push('final.'));
  void queue.enqueue('q', async () => order.push('tab'), true);
  const submit = queue.flush().then(() => order.push('submit'));
  expect(order).toEqual([]);
  release();
  await submit;
  expect(order).toEqual(['first', 'final.', 'tab', 'submit']);
});
it('retains a failed answer until successful retry', async () => {
  const queue = new QuizWrites();
  const save = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(true);
  await expect(queue.enqueue('q', save)).rejects.toThrow('offline');
  await queue.flush();
  expect(save).toHaveBeenCalledTimes(2);
});

it('saves a new edit in the same turn as an empty flush', async () => {
  const queue = new QuizWrites();
  const save = vi.fn(async () => true);
  await Promise.all([queue.flush(), queue.enqueue('q', save)]);
  expect(save).toHaveBeenCalledTimes(1);
});

it('retries synchronous failures and accepts the next microtask edit', async () => {
  const queue = new QuizWrites();
  const saved: number[] = [];
  await expect(queue.enqueue('q', () => { throw new Error('offline'); })).rejects.toThrow();
  const first = queue.enqueue('q', async () => saved.push(1));
  await Promise.all([first, first.then(() => queue.enqueue('q', async () => saved.push(2)))]);
  expect(saved).toEqual([1, 2]);
});
