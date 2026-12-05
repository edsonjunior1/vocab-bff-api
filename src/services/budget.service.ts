export class DailyBudgetGuard {
  private readonly dailyLimit: number;
  private readonly now: () => Date;
  private currentUtcDay: string;
  private usedToday = 0;

  constructor(options: { dailyLimit: number; now?: () => Date }) {
    this.dailyLimit = Math.max(0, options.dailyLimit);
    this.now = options.now ?? (() => new Date());
    this.currentUtcDay = this.getUtcDayKey();
  }

  private getUtcDayKey(): string {
    return this.now().toISOString().slice(0, 10);
  }

  private resetIfDayChanged(): void {
    const today = this.getUtcDayKey();
    if (today !== this.currentUtcDay) {
      this.currentUtcDay = today;
      this.usedToday = 0;
    }
  }

  canConsume(): boolean {
    this.resetIfDayChanged();
    return this.usedToday < this.dailyLimit;
  }

  tryConsume(): boolean {
    this.resetIfDayChanged();
    if (this.usedToday >= this.dailyLimit) {
      return false;
    }
    this.usedToday += 1;
    return true;
  }

  getUsedToday(): number {
    this.resetIfDayChanged();
    return this.usedToday;
  }

  getRemaining(): number {
    this.resetIfDayChanged();
    return Math.max(0, this.dailyLimit - this.usedToday);
  }
}
