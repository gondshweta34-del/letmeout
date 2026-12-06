interface AttemptBucket {
  timestamps: number[];
}

export class LoginAttemptLimiter {
  private readonly buckets = new Map<string, AttemptBucket>();
  private readonly maxAttempts: number;
  private readonly windowMs: number;

  constructor(maxAttempts = 5, windowMs = 15 * 60 * 1000) {
    this.maxAttempts = maxAttempts;
    this.windowMs = windowMs;
  }

  private prune(bucket: AttemptBucket, now: number): number[] {
    const cutoff = now - this.windowMs;
    bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);
    return bucket.timestamps;
  }

  public isBlocked(key: string): { blocked: boolean; retryAfterSeconds: number } {
    const bucket = this.buckets.get(key);
    if (!bucket) return { blocked: false, retryAfterSeconds: 0 };

    const now = Date.now();
    const recent = this.prune(bucket, now);
    if (recent.length < this.maxAttempts) {
      if (recent.length === 0) this.buckets.delete(key);
      return { blocked: false, retryAfterSeconds: 0 };
    }

    const oldest = recent[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
    return { blocked: true, retryAfterSeconds };
  }

  public recordFailure(key: string): void {
    const now = Date.now();
    const bucket = this.buckets.get(key) ?? { timestamps: [] };
    this.prune(bucket, now);
    bucket.timestamps.push(now);
    this.buckets.set(key, bucket);
  }

  public reset(key: string): void {
    this.buckets.delete(key);
  }
}

export const studentLoginLimiter = new LoginAttemptLimiter(5, 15 * 60 * 1000);
export const staffLoginLimiter = new LoginAttemptLimiter(5, 15 * 60 * 1000);
