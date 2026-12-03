import { ARENA_MARKETS, SEEDED_SUBMISSIONS } from './markets.mjs';

export class ArenaStore {
  constructor({ seeded = true } = {}) {
    this.seeded = seeded;
    this.reset();
  }

  reset() {
    this.markets = structuredClone(ARENA_MARKETS);
    this.submissions = this.seeded ? structuredClone(SEEDED_SUBMISSIONS) : [];
    this.idempotencyIndex = new Map();
    for (const sub of this.submissions) {
      if (sub.idempotencyKey) {
        this.idempotencyIndex.set(sub.idempotencyKey, sub);
      }
    }
  }

  listMarkets() {
    return this.markets;
  }

  getMarket(marketId) {
    return this.markets.find((m) => m.id === marketId) || null;
  }

  listSubmissions() {
    return [...this.submissions].sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt))
    );
  }

  getByIdempotencyKey(key) {
    return this.idempotencyIndex.get(key) || null;
  }

  addSubmission(record) {
    this.submissions.push(record);
    if (record.idempotencyKey) {
      this.idempotencyIndex.set(record.idempotencyKey, record);
    }
    return record;
  }
}
