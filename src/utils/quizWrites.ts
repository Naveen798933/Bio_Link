// A tab-switch PATCH also writes the answer row. Serialize both kinds of writes.
export class QuizWrites {
  private pending = new Map<string, () => Promise<unknown>>();
  private active?: Promise<void>;
  private events = 0;

  enqueue(id: string, write: () => Promise<unknown>, event = false) {
    this.pending.set(event ? 'event:' + ++this.events : 'answer:' + id, write);
    return this.flush();
  }

  flush(): Promise<void> {
    if (this.active) return this.active;
    if (!this.pending.size) return Promise.resolve();
    this.active = this.drain();
    return this.active;
  }

  private async drain() {
    // Clear active in the same turn as the last deletion. A later
    // microtask must never join an already finished drain.
    try {
      while (this.pending.size) {
        const [key, write] = this.pending.entries().next().value!;
        try {
          await new Promise((resolve) => resolve(write()));
        } catch (error) {
          if (this.pending.get(key) === write) throw error;
        }
        if (this.pending.get(key) === write) this.pending.delete(key);
      }
    } finally {
      this.active = undefined;
    }
  }
}
