import { HttpError } from '../middleware/errorHandler.js';

export class BoundedSemaphore {
  private active = 0;
  private queue: Array<() => void> = [];
  private readonly maxConcurrent: number;
  private readonly maxQueue: number;
  private rejectedCount = 0;

  constructor(maxConcurrent: number, maxQueue: number) {
    this.maxConcurrent = maxConcurrent;
    this.maxQueue = maxQueue;
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      if (this.queue.length >= this.maxQueue) {
        this.rejectedCount += 1;
        throw new HttpError(
          503,
          'Certificate rendering server is currently busy. Please retry in a few seconds.',
          5
        );
      }
      await new Promise<void>((resolve) => {
        this.queue.push(resolve);
      });
    }

    this.active += 1;
    try {
      return await task();
    } finally {
      this.active -= 1;
      const next = this.queue.shift();
      if (next) next();
    }
  }

  metrics() {
    return {
      active: this.active,
      queued: this.queue.length,
      maxConcurrent: this.maxConcurrent,
      maxQueue: this.maxQueue,
      rejectedTotal: this.rejectedCount,
    };
  }
}

/**
 * Shared render semaphore protecting Sharp + PDFKit heap/CPU on Render dynos.
 */
export const certificateRenderSemaphore = new BoundedSemaphore(3, 12);
