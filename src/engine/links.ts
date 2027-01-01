export type DomainStatus =
  | 'verified_bank_in'
  | 'official_other'
  | 'legacy_domain'
  | 'spoof_or_unknown';

export interface LinkAnalysis {
  url: string;
  isSuspicious: boolean;
  reasons: string[];
  riskScore: number;
  domainStatus: DomainStatus;
  hostname?: string | null;
}

export interface BankDomainCheck {
  status: DomainStatus;
  hostname: string | null;
  protocol: 'https:' | 'http:' | 'other' | null;
  isBankInSpoof: boolean;
  reasonKey?: string;
}

const SHORTENERS = [
  'bit.ly',
  'tinyurl.com',
  'is.gd',
  'buff.ly',
  't.co',
  'cutt.ly',
  'rb.gy',
  's.id',
  'ow.ly',
];

const RISKY_TLDS = [
  '.xyz',
  '.top',
  '.site',
  '.live',
  '.info',
  '.club',
  '.online',
  '.buzz',
  '.click',
  '.tk',
  '.ml',
  '.ga',
  '.cf',
  '.gq',
];

const TARGETED_BRANDS = [
  'amazon',
  'amz',
  'sbi',
  'yono',
  'hdfc',
  'icici',
  'axis',
  'pnb',
  'kotak',
  'phonepe',
  'gpay',
  'paytm',
  'bhim',
  'indiapost',
  'fedex',
  'dhl',
  'netflix',
  'apple',
  'trai',
  'rbi',
];

// Exact allowlist for RBI/IDRBT-style .bank.in hosts.
// Never use substring or unanchored endsWith checks here.
const VERIFIED_BANK_IN_HOSTS = new Set<string>([
  'sbi.bank.in',
  'hdfcbank.bank.in',
  'icicibank.bank.in',
  'axisbank.bank.in',
  'pnb.bank.in',
  'bankofbaroda.bank.in',
  'canarabank.bank.in',
  'unionbankofindia.bank.in',
  'kotak.bank.in',
  'indusind.bank.in',
]);

// Legacy bank domains kept separate so they are not silently treated as .bank.in.
const LEGACY_BANK_HOSTS = new Set<string>([
  'bank.sbi',
  'onlinesbi.com',
  'onlinesbi.sbi',
  'sbi.co.in',
  'hdfcbank.com',
  'icicibank.com',
  'axisbank.com',
  'kotakbank.com',
]);

const OFFICIAL_SUFFIXES = [
  '.gov.in',
  '.nic.in',
  'npci.org.in',
  'indiapost.gov.in',
  'epfindia.gov.in',
  'amazon.in',
  'amazon.com',
  'cybercrime.gov.in',
];

function normalizeHostname(rawHost: string): string {
  return rawHost.toLowerCase().replace(/\.$/, '');
}

function normalizeUrlCandidate(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
}

export function classifyBankUrl(rawUrl: string): BankDomainCheck {
  try {
    const parsed = new URL(normalizeUrlCandidate(rawUrl));
    const hostname = normalizeHostname(parsed.hostname);
    const protocol: BankDomainCheck['protocol'] =
      parsed.protocol === 'https:'
        ? 'https:'
        : parsed.protocol === 'http:'
        ? 'http:'
        : 'other';

    if (VERIFIED_BANK_IN_HOSTS.has(hostname)) {
      return {
        status: 'verified_bank_in',
        hostname,
        protocol,
        isBankInSpoof: false,
        reasonKey: protocol !== 'https:' ? 'reasons.link_non_https_bank' : undefined,
      };
    }

    if (LEGACY_BANK_HOSTS.has(hostname)) {
      return {
        status: 'legacy_domain',
        hostname,
        protocol,
        isBankInSpoof: false,
        reasonKey: protocol !== 'https:' ? 'reasons.suspicious_link' : undefined,
      };
    }

    const isOfficialOther = OFFICIAL_SUFFIXES.some(
      (suffix) => hostname === suffix.replace(/^\./, '') || hostname.endsWith(suffix)
    );

    if (isOfficialOther) {
      return {
        status: 'official_other',
        hostname,
        protocol,
        isBankInSpoof: false,
      };
    }

    const isBankInSpoof = hostname.includes('bank.in');
    return {
      status: 'spoof_or_unknown',
      hostname,
      protocol,
      isBankInSpoof,
      reasonKey: isBankInSpoof ? 'reasons.link_bank_domain_spoof' : undefined,
    };
  } catch {
    return {
      status: 'spoof_or_unknown',
      hostname: null,
      protocol: null,
      isBankInSpoof: false,
      reasonKey: 'reasons.invalid_url',
    };
  }
}

