export type ScreenshotCategory = 'exam_event' | 'code_error' | 'receipt' | 'note';

export type ItemStatus = 'queued' | 'privacy_scan' | 'ocr' | 'analyzing' | 'ready' | 'error';

export interface ClassificationScore {
  category: ScreenshotCategory;
  confidence: number;
  signals: string[];
}

export interface BoundingBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type SensitiveDataKind = 'account_number' | 'phone_number' | 'password_secret';

export interface RedactedRegion {
  kind: SensitiveDataKind;
  label: string;
  maskedPreview: string;
  bbox: BoundingBox;
}

export interface PrivacyShieldReport {
  enabled: boolean;
  redactedCount: number;
  countsByKind: Record<SensitiveDataKind, number>;
  regions: RedactedRegion[];
  sanitizedText: string;
}

export type ScamSeverity = 'safe' | 'caution' | 'high_risk';

export interface ScamFinding {
  kind: 'suspicious_upi' | 'phishing_link' | 'fake_invoice' | 'urgency_coercion';
  title: string;
  detail: string;
  matchedToken: string;
  severity: 'caution' | 'high_risk';
}

export interface ScamShieldReport {
  severity: ScamSeverity;
  riskScore: number; // 0-100
  summary: string;
  findings: ScamFinding[];
  detectedUpiIds: string[];
  detectedUrls: string[];
}

export type WhatsAppTone = 'confirmation' | 'reimbursement' | 'split_bill' | 'safe_decline' | 'reminder' | 'dev_update';

export interface WhatsAppReplyOption {
  tone: WhatsAppTone;
  label: string;
  message: string;
}

export interface WhatsAppReplyBundle {
  recommendedTone: WhatsAppTone;
  options: WhatsAppReplyOption[];
}

export interface ExamEventData {
  kind: 'exam_event';
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  organizer: string;
  description: string;
}

export interface CodeErrorData {
  kind: 'code_error';
  errorType: string;
  errorMessage: string;
  language: string;
  filePath: string;
  lineNumber: string;
  rootCause: string;
  fixTitle: string;
  fixCode: string;
  terminalCommand: string;
}

export interface ReceiptLineItem {
  name: string;
  qty: number;
  price: number;
}

export interface ReceiptData {
  kind: 'receipt';
  merchant: string;
  date: string;
  receiptNumber: string;
  category: string;
  currency: string;
  paymentMethod: string;
  subtotal: number;
  tax: number;
  tip: number;
  total: number;
  items: ReceiptLineItem[];
}

export interface NoteActionItem {
  id: string;
  text: string;
  done: boolean;
}

export interface NoteData {
  kind: 'note';
  title: string;
  summary: string;
  tags: string[];
  keyPoints: string[];
  checklist: NoteActionItem[];
}

export type ExtractedData = ExamEventData | CodeErrorData | ReceiptData | NoteData;

export interface PicItem {
  id: string;
  fileName: string;
  fileSize: number;
  originalUrl: string;
  redactedUrl: string | null;
  source: 'drop' | 'paste' | 'picker' | 'sample';
  createdAt: number;
  status: ItemStatus;
  progress: number;
  progressStage: string;
  rawText: string;
  safeText: string;
  ocrConfidence: number;
  privacyShield: PrivacyShieldReport | null;
  scamShield: ScamShieldReport | null;
  classification: ClassificationScore | null;
  extracted: ExtractedData | null;
  whatsappBundle: WhatsAppReplyBundle | null;
  errorMessage?: string;
}
