import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';

const inputPath = process.argv[2] || 'data/eval_real_redacted.jsonl';
const resolved = path.resolve(process.cwd(), inputPath);

if (!fs.existsSync(resolved)) {
  console.error(`Missing dataset: ${resolved}`);
  process.exit(1);
}

const rows = fs
  .readFileSync(resolved, 'utf8')
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line, idx) => {
    const parsed = JSON.parse(line);
    if (!parsed.text || (parsed.label !== 'scam' && parsed.label !== 'legit')) {
      throw new Error(`Invalid row at line ${idx + 1}: expected { label: "scam" | "legit", text }`);
    }
    return parsed;
  });

const vite = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
});

try {
  const { scoreMessage } = await vite.ssrLoadModule('/src/engine/score.ts');

  let tp = 0; // scam predicted scam/suspicious
  let fp = 0; // legit predicted scam/suspicious
  let tn = 0; // legit predicted no known red flags
  let fn = 0; // scam predicted no known red flags

  const falsePositives = [];
  const falseNegatives = [];

  for (const row of rows) {
    const res = scoreMessage(row.text);
    const predictedScam = res.verdict === 'Critical' || res.verdict === 'Likely Scam' || res.verdict === 'Suspicious';
    const actualScam = row.label === 'scam';

    if (actualScam && predictedScam) tp++;
    else if (!actualScam && predictedScam) {
      fp++;
      falsePositives.push({ id: row.id, score: res.score, verdict: res.verdict, text: row.text.slice(0, 100) });
    } else if (!actualScam && !predictedScam) tn++;
    else {
      fn++;
      falseNegatives.push({ id: row.id, score: res.score, verdict: res.verdict, text: row.text.slice(0, 100) });
    }
  }

  const total = rows.length;
  const accuracy = total ? ((tp + tn) / total) * 100 : 0;
  const precision = tp + fp ? (tp / (tp + fp)) * 100 : 0;
  const recall = tp + fn ? (tp / (tp + fn)) * 100 : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  const fpr = fp + tn ? (fp / (fp + tn)) * 100 : 0;

  console.log('=== Held-Out Real Message Evaluation ===');
  console.log(`Dataset:          ${inputPath}`);
  console.log(`Total Rows:       ${total} (recommended: 200-300)`);
  console.log(`Accuracy:         ${accuracy.toFixed(2)}%`);
  console.log(`Precision:        ${precision.toFixed(2)}%`);
  console.log(`Recall:           ${recall.toFixed(2)}%`);
  console.log(`F1 Score:         ${f1.toFixed(2)}%`);
  console.log(`False Positives:  ${fp} (FPR: ${fpr.toFixed(2)}%)`);
  console.log(`False Negatives:  ${fn}`);

  if (falsePositives.length) {
    console.log('\nSample False Positives (up to 5):');
    console.table(falsePositives.slice(0, 5));
  }
  if (falseNegatives.length) {
    console.log('\nSample False Negatives (up to 5):');
    console.table(falseNegatives.slice(0, 5));
  }
} finally {
  await vite.close();
}