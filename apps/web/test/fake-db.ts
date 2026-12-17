import type {
  AdminStats,
  Db,
  RatingInput,
  TrackedEvent,
  SubscriptionInput,
  SubscriptionRow,
} from '@/server/db';

/**
 * In-memory Db that mirrors the real database's rules (unique endpoint replaced on upsert,
 * one rating per subscription and date, atomic notification claim), so route tests exercise
 * the same behaviour without a network. The SQL tests prove the real schema enforces these.
 */
export class FakeDb implements Db {
  rows: (SubscriptionRow & { manageHash: string; icsHash: string })[] = [];
  ratings: RatingInput[] = [];
  hits = new Map<string, number>();
  events: TrackedEvent[] = [];
  counters: { day: string; metric: string; ms: number }[] = [];
  jobs: Record<string, unknown>[] = [];
  stats: AdminStats | null = null;
  private next = 1;

  trackEvent(e: TrackedEvent) {
    this.events.push(e);
    return Promise.resolve();
  }
  bumpCounter(day: string, metric: string, ms: number) {
    this.counters.push({ day, metric, ms });
    return Promise.resolve();
  }
  addJobRun(summary: Record<string, unknown>) {
    this.jobs.push(summary);
    return Promise.resolve();
  }
  adminStats() {
    return this.stats ? Promise.resolve(this.stats) : Promise.reject(new Error('no stats'));
  }

  upsertSubscription(i: SubscriptionInput) {
    this.rows = this.rows.filter((r) => r.endpoint !== i.endpoint);
    const id = `00000000-0000-4000-8000-${String(this.next++).padStart(12, '0')}`;
    this.rows.push({
      id,
      endpoint: i.endpoint,
      p256dh: i.p256dh,
      auth: i.auth,
      lat: i.lat,
      lon: i.lon,
      timezone: i.timezone,
      notify_hour: i.notifyHour,
      threshold: i.threshold,
      lang: i.lang,
      last_notified_on: null,
      failure_count: 0,
      manageHash: i.manageTokenHash.toString('hex'),
      icsHash: i.icsTokenHash.toString('hex'),
    });
    return Promise.resolve(id);
  }
  private strip(r: FakeDb['rows'][number] | undefined): SubscriptionRow | null {
    if (!r) return null;
    const { manageHash: _m, icsHash: _i, ...row } = r;
    return row;
  }
  findByManageHash(h: Buffer) {
    return Promise.resolve(this.strip(this.rows.find((r) => r.manageHash === h.toString('hex'))));
  }
  findByIcsHash(h: Buffer) {
    return Promise.resolve(this.strip(this.rows.find((r) => r.icsHash === h.toString('hex'))));
  }
  updateSubscription(id: string, p: Parameters<Db['updateSubscription']>[1]) {
    const r = this.rows.find((x) => x.id === id);
    if (r) {
      if (p.lat !== undefined) r.lat = p.lat;
      if (p.lon !== undefined) r.lon = p.lon;
      if (p.timezone !== undefined) r.timezone = p.timezone;
      if (p.notifyHour !== undefined) r.notify_hour = p.notifyHour;
      if (p.threshold !== undefined) r.threshold = p.threshold;
      if (p.lang !== undefined) r.lang = p.lang;
    }
    return Promise.resolve();
  }
  deleteSubscription(id: string) {
    const before = this.rows.length;
    this.rows = this.rows.filter((r) => r.id !== id);
    return Promise.resolve(this.rows.length < before);
  }
  countSubscriptions() {
    return Promise.resolve(this.rows.length);
  }
  hitRateLimit(key: Buffer, w: Date) {
    const k = `${key.toString('hex')}@${w.toISOString()}`;
    const n = (this.hits.get(k) ?? 0) + 1;
    this.hits.set(k, n);
    return Promise.resolve(n);
  }
  insertRating(r: RatingInput) {
    if (
      this.ratings.some((x) => x.subscriptionId === r.subscriptionId && x.localDate === r.localDate)
    ) {
      return Promise.resolve('duplicate' as const);
    }
    this.ratings.push(r);
    return Promise.resolve('ok' as const);
  }
  claimNotification(id: string, date: string) {
    const r = this.rows.find((x) => x.id === id);
    // Same monotonic rule as the real query: only a later date can be claimed.
    if (!r || (r.last_notified_on !== null && r.last_notified_on >= date))
      return Promise.resolve(false);
    r.last_notified_on = date;
    return Promise.resolve(true);
  }
  setFailureCount(id: string, n: number) {
    const r = this.rows.find((x) => x.id === id);
    if (r) r.failure_count = n;
    return Promise.resolve();
  }
  listSubscriptions(offset: number, limit: number) {
    return Promise.resolve(this.rows.slice(offset, offset + limit).map((r) => this.strip(r)!));
  }
}
