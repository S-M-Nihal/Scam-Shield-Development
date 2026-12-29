const DIACRITICS_REGEX = /[\u0300-\u036f]/g;
const ZERO_WIDTH_REGEX = /[\u200B-\u200D\uFEFF]/g;

/**
 * Normalizes text for heuristic rule matching while keeping OTPs,
 * amounts, and URLs intact enough for downstream entity extractors.
 */
export function normalizeText(text: string): string {
  if (!text) return '';

  let normalized = text
    .normalize('NFKD')
    .replace(DIACRITICS_REGEX, '')
    .replace(ZERO_WIDTH_REGEX, '')
    .toLowerCase();

  // Collapse spaced-out obfuscation like "b l o c k e d" or "k-y-c"
  normalized = normalized.replace(/\b([a-z])(?:\s+([a-z]))+\b/g, (match) =>
    match.replace(/\s+/g, '')
  );
  normalized = normalized.replace(/\b([a-z])(?:[-.]([a-z]))+\b/g, (match) =>
    match.replace(/[-.]/g, '')
  );

  // Common leetspeak substitutions in scam copy
  normalized = normalized
    .replace(/\b0tp\b/g, 'otp')
    .replace(/\bupy\b/g, 'upi')
    .replace(/\bk1c\b/g, 'kyc')
    .replace(/[@$]/g, (ch) => (ch === '@' ? 'a' : 's'));

  return normalized.replace(/\s+/g, ' ').trim();
}