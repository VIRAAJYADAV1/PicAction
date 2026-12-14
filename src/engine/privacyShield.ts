import type {
  BoundingBox,
  PrivacyShieldReport,
  RedactedRegion,
  SensitiveDataKind,
} from '../types';

export interface OcrWordToken {
  text: string;
  bbox: BoundingBox;
}

export interface OcrLineToken {
  text: string;
  bbox: BoundingBox;
  words: OcrWordToken[];
}

const SECRET_KEY_REGEX = /^(password|passwd|pwd|passcode|pin|mpin|otp|cvv|secret|api[_-]?key|apikey|token|auth)$/i;
const ACCOUNT_KEY_REGEX = /^(account|acct|a\/c|iban|ifsc|routing|card)$/i;
const PHONE_KEY_REGEX = /^(phone|tel|mobile|mob|whatsapp|call|contact)$/i;

function maskToken(value: string, kind: SensitiveDataKind): string {
  if (kind === 'password_secret') return '••••••••';
  const digits = value.replace(/\D/g, '');
  if (digits.length >= 4) {
    return `••••${digits.slice(-4)}`;
  }
  return '••••••';
}

function cleanLabelToken(word: string): string {
  return word.replace(/[:=,#()[\]]/g, '').trim();
}

function isPhoneCandidate(text: string, prevLabel: string): boolean {
  const digits = text.replace(/\D/g, '');
  if (PHONE_KEY_REGEX.test(prevLabel) && digits.length >= 7 && digits.length <= 15) return true;
  if (/^(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}$/.test(text.trim())) {
    return true;
  }
  if (/^\+\d{8,14}$/.test(text.replace(/[\s-]/g, ''))) return true;
  // 10-digit Indian/US mobile starting with 6-9 or area code
  if (/^[6-9]\d{9}$/.test(digits) && digits.length === 10 && text.trim().length <= 14) return true;
  return false;
}

function isAccountCandidate(text: string, prevLabel: string): boolean {
  const digits = text.replace(/\D/g, '');
  if (ACCOUNT_KEY_REGEX.test(prevLabel) && (digits.length >= 6 || /^[A-Z]{2}\d{2}[A-Z0-9]{8,}$/i.test(text))) {
    return true;
  }
  // Masked or full 12-16 digit card / bank account numbers
  if (digits.length >= 11 && digits.length <= 19) return true;
  if (/^(?:\d{4}[-\s]?){3,4}\d{2,4}$/.test(text.trim())) return true;
  if (/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(text.trim())) return true; // IFSC
  return false;
}

/**
 * Inspect OCR lines & words for passwords/secrets, account/card numbers, and phone numbers,
 * returning exact unscaled image bounding boxes to blur on canvas.
 */
export function detectSensitiveRegionsFromLines(
  lines: OcrLineToken[],
  scaleFactor = 1
): RedactedRegion[] {
  const regions: RedactedRegion[] = [];
  const invScale = scaleFactor > 0 ? 1 / scaleFactor : 1;

  const pushRegion = (kind: SensitiveDataKind, label: string, rawVal: string, bbox: BoundingBox) => {
    regions.push({
      kind,
      label,
      maskedPreview: maskToken(rawVal, kind),
      bbox: {
        x0: Math.max(0, Math.floor(bbox.x0 * invScale) - 4),
        y0: Math.max(0, Math.floor(bbox.y0 * invScale) - 3),
        x1: Math.ceil(bbox.x1 * invScale) + 4,
        y1: Math.ceil(bbox.y1 * invScale) + 3,
      },
    });
  };

  for (const line of lines) {
    const words = line.words || [];
    for (let i = 0; i < words.length; i++) {
      const curr = words[i];
      const raw = curr.text.trim();
      if (!raw) continue;

      const prevWord = i > 0 ? cleanLabelToken(words[i - 1].text) : '';
      const prevPrevWord = i > 1 ? cleanLabelToken(words[i - 2].text) : '';
      const contextLabel =
        SECRET_KEY_REGEX.test(prevWord) || ACCOUNT_KEY_REGEX.test(prevWord) || PHONE_KEY_REGEX.test(prevWord)
          ? prevWord
          : prevPrevWord;

      // 1. Inline key=value secret e.g. password=mysecret or API_KEY:xyz
      const inlineSecret = raw.match(/^(password|passwd|pwd|pin|otp|secret|api_key|apikey|token)[:=](.+)$/i);
      if (inlineSecret && inlineSecret[2].length >= 2) {
        pushRegion('password_secret', 'Password / Secret', inlineSecret[2], curr.bbox);
        continue;
      }

      // 2. Value after Password / PIN / OTP / Secret label
      if (SECRET_KEY_REGEX.test(contextLabel) && !/^(is|:|=|no\.?|number)$/i.test(raw)) {
        pushRegion('password_secret', 'Password / Secret', raw, curr.bbox);
        continue;
      }

      // 3. Multi-word phone numbers e.g. +91 98765 43210 or (555) 234-5678
      const twoWord = i + 1 < words.length ? `${raw} ${words[i + 1].text.trim()}` : '';
      const threeWord = i + 2 < words.length ? `${twoWord} ${words[i + 2].text.trim()}` : '';

      if (
        threeWord &&
        /^\+?\d{1,3}[\s.-]?\(?\d{3,5}\)?[\s.-]?\d{3,5}(?:[\s.-]?\d{3,5})?$/.test(threeWord) &&
        threeWord.replace(/\D/g, '').length >= 9
      ) {
        pushRegion(
          'phone_number',
          'Phone Number',
          threeWord,
          {
            x0: curr.bbox.x0,
            y0: Math.min(curr.bbox.y0, words[i + 1].bbox.y0, words[i + 2].bbox.y0),
            x1: words[i + 2].bbox.x1,
            y1: Math.max(curr.bbox.y1, words[i + 1].bbox.y1, words[i + 2].bbox.y1),
          }
        );
        i += 2;
        continue;
      }

      if (twoWord && /^(?:\+?\d{1,3}|\(\d{3}\))\s+\d{3,5}[-.\s]?\d{4,5}$/.test(twoWord) && twoWord.replace(/\D/g, '').length >= 9) {
        pushRegion(
          'phone_number',
          'Phone Number',
          twoWord,
          {
            x0: curr.bbox.x0,
            y0: Math.min(curr.bbox.y0, words[i + 1].bbox.y0),
            x1: words[i + 1].bbox.x1,
            y1: Math.max(curr.bbox.y1, words[i + 1].bbox.y1),
          }
        );
        i += 1;
        continue;
      }

      if (isPhoneCandidate(raw, contextLabel)) {
        pushRegion('phone_number', 'Phone Number', raw, curr.bbox);
        continue;
      }

      // 4. Multi-word grouped card / account numbers (4532 8910 2234 5678)
      const fourWord =
        i + 3 < words.length
          ? `${words[i].text} ${words[i + 1].text} ${words[i + 2].text} ${words[i + 3].text}`.trim()
          : '';
      if (fourWord && /^(?:\d{4}|x{4}|\*{4})\s+(?:\d{4}|x{4}|\*{4})\s+(?:\d{4}|x{4}|\*{4})\s+\d{4}$/i.test(fourWord)) {
        pushRegion(
          'account_number',
          'Account / Card No.',
          fourWord,
          {
            x0: curr.bbox.x0,
            y0: Math.min(curr.bbox.y0, words[i + 3].bbox.y0),
            x1: words[i + 3].bbox.x1,
            y1: Math.max(curr.bbox.y1, words[i + 3].bbox.y1),
          }
        );
        i += 3;
        continue;
      }

      if (isAccountCandidate(raw, contextLabel)) {
        pushRegion('account_number', 'Account / Card No.', raw, curr.bbox);
      }
    }
  }

  return regions;
}

/**
 * Redact sensitive strings in extracted text BEFORE downstream processing / WhatsApp generation.
 */
export function sanitizeTextWithPrivacyShield(rawText: string): {
  sanitizedText: string;
  textCounts: Record<SensitiveDataKind, number>;
} {
  const counts: Record<SensitiveDataKind, number> = {
    account_number: 0,
    phone_number: 0,
    password_secret: 0,
  };

  let sanitized = rawText;

  // Mask Passwords / PINs / OTPs / API keys
  sanitized = sanitized.replace(
    /\b(password|passwd|pwd|passcode|pin|mpin|otp|cvv|secret|api[_-]?key|apikey|token)\b(\s*[:=]\s*|\s+is\s+|\s+)([^\s\r\n]{2,})/gi,
    (_m, key, sep) => {
      counts.password_secret += 1;
      return `${key}${sep}[REDACTED]`;
    }
  );

  // Mask Account / Card numbers (labeled or 11-19 digits or 4x4 card groups)
  sanitized = sanitized.replace(
    /\b(account(?:\s*no\.?|\s*number)?|a\/c(?:\s*no\.?)?|acct(?:\s*no\.?)?|iban|card(?:\s*no\.?)?)\b(\s*[:#=-]?\s*)([A-Z0-9*xX-]{6,22})/gi,
    (_m, label, sep, val) => {
      if (/\d/.test(val)) {
        counts.account_number += 1;
        const last4 = val.replace(/\D/g, '').slice(-4);
        return `${label}${sep}••••${last4 || 'XXXX'}`;
      }
      return _m;
    }
  );

  sanitized = sanitized.replace(/\b(?:\d{4}[-\s]){3}\d{4}\b/g, (m) => {
    counts.account_number += 1;
    return `•••• •••• •••• ${m.slice(-4)}`;
  });

  sanitized = sanitized.replace(/\b\d{11,18}\b/g, (m) => {
    counts.account_number += 1;
    return `••••${m.slice(-4)}`;
  });

  // Mask Phone numbers
  sanitized = sanitized.replace(
    /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\b\d{3,5})[\s.-]\d{3,5}[\s.-]\d{4}\b|\+[1-9]\d{8,13}\b|\b[6-9]\d{9}\b/g,
    (m) => {
      counts.phone_number += 1;
      const digits = m.replace(/\D/g, '');
      return `•••••${digits.slice(-4)}`;
    }
  );

  return { sanitizedText: sanitized, textCounts: counts };
}

/**
 * Draw real Gaussian blur + frosted redaction pills onto the screenshot canvas
 * for every detected sensitive bounding box.
 */
export async function blurSensitiveRegionsOnImage(
  imageUrl: string,
  regions: RedactedRegion[]
): Promise<string> {
  if (regions.length === 0) return imageUrl;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(imageUrl);
        return;
      }

      ctx.drawImage(img, 0, 0);

      for (const region of regions) {
        const { x0, y0, x1, y1 } = region.bbox;
        const w = Math.max(12, x1 - x0);
        const h = Math.max(12, y1 - y0);

        ctx.save();
        // Clip rounded rectangle around sensitive region
        const r = Math.min(8, h / 3);
        ctx.beginPath();
        ctx.moveTo(x0 + r, y0);
        ctx.lineTo(x0 + w - r, y0);
        ctx.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
        ctx.lineTo(x0 + w, y0 + h - r);
        ctx.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
        ctx.lineTo(x0 + r, y0 + h);
        ctx.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
        ctx.lineTo(x0, y0 + r);
        ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
        ctx.closePath();
        ctx.clip();

        // Real pixel blur of the underlying region
        ctx.filter = 'blur(12px)';
        ctx.drawImage(img, 0, 0);
        ctx.filter = 'none';

        // Frosted privacy tint overlay so masked pixels stay unreadable
        ctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
        ctx.fillRect(x0, y0, w, h);
        ctx.restore();

        // Subtle privacy outline
        ctx.save();
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x0, y0, w, h);
        ctx.restore();
      }

      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(imageUrl);
    img.src = imageUrl;
  });
}

