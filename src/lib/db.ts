import Dexie, { type Table } from 'dexie';
import type { Verdict } from '../engine/score';

export interface HistoryItem {
  id?: number;
  text: string;
  verdict: Verdict;
  score: number;
  timestamp: Date;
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