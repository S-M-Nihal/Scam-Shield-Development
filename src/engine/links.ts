export interface LinkAnalysis {
  url: string;
  isSuspicious: boolean;
  reasons: string[];
  riskScore: number;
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

const OFFICIAL_SUFFIXES = [
  '.gov.in',
  '.nic.in',
  '.bank.sbi',
  'onlinesbi.com',
  'sbi.co.in',
  'hdfcbank.com',
  'icicibank.com',
  'axisbank.com',
  'kotakbank.com',
  'npci.org.in',
  'indiapost.gov.in',
  'epfindia.gov.in',
  'amazon.in',
  'amazon.com',
  'cybercrime.gov.in',
];

function isOfficialDomain(hostname: string): boolean {
  return OFFICIAL_SUFFIXES.some(
    (suffix) => hostname === suffix.replace(/^\./, '') || hostname.endsWith(suffix)
  );
}

export function analyzeLink(rawUrl: string): LinkAnalysis {
  let normalized = rawUrl.trim();
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `http://${normalized}`;
  }

  const reasons: string[] = [];
  let riskScore = 0;

  try {
    const parsed = new URL(normalized);
    const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
    const pathname = parsed.pathname.toLowerCase();
    const labels = hostname.split('.');
    const official = isOfficialDomain(hostname);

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
  } catch {
    reasons.push('reasons.invalid_url');
    riskScore += 25;
  }

  return {
    url: rawUrl,
    isSuspicious: riskScore >= 30,
    reasons,
    riskScore: Math.min(100, riskScore),
  };
}