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
    if (!this.active) {
      this.active = this.drain().finally(() => { this.active = undefined; });
    }
    return this.active;
  }

  private async drain() {
    while (this.pending.size) {
      const [key, write] = this.pending.entries().next().value!;
      try {
        await write();
      } catch (error) {
        if (this.pending.get(key) === write) throw error;
      }
      if (this.pending.get(key) === write) this.pending.delete(key);
    }
  }
}
