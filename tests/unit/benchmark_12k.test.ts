import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { scoreMessage } from '../../src/engine/score';

interface DatasetRow {
  id: string;
  label: 0 | 1;
  verdict: 'safe' | 'scam' | 'critical';
  category: string;
  lang: string;
  text: string;
}

describe('12,200-Row Scam Shield Benchmark', () => {
  it('evaluates precision, recall, F1, and false-positive rate', () => {
    const filePath = path.resolve('datasets/scam_shield_12k.jsonl');
    if (!fs.existsSync(filePath)) {
      console.warn('Skipping 12k benchmark: run `node scripts/generate_dataset.mjs` first.');
      return;
    }

    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/).filter(Boolean);
    const rows: DatasetRow[] = lines.map((line) => JSON.parse(line));

    let tp = 0;
    let fp = 0;
    let tn = 0;
    let fn = 0;

    for (const row of rows) {
      const res = scoreMessage(row.text);
      const predictedScam = res.verdict !== 'Safe';
      const actualScam = row.label === 1;

      if (actualScam && predictedScam) tp++;
      else if (!actualScam && predictedScam) fp++;
      else if (!actualScam && !predictedScam) tn++;
      else fn++;
    }

    const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
    const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
    const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
    const fpr = fp + tn === 0 ? 0 : fp / (fp + tn);

    console.table({
      total: rows.length,
      tp,
      fp,
      tn,
      fn,
      precision: `${(precision * 100).toFixed(2)}%`,
      recall: `${(recall * 100).toFixed(2)}%`,
      f1: `${(f1 * 100).toFixed(2)}%`,
      falsePositiveRate: `${(fpr * 100).toFixed(2)}%`,
    });

    expect(rows.length).toBeGreaterThanOrEqual(10000);
    expect(recall).toBeGreaterThanOrEqual(0.85);
    expect(fpr).toBeLessThanOrEqual(0.1);
  });
});