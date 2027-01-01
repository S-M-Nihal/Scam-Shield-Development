import { describe, expect, it } from 'vitest';
import { analyzeLink , classifyBankUrl } from '../../src/engine/links';

describe('.bank.in exact hostname allowlist', () => {
  it('accepts exact verified .bank.in HTTPS hostnames', () => {
    const res = analyzeLink('https://sbi.bank.in/login');
    expect(res.domainStatus).toBe('verified_bank_in');
    expect(res.isSuspicious).toBe(false);
    expect(res.reasons).toEqual([]);
  });

  it('blocks subdomain and lookalike spoofs around bank.in', () => {
    const spoofs = [
      'https://sbi.bank.in.xyz.top/login',
      'https://evil-sbi.bank.in/kyc',
      'https://bank.in-verify.com/update',
    ];

    for (const url of spoofs) {
      const res = analyzeLink(url);
      expect(res.domainStatus).toBe('spoof_or_unknown');
      expect(res.isSuspicious).toBe(true);
      expect(res.reasons).toContain('reasons.link_bank_domain_spoof');
    }
  });

  it('flags non-HTTPS .bank.in URLs', () => {
    const check = classifyBankUrl('http://sbi.bank.in/login');
    expect(check.status).toBe('verified_bank_in');
    expect(check.protocol).toBe('http:');
    expect(check.reasonKey).toBe('reasons.link_non_https_bank');

    const analysis = analyzeLink('http://sbi.bank.in/login');
    expect(analysis.isSuspicious).toBe(true);
    expect(analysis.reasons).toContain('reasons.link_non_https_bank');
  });

  it('keeps legacy bank domains separate from verified_bank_in', () => {
    const res = analyzeLink('https://onlinesbi.sbi/retail/login.htm');
    expect(res.domainStatus).toBe('legacy_domain');
    expect(res.isSuspicious).toBe(false);
  });
});