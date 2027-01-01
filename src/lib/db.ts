import Dexie, { type Table } from 'dexie';
import type { Verdict } from '../engine/score';

export type StoredVerdict = Verdict | 'Safe';

export interface HistoryItem {
  id?: number;
  text: string;
  verdict: StoredVerdict;
  score: number;
  timestamp: Date;
}

export function normalizeVerdict(verdict: StoredVerdict): Verdict {
  return verdict === 'Safe' ? 'No known red flags' : verdict;
}

export class ScamShieldDatabase extends Dexie {
  history!: Table<HistoryItem>;

  constructor() {
    super('ScamShieldDB');
    this.version(1).stores({
      history: '++id, verdict, score, timestamp',
    });
  }
}

export const db = new ScamShieldDatabase();