export function analyzeLink(rawUrl: string): LinkAnalysis {
  const normalized = normalizeUrlCandidate(rawUrl);
  const bankCheck = classifyBankUrl(rawUrl);

  const reasons: string[] = [];
  let riskScore = 0;

  try {
    const parsed = new URL(normalized);
    const hostname = bankCheck.hostname ?? normalizeHostname(parsed.hostname);
    const pathname = parsed.pathname.toLowerCase();
    const labels = hostname.split('.');

    const isBankInExact = bankCheck.status === 'verified_bank_in';
    const isLegacyBank = bankCheck.status === 'legacy_domain';
    const official = isBankInExact || isLegacyBank || bankCheck.status === 'official_other';

    if (isBankInExact && bankCheck.protocol !== 'https:') {
      reasons.push('reasons.link_non_https_bank');
      riskScore += 55;
    } else if (isLegacyBank && bankCheck.protocol !== 'https:') {
      reasons.push('reasons.suspicious_link');
      riskScore += 45;
    }

    if (bankCheck.isBankInSpoof) {
      reasons.push('reasons.link_bank_domain_spoof');
      riskScore += 75;
    }

    if (SHORTENERS.some((s) => hostname === s || hostname.endsWith(`.${s}`))) {
      reasons.push('reasons.link_shortener');
      riskScore += 45;
    }

    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) {
      reasons.push('reasons.link_ip_address');
      riskScore += 65;
    }

    if (RISKY_TLDS.some((tld) => hostname.endsWith(tld))) {
      reasons.push('reasons.link_risky_tld');
      riskScore += 40;
    }

    if (/\.(apk|xapk|aab|exe|msi|scr)$/i.test(pathname)) {
      reasons.push('reasons.link_apk_download');
      riskScore += 80;
    }

    if (hostname.includes('xn--') && !official) {
      reasons.push('reasons.suspicious_link');
      riskScore += 55;
    }

    if (parsed.port && !['80', '443'].includes(parsed.port) && !official) {
      reasons.push('reasons.suspicious_link');
      riskScore += 30;
    }

    const matchedBrand = TARGETED_BRANDS.find((brand) =>
      labels.some((label) => label === brand || label.includes(brand))
    );
    if (matchedBrand && !official) {
      reasons.push('reasons.link_brand_impersonation');
      riskScore += 60;
    }

    if (
      !official &&
      /(verify|secure|auth|login|signin|account|update|careers-verify|kyc|refund|challan)/i.test(
        hostname + pathname
      ) &&
      !reasons.includes('reasons.suspicious_link')
    ) {
      reasons.push('reasons.suspicious_link');
      riskScore += 35;
    }

    return {
      url: rawUrl,
      isSuspicious: riskScore >= 30,
      reasons,
      riskScore: Math.min(100, riskScore),
      domainStatus: bankCheck.status,
      hostname,
    };
  } catch {
    reasons.push('reasons.invalid_url');
    riskScore += 25;

    return {
      url: rawUrl,
      isSuspicious: riskScore >= 30,
      reasons,
      riskScore: Math.min(100, riskScore),
      domainStatus: 'spoof_or_unknown',
      hostname: null,
    };
  }
}