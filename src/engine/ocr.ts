import { createWorker, type Worker } from 'tesseract.js';
import type {
  ClassificationScore,
  ExtractedData,
  PrivacyShieldReport,
  ScamShieldReport,
  WhatsAppReplyBundle,
} from '../types';
import { classifyText, extractByCategory } from './classifier';
import {
  blurSensitiveRegionsOnImage,
  buildPrivacyShieldReport,
  detectSensitiveRegionsFromLines,
  type OcrLineToken,
} from './privacyShield';
import { analyzeScamRisk } from './scamShield';
import { buildWhatsAppReplies } from './whatsappReply';

export interface PicProcessResult {
  rawText: string;
  safeText: string;
  ocrConfidence: number;
  redactedUrl: string | null;
  privacyShield: PrivacyShieldReport;
  scamShield: ScamShieldReport;
  classification: ClassificationScore;
  extracted: ExtractedData;
  whatsappBundle: WhatsAppReplyBundle;
}

async function preprocessImageForOcr(
  imageUrl: string
): Promise<{ processedUrl: string; scaleFactor: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const minTargetWidth = 1100;
      const scale =
        img.width < minTargetWidth
          ? Math.min(2.2, minTargetWidth / Math.max(1, img.width))
          : 1;
      const width = Math.round(img.width * scale);
      const height = Math.round(img.height * scale);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ processedUrl: imageUrl, scaleFactor: 1 });
        return;
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);

      try {
        const imageData = ctx.getImageData(0, 0, width, height);
        const d = imageData.data;
        let lumSum = 0;
        let samples = 0;
        for (let i = 0; i < d.length; i += 64) {
          lumSum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          samples++;
        }
        const isDarkTheme = lumSum / Math.max(1, samples) < 110;

        for (let i = 0; i < d.length; i += 4) {
          let lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (isDarkTheme) lum = 255 - lum;
          const contrasted = Math.max(0, Math.min(255, (lum - 128) * 1.25 + 128));
          d[i] = contrasted;
          d[i + 1] = contrasted;
          d[i + 2] = contrasted;
        }
        ctx.putImageData(imageData, 0, 0);
        resolve({ processedUrl: canvas.toDataURL('image/png'), scaleFactor: scale });
      } catch {
        resolve({ processedUrl: imageUrl, scaleFactor: 1 });
      }
    };
    img.onerror = () => resolve({ processedUrl: imageUrl, scaleFactor: 1 });
    img.src = imageUrl;
  });
}

let workerPromise: Promise<Worker> | null = null;
let progressListener: ((progress: number, status: string) => void) | null = null;
let workerQueue: Promise<unknown> = Promise.resolve();

async function getOcrWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker('eng', 1, {
      logger: (m) => {
        if (progressListener && typeof m.progress === 'number') {
          progressListener(Math.round(m.progress * 100), m.status || 'Scanning');
        }
      },
    });
  }
  return workerPromise;
}

export async function processPicActionClientSide(
  originalUrl: string,
  privacyShieldEnabled: boolean,
  onProgress?: (progress: number, stage: string) => void
): Promise<PicProcessResult> {
  const execute = async (): Promise<PicProcessResult> => {
    onProgress?.(8, 'Preparing local image buffer');
    const { processedUrl, scaleFactor } = await preprocessImageForOcr(originalUrl);

    onProgress?.(20, 'Running Privacy Shield OCR scan');
    progressListener = (pct) => {
      onProgress?.(Math.min(72, Math.max(22, Math.round(22 + pct * 0.5))), 'Detecting text & sensitive bounding boxes');
    };

    const worker = await getOcrWorker();
    const { data } = await worker.recognize(processedUrl, {}, { text: true, blocks: true });
    progressListener = null;

    const rawText = (data.text || '').trim();
    const ocrConfidence = Math.round(data.confidence || 0);

    // Flatten blocks -> paragraphs -> lines for word-level Privacy Shield detection
    const lines: OcrLineToken[] = [];
    for (const block of data.blocks || []) {
      for (const para of block.paragraphs || []) {
        for (const line of para.lines || []) {
          lines.push({
            text: line.text,
            bbox: line.bbox,
            words: (line.words || []).map((w) => ({ text: w.text, bbox: w.bbox })),
          });
        }
      }
    }

    onProgress?.(78, privacyShieldEnabled ? 'Privacy Shield: blurring sensitive regions' : 'Skipping redaction');
    const sensitiveRegions = privacyShieldEnabled
      ? detectSensitiveRegionsFromLines(lines, scaleFactor)
      : [];

    const redactedUrl =
      privacyShieldEnabled && sensitiveRegions.length > 0
        ? await blurSensitiveRegionsOnImage(originalUrl, sensitiveRegions)
        : null;

    const privacyShield = buildPrivacyShieldReport(privacyShieldEnabled, sensitiveRegions, rawText);
    const safeText = privacyShield.sanitizedText;

    onProgress?.(90, 'Scam Shield & action extraction');
    // Classify & extract actions using Privacy-Shielded safeText!
    const { best } = classifyText(safeText);
    const extracted = extractByCategory(safeText, best.category);

    // Scam Shield inspects rawText for UPI IDs / phishing URLs / coercion + receipt arithmetic
    const scamShield = analyzeScamRisk(
      rawText,
      extracted.kind === 'receipt' ? extracted : null
    );

    // WhatsApp Auto-Reply uses Privacy-Shielded extracted data & Scam Shield verdict
    const whatsappBundle = buildWhatsAppReplies(best.category, safeText, extracted, scamShield);

    onProgress?.(100, 'Ready');

    return {
      rawText,
      safeText,
      ocrConfidence,
      redactedUrl,
      privacyShield,
      scamShield,
      classification: best,
      extracted,
      whatsappBundle,
    };
  };

  const run = workerQueue.then(execute, execute);
  workerQueue = run.catch(() => undefined);
  return run;
}
