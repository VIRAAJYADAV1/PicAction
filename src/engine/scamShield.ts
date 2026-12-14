import type { ReceiptData, ScamFinding, ScamSeverity, ScamShieldReport } from '../types';

const KNOWN_SAFE_UPI_HANDLES = new Set([
  'okicici',
  'okaxis',
  'oksbi',
  'okhdfcbank',
  'ybl',
  'ibl',
  'axl',
  'paytm',
  'upi',
  'icici',
  'sbi',
  'hdfcbank',
  'axisbank',
  'kotak',
  'apl',
]);

const SUSPICIOUS_UPI_KEYWORDS =
  /\b(refund|cashback|kyc|support|helpline|customercare|customer\.?care|care|verify|claim|prize|lottery|reward|bonus|govt|rbi|sbihelp|paytmcare|phonepehelp|gpayrefund|win|winner|urgent|taxdept|compensat)\b/i;

const URL_SHORTENERS = /\b(bit\.ly|tinyurl\.com|t\.co|rb\.gy|cutt\.ly|is\.gd|shorturl\.at|ow\.ly|tiny\.cc)\b/i;
const SUSPICIOUS_TLDS = /\.(xyz|top|click|tk|ml|ga|cf|gq|vip|icu|buzz|work|support|win)\b/i;
const PHISHING_BRAND_SLUGS =
  /(paytm|gpay|phonepe|paypal|sbi|hdfc|icici|axis|amazon|flipkart|netflix|upi|rbi|npci)[-_.]?(verify|kyc|refund|claim|secure|login|update|reward|support|alert|help|billing)/i;

/**
 * Pure client-side pattern-matching Scam Shield for payment, UPI, invoice, and link screenshots.
 */
