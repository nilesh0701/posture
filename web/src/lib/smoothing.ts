/** Exponential moving average: smaller alpha = smoother but laggier. */
export class Ema {
  private alpha: number;
  private value: number | null = null;

  constructor(alpha = 0.35) {
    this.alpha = alpha;
  }

  update(x: number): number {
    this.value = this.value === null ? x : this.alpha * x + (1 - this.alpha) * this.value;
    return this.value;
  }

  reset(): void {
    this.value = null;
  }
}