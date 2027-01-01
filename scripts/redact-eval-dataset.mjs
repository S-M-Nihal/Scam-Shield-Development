import fs from 'node:fs';
import path from 'node:path';

export function redactMessage(text) {
  return text
    .replace(/\b[a-z0-9._-]+@[a-z0-9.-]+\b/gi, '[REDACTED_HANDLE]')
    .replace(/\b(?:\+91[\s-]?)?[6-9]\d{9}\b/g, '[REDACTED_PHONE]')
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED_ID]')
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[REDACTED_PAN]')
    .replace(/\b\d{9,18}\b/g, '[REDACTED_ACCT]')
    .replace(/\b(?:otp|pin)\s*(?:is|:)?\s*\d{4,8}\b/gi, 'OTP [REDACTED]');
}

const [, , inputPath, outputPath] = process.argv;

if (inputPath && outputPath) {
  const rawLines = fs
    .readFileSync(inputPath, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean);

  const redacted = rawLines.map((line) => {
    const row = JSON.parse(line);
    return JSON.stringify({
      ...row,
      text: redactMessage(String(row.text ?? '')),
    });
  });

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${redacted.join('\n')}\n`, 'utf8');
  console.log(`Redacted ${redacted.length} rows -> ${outputPath}`);
}