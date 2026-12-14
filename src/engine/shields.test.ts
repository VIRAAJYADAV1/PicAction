import { describe, expect, it } from 'vitest';
import { extractReceipt } from './classifier';
import {
  detectSensitiveRegionsFromLines,
  sanitizeTextWithPrivacyShield,
} from './privacyShield';
import { analyzeScamRisk } from './scamShield';
import { buildWhatsAppReplies, buildWhatsAppShareUrl } from './whatsappReply';

describe('PicAction AI Client-Side Shields & WhatsApp Generator', () => {
  it('Scam Shield flags suspicious UPI IDs, phishing links, urgency, and invoice math mismatch', () => {
    const scamText = `
      URGENT KYC UPDATE - REFUND INVOICE #INV-909
      Your account will be suspended within 2 hours!
      Verify at: http://paytm-kyc-verify.xyz/claim
      Enter UPI PIN to receive refund:
      UPI ID: refund.care@ybl
      Subtotal $100.00 Tax $10.00 Total $499.00
    `;
    const receipt = extractReceipt(scamText);
    const report = analyzeScamRisk(scamText, receipt);

    expect(report.severity).toBe('high_risk');
    expect(report.riskScore).toBeGreaterThanOrEqual(80);
    expect(report.detectedUpiIds).toContain('refund.care@ybl');
    expect(report.detectedUrls.some((u) => u.includes('paytm-kyc-verify.xyz'))).toBe(true);
    expect(report.findings.some((f) => f.kind === 'suspicious_upi')).toBe(true);
    expect(report.findings.some((f) => f.kind === 'phishing_link')).toBe(true);
    expect(report.findings.some((f) => f.kind === 'fake_invoice')).toBe(true);
  });

  it('Scam Shield marks a clean legitimate receipt as safe', () => {
    const cleanText = `
      BLUE BOTTLE COFFEE
      Receipt #BB-4821 Date: 2026-12-14
      Subtotal $23.25
      Sales Tax $2.09
      Tip $3.50
      Total $28.84
    `;
    const receipt = extractReceipt(cleanText);
    const report = analyzeScamRisk(cleanText, receipt);
    expect(report.severity).toBe('safe');
    expect(report.riskScore).toBe(0);
    expect(report.findings.length).toBe(0);
  });

  it('Privacy Shield detects and redacts account numbers, phone numbers, and passwords', () => {
    const rawText = `
      Receipt #BB-4821
      Phone: (415) 890-4412
      Card: 4532 8910 2234 5678
      Account: 918273645501
      Password: SuperSecret99!
    `;

    const { sanitizedText, textCounts } = sanitizeTextWithPrivacyShield(rawText);
    expect(sanitizedText).not.toContain('SuperSecret99!');
    expect(sanitizedText).not.toContain('4532 8910 2234 5678');
    expect(sanitizedText).not.toContain('918273645501');
    expect(sanitizedText).not.toContain('(415) 890-4412');
    expect(sanitizedText).toContain('[REDACTED]');
    expect(textCounts.password_secret).toBeGreaterThanOrEqual(1);
    expect(textCounts.account_number).toBeGreaterThanOrEqual(2);
    expect(textCounts.phone_number).toBeGreaterThanOrEqual(1);

    const regions = detectSensitiveRegionsFromLines([
      {
        text: 'Password: SuperSecret99!',
        bbox: { x0: 10, y0: 10, x1: 250, y1: 35 },
        words: [
          { text: 'Password:', bbox: { x0: 10, y0: 10, x1: 100, y1: 35 } },
          { text: 'SuperSecret99!', bbox: { x0: 110, y0: 10, x1: 250, y1: 35 } },
        ],
      },
      {
        text: 'Phone: +91 98765 43210',
        bbox: { x0: 10, y0: 50, x1: 260, y1: 75 },
        words: [
          { text: 'Phone:', bbox: { x0: 10, y0: 50, x1: 80, y1: 75 } },
          { text: '+91', bbox: { x0: 90, y0: 50, x1: 125, y1: 75 } },
          { text: '98765', bbox: { x0: 130, y0: 50, x1: 185, y1: 75 } },
          { text: '43210', bbox: { x0: 190, y0: 50, x1: 260, y1: 75 } },
        ],
      },
    ]);

    expect(regions.some((r) => r.kind === 'password_secret')).toBe(true);
    expect(regions.some((r) => r.kind === 'phone_number')).toBe(true);
  });

  it('WhatsApp Auto-Reply Generator produces payment confirmation and safe scam decline messages', () => {
    const receiptText = 'BLUE BOTTLE COFFEE\nDate: 2026-12-14\nTotal $28.84';
    const receipt = extractReceipt(receiptText);
    const safeScam = analyzeScamRisk(receiptText, receipt);
    const bundle = buildWhatsAppReplies('receipt', receiptText, receipt, safeScam);

    expect(bundle.recommendedTone).toBe('confirmation');
    expect(bundle.options.some((o) => o.tone === 'confirmation' && o.message.includes('28.84'))).toBe(true);
    expect(buildWhatsAppShareUrl(bundle.options[0].message)).toContain('https://wa.me/?text=');

    const scamReport = analyzeScamRisk('Verify KYC at http://paytm-kyc-verify.xyz UPI refund.care@ybl', receipt);
    const scamBundle = buildWhatsAppReplies('receipt', receiptText, receipt, scamReport);
    expect(scamBundle.recommendedTone).toBe('safe_decline');
    expect(scamBundle.options[0].tone).toBe('safe_decline');
  });
});