export function buildPrivacyShieldReport(
  enabled: boolean,
  regions: RedactedRegion[],
  rawText: string
): PrivacyShieldReport {
  if (!enabled) {
    return {
      enabled: false,
      redactedCount: 0,
      countsByKind: { account_number: 0, phone_number: 0, password_secret: 0 },
      regions: [],
      sanitizedText: rawText,
    };
  }

  const { sanitizedText, textCounts } = sanitizeTextWithPrivacyShield(rawText);
  const regionCounts: Record<SensitiveDataKind, number> = {
    account_number: regions.filter((r) => r.kind === 'account_number').length,
    phone_number: regions.filter((r) => r.kind === 'phone_number').length,
    password_secret: regions.filter((r) => r.kind === 'password_secret').length,
  };

  const countsByKind: Record<SensitiveDataKind, number> = {
    account_number: Math.max(regionCounts.account_number, textCounts.account_number),
    phone_number: Math.max(regionCounts.phone_number, textCounts.phone_number),
    password_secret: Math.max(regionCounts.password_secret, textCounts.password_secret),
  };

  const redactedCount =
    countsByKind.account_number + countsByKind.phone_number + countsByKind.password_secret;

  return {
    enabled: true,
    redactedCount,
    countsByKind,
    regions,
    sanitizedText,
  };
}