export function analyzeScamRisk(
  rawText: string,
  extractedReceipt?: ReceiptData | null
): ScamShieldReport {
  const text = rawText || '';
  const findings: ScamFinding[] = [];
  let riskScore = 0;

  // 1. Detect UPI IDs (exclude standard email domains like @gmail.com / @company.org with dots)
  const upiMatches = text.match(/\b[a-zA-Z0-9._-]{2,40}@[a-zA-Z][a-zA-Z0-9.-]{1,25}\b/g) || [];
  const detectedUpiIds = Array.from(
    new Set(
      upiMatches.filter((handle) => {
        const suffix = handle.split('@')[1]?.toLowerCase() || '';
        // Email addresses normally have a dot + TLD like .com/.org/.net/.co.in
        const looksLikeEmail = /\.(com|org|net|edu|gov|io|co\.in|in|uk)$/i.test(suffix);
        return !looksLikeEmail;
      })
    )
  );

  for (const upi of detectedUpiIds) {
    const [localPart = '', psp = ''] = upi.toLowerCase().split('@');
    if (SUSPICIOUS_UPI_KEYWORDS.test(localPart) || SUSPICIOUS_UPI_KEYWORDS.test(psp)) {
      riskScore += 48;
      findings.push({
        kind: 'suspicious_upi',
        title: 'Suspicious Impersonation UPI ID',
        detail: `UPI handle "${upi}" uses refund/KYC/support impersonation keywords commonly seen in collect-request scams.`,
        matchedToken: upi,
        severity: 'high_risk',
      });
    } else if (!KNOWN_SAFE_UPI_HANDLES.has(psp)) {
      riskScore += 24;
      findings.push({
        kind: 'suspicious_upi',
        title: 'Unrecognized UPI PSP Handle',
        detail: `The handle suffix "@${psp}" is not a standard verified bank PSP handle. Verify the recipient before paying.`,
        matchedToken: upi,
        severity: 'caution',
      });
    } else if (/\d{6,}/.test(localPart)) {
      riskScore += 18;
      findings.push({
        kind: 'suspicious_upi',
        title: 'Numeric-Heavy Disposable UPI Handle',
        detail: `UPI ID "${upi}" looks like an unverified numeric handle rather than an official merchant VPA.`,
        matchedToken: upi,
        severity: 'caution',
      });
    }
  }

  // 2. Detect URLs & Phishing Links
  const urlMatches =
    text.match(/(?:https?:\/\/|www\.)[^\s<>"')]+|\b[a-z0-9-]+\.(?:xyz|top|click|tk|ml|ga|cf|vip|icu|ly|co)\b(?:\/[^\s]*)?/gi) ||
    [];
  const detectedUrls = Array.from(new Set(urlMatches));

  for (const url of detectedUrls) {
    const lowerUrl = url.toLowerCase();
    if (/https?:\/\/\d{1,3}(?:\.\d{1,3}){3}/.test(lowerUrl)) {
      riskScore += 45;
      findings.push({
        kind: 'phishing_link',
        title: 'Raw IP Address Payment/Login Link',
        detail: `Link "${url}" uses a raw IP address instead of a legitimate merchant domain.`,
        matchedToken: url,
        severity: 'high_risk',
      });
    } else if (PHISHING_BRAND_SLUGS.test(lowerUrl)) {
      riskScore += 50;
      findings.push({
        kind: 'phishing_link',
        title: 'Brand Lookalike Phishing URL',
        detail: `URL "${url}" mimics a banking/payment brand combined with KYC, refund, or verification wording.`,
        matchedToken: url,
        severity: 'high_risk',
      });
    } else if (URL_SHORTENERS.test(lowerUrl)) {
      riskScore += 30;
      findings.push({
        kind: 'phishing_link',
        title: 'Obfuscated Shortened URL',
        detail: `Shortened link "${url}" hides the true destination domain. Do not enter PINs or card details.`,
        matchedToken: url,
        severity: 'caution',
      });
    } else if (SUSPICIOUS_TLDS.test(lowerUrl)) {
      riskScore += 32;
      findings.push({
        kind: 'phishing_link',
        title: 'High-Risk Domain Extension',
        detail: `URL "${url}" uses a high-risk TLD frequently abused in fake invoice and credential phishing.`,
        matchedToken: url,
        severity: 'high_risk',
      });
    } else if (lowerUrl.startsWith('http://')) {
      riskScore += 20;
      findings.push({
        kind: 'phishing_link',
        title: 'Unencrypted HTTP Link',
        detail: `Link "${url}" lacks HTTPS encryption.`,
        matchedToken: url,
        severity: 'caution',
      });
    }
  }

  // 3. Urgency, Coercion, & Collect-Scam Bait
  const collectScamMatch = text.match(
    /\b(enter\s+(?:your\s+)?(?:upi\s*)?pin\s+to\s+receive|scan\s+qr\s+to\s+receive|accept\s+(?:collect\s+)?request\s+to\s+(?:get|receive)\s+(?:refund|money|cashback))\b/i
  );
  if (collectScamMatch) {
    riskScore += 55;
    findings.push({
      kind: 'urgency_coercion',
      title: 'UPI Receive-Money / PIN Scam Bait',
      detail: 'You NEVER need to enter a UPI PIN or scan a QR code to receive money or a refund.',
      matchedToken: collectScamMatch[0],
      severity: 'high_risk',
    });
  }

  const coercionMatch = text.match(
    /\b(account\s+(?:will\s+be\s+)?(?:blocked|suspended|frozen)|kyc\s+(?:expired|pending|suspended|update\s+immediately)|electricity\s+(?:will\s+be\s+)?disconnected|legal\s+action|arrest\s+warrant|customs\s+(?:hold|clearance\s+fee)|within\s+\d+\s*(?:hours?|hrs?|minutes?|mins?)\s+(?:or|otherwise)|last\s+(?:warning|notice)|pay\s+immediately)\b/i
  );
  if (coercionMatch) {
    riskScore += 36;
    findings.push({
      kind: 'urgency_coercion',
      title: 'High-Pressure Urgency / Threat Pattern',
      detail: `Phrase "${coercionMatch[0]}" uses artificial urgency or fear tactics typical of billing/KYC scams.`,
      matchedToken: coercionMatch[0],
      severity: 'high_risk',
    });
  }

  const giftCryptoMatch = text.match(/\b(gift\s*card|google\s*play\s*card|apple\s*card\s*code|steam\s*card|send\s*(?:usdt|btc|bitcoin|crypto))\b/i);
  if (giftCryptoMatch) {
    riskScore += 42;
    findings.push({
      kind: 'fake_invoice',
      title: 'Untraceable Payment Method Requested',
      detail: `Invoice/message requests "${giftCryptoMatch[0]}" — a common hallmark of fake billing fraud.`,
      matchedToken: giftCryptoMatch[0],
      severity: 'high_risk',
    });
  }

  // 4. Fake Invoice Math & Consistency Check
  if (extractedReceipt && extractedReceipt.subtotal > 0 && extractedReceipt.total > 0) {
    const expected = Number(
      (extractedReceipt.subtotal + extractedReceipt.tax + extractedReceipt.tip).toFixed(2)
    );
    const diff = Math.abs(expected - extractedReceipt.total);
    if (diff > 1.0 && extractedReceipt.total > expected) {
      riskScore += 28;
      findings.push({
        kind: 'fake_invoice',
        title: 'Invoice Arithmetic Mismatch',
        detail: `Subtotal + Tax + Tip (${expected.toFixed(2)}) does not match Total (${extractedReceipt.total.toFixed(2)}). Check for tampered bill figures.`,
        matchedToken: `${expected.toFixed(2)} vs ${extractedReceipt.total.toFixed(2)}`,
        severity: 'caution',
      });
    }
  }

  const clampedScore = Math.min(100, riskScore);
  let severity: ScamSeverity = 'safe';
  if (clampedScore >= 45 || findings.some((f) => f.severity === 'high_risk')) {
    severity = 'high_risk';
  } else if (clampedScore >= 18 || findings.length > 0) {
    severity = 'caution';
  }

  const summary =
    severity === 'high_risk'
      ? `Warning: ${findings.length} high-risk scam/phishing pattern${findings.length > 1 ? 's' : ''} detected. Do not pay or click links.`
      : severity === 'caution'
      ? `Caution: ${findings.length} suspicious indicator${findings.length > 1 ? 's' : ''} found. Verify recipient independently.`
      : 'No scam UPI handles, phishing links, or fake-invoice patterns detected.';

  return {
    severity,
    riskScore: clampedScore,
    summary,
    findings,
    detectedUpiIds,
    detectedUrls,
  };
}
