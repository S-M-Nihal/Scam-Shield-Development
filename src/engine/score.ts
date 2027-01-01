import rules from './rules.json';
import { normalizeText } from './normalize';
import { extractEntities, type ExtractedEntities } from './extract';
import { analyzeLink } from './links';

export type Verdict = 'No known red flags' | 'Suspicious' | 'Likely Scam' | 'Critical';

export interface ScanResult {
  score: number;
  verdict: Verdict;
  reasons: string[];
  matchedCategories: string[];
  entities: ExtractedEntities;
}

const CATEGORY_PRIORITY: Record<string, number> = {
  apk_malware: 100,
  digital_arrest: 99,
  call_forwarding: 98,
  upi_collect: 95,
  remote_access: 92,
  investment_fraud: 88,
  courier_customs: 86,
  job_task: 84,
  electricity_disconnection: 82,
  fake_kyc: 80,
  sim_block: 78,
  ai_impersonation: 76,
  loan_app: 74,
  lottery_prize: 72,
  fake_scheme: 70,
  suspicious_link: 60,
  urgency_threat: 40,
  default_safe: 0,
};

export function scoreMessage(rawText: string): ScanResult {
  if (!rawText || !rawText.trim()) {
    return {
      score: 0,
      verdict: 'No known red flags',
      reasons: [],
      matchedCategories: ['default_safe'],
      entities: { urls: [], phones: [], upis: [], amounts: [] },
    };
  }

  const cleanText = normalizeText(rawText);
  const entities = extractEntities(rawText);

  let remainingProbability = 1.0;
  let genuineDiscount = 0.0;
  let hasCriticalOverride = false;

  const matchedReasons: string[] = [];
  const matchedCategories: string[] = [];

  for (const rule of rules) {
    const isMatched = rule.patterns.some((pattern) => {
      try {
        return new RegExp(pattern, 'i').test(cleanText);
      } catch {
        return cleanText.includes(pattern.toLowerCase());
      }
    });

    if (!isMatched) continue;

    if (rule.weight > 0) {
      remainingProbability *= 1 - Math.min(rule.weight, 0.99);
      if ((rule as { severity?: string }).severity === 'critical') {
        hasCriticalOverride = true;
      }
      if (!matchedReasons.includes(rule.reasonKey)) {
        matchedReasons.push(rule.reasonKey);
      }
      if (!matchedCategories.includes(rule.category)) {
        matchedCategories.push(rule.category);
      }
    } else {
      genuineDiscount += Math.abs(rule.weight);
    }
  }

  for (const url of entities.urls) {
    const linkCheck = analyzeLink(url);
    if (linkCheck.isSuspicious) {
      remainingProbability *= 1 - 0.65;
      linkCheck.reasons.forEach((r) => {
        if (!matchedReasons.includes(r)) matchedReasons.push(r);
      });
      if (!matchedCategories.includes('suspicious_link')) {
        matchedCategories.push('suspicious_link');
      }
    }
  }

  if (matchedCategories.length >= 2 && entities.urls.length > 0) {
    remainingProbability *= 1 - 0.35;
  }

  // Cap trust discount and never let it erase critical/high-confidence scams
  const cappedDiscount = hasCriticalOverride ? 0 : Math.min(genuineDiscount, 0.45);
  const rawScore = (1 - remainingProbability) * 100 - cappedDiscount * 100;
  const finalScore = Math.max(0, Math.min(100, Math.round(rawScore)));

  matchedCategories.sort(
    (a, b) => (CATEGORY_PRIORITY[b] ?? 10) - (CATEGORY_PRIORITY[a] ?? 10)
  );

  let verdict: Verdict = 'No known red flags';
  if (hasCriticalOverride && finalScore >= 75) {
    verdict = 'Critical';
  } else if (finalScore >= 60) {
    verdict = 'Likely Scam';
  } else if (finalScore >= 30) {
    verdict = 'Suspicious';
  }

  return {
    score: finalScore,
    verdict,
    reasons: matchedReasons,
    matchedCategories: matchedCategories.length > 0 ? matchedCategories : ['default_safe'],
    entities,
  };
}