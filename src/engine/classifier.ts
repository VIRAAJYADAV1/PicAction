import type {
  ClassificationScore,
  CodeErrorData,
  ExamEventData,
  ExtractedData,
  NoteActionItem,
  NoteData,
  ReceiptData,
  ReceiptLineItem,
  ScreenshotCategory,
} from '../types';

const MONTHS: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

function cleanLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0);
}

export function classifyText(rawText: string): {
  best: ClassificationScore;
  allScores: ClassificationScore[];
} {
  const text = rawText || '';
  const lower = text.toLowerCase();

  const scores: Record<ScreenshotCategory, { raw: number; signals: string[] }> = {
    exam_event: { raw: 0, signals: [] },
    code_error: { raw: 0, signals: [] },
    receipt: { raw: 0, signals: [] },
    note: { raw: 0, signals: [] },
  };

  // Code Error
  const errorTypeMatches = text.match(
    /\b(TypeError|SyntaxError|ReferenceError|RangeError|ModuleNotFoundError|ImportError|KeyError|ValueError|AttributeError|IndexError|NullPointerException|RuntimeException|UnhandledPromiseRejection|AssertionError|Traceback \(most recent call last\)|npm ERR!|ERR_[A-Z0-9_]+|TS\d{4}|ENOENT|EADDRINUSE|ECONNREFUSED)\b/g
  );
  if (errorTypeMatches) {
    scores.code_error.raw += 45 + Math.min(20, errorTypeMatches.length * 8);
    scores.code_error.signals.push(`Error token: ${errorTypeMatches[0]}`);
  }
  if (/\bat\s+[\w.$<>]+\s*\(.*?:\d+:\d+\)|File\s+"[^"]+",\s+line\s+\d+/i.test(text)) {
    scores.code_error.raw += 35;
    scores.code_error.signals.push('Stack trace with line numbers');
  }
  if (/[\w./\\-]+\.(tsx?|jsx?|py|go|rs|java|cpp|cs|rb|php|vue|svelte)(:\d+(:\d+)?)?/i.test(text)) {
    scores.code_error.raw += 22;
    scores.code_error.signals.push('Source file path detected');
  }
  if (/\b(cannot read propert|undefined is not|is not a function|failed to compile|exit code [1-9]|command failed|unexpected token|no module named|cannot find module)\b/i.test(text)) {
    scores.code_error.raw += 25;
    scores.code_error.signals.push('Compiler/runtime failure phrase');
  }

  // Receipt / Payment / Bill
  if (/\b(subtotal|sub-total|sales tax|vat|gst|amount due|total due|grand total|balance due|receipt\s*#?|invoice\s*#?|order\s*#?|upi|paytm|gpay|phonepe|refund|kyc|payment)\b/i.test(text)) {
    scores.receipt.raw += 36;
    scores.receipt.signals.push('Receipt / payment terminology');
  }
  const priceMatches = text.match(/([$€£₹]\s*\d{1,5}(?:[.,]\d{2})|\d{1,5}\.\d{2}\s*(?:USD|EUR|GBP|INR)?)/gi);
  if (priceMatches && priceMatches.length >= 2) {
    scores.receipt.raw += 24 + Math.min(18, priceMatches.length * 4);
    scores.receipt.signals.push(`${priceMatches.length} monetary amounts`);
  }
  if (/\b(visa|mastercard|amex|debit|credit card|card|pos|cashier|qty|merchant|tip|gratuity|a\/c|account)\b/i.test(text)) {
    scores.receipt.raw += 22;
    scores.receipt.signals.push('Payment / billing metadata');
  }
  if (/\b(total)\b[^\n]{0,20}([$€£₹]?\s*\d+[.,]\d{2})/i.test(text)) {
    scores.receipt.raw += 24;
    scores.receipt.signals.push('Total line amount matched');
  }

  // Exam / Event
  if (/\b(exam|midterm|final exam|quiz|assessment|lecture|seminar|webinar|workshop|conference|symposium|hackathon|appointment|interview|meeting|orientation|ceremony|deadline|due date)\b/i.test(text)) {
    scores.exam_event.raw += 34;
    scores.exam_event.signals.push('Exam or event keyword');
  }
  if (/\b(room|hall|auditorium|building|campus|venue|location|zoom\.us|meet\.google\.com|teams\.microsoft\.com|proctor|instructor|speaker)\b/i.test(text)) {
    scores.exam_event.raw += 24;
    scores.exam_event.signals.push('Venue or virtual meeting link');
  }
  if (/\b(\d{1,2}:\d{2}\s*(?:am|pm)?(?:\s*[-–to]+\s*\d{1,2}:\d{2}\s*(?:am|pm)?)?)\b/i.test(text)) {
    scores.exam_event.raw += 22;
    scores.exam_event.signals.push('Time range or schedule timestamp');
  }
  if (/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:,?\s+\d{4})?\b/i.test(text)) {
    scores.exam_event.raw += 18;
    scores.exam_event.signals.push('Calendar date detected');
  }

  // Note
  const bulletLines = text.match(/^\s*(?:[-*•●▪]|\[[ xX]?\]|\d+[.)])\s+.+/gm);
  if (bulletLines && bulletLines.length >= 2) {
    scores.note.raw += 30 + Math.min(20, bulletLines.length * 4);
    scores.note.signals.push(`${bulletLines.length} structured list items`);
  }
  if (/\b(notes?|summary|takeaways?|action items?|todo|to-do|agenda|brainstorm|key points?|highlights?|minutes)\b/i.test(lower)) {
    scores.note.raw += 28;
    scores.note.signals.push('Note / checklist heading');
  }
  if (text.trim().length > 20 && scores.code_error.raw < 20 && scores.receipt.raw < 20 && scores.exam_event.raw < 20) {
    scores.note.raw += 24;
    scores.note.signals.push('General prose / reference text');
  }

  const orderedCategories: ScreenshotCategory[] = ['exam_event', 'code_error', 'receipt', 'note'];
  const totalRaw = orderedCategories.reduce((acc, cat) => acc + scores[cat].raw, 0) || 1;

  const allScores: ClassificationScore[] = orderedCategories
    .map((category) => {
      const entry = scores[category];
      const normalized = Math.min(99, Math.max(5, Math.round((entry.raw / totalRaw) * 100)));
      return {
        category,
        confidence: entry.raw === 0 ? 5 : normalized,
        signals: entry.signals.length > 0 ? entry.signals : ['Low signal match'],
      };
    })
    .sort((a, b) => b.confidence - a.confidence);

  return { best: allScores[0], allScores };
}

export function parseDateToISO(text: string): string {
  const today = new Date();
  const defaultYear = today.getFullYear();

  const isoMatch = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  const monthNameMatch = text.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?\b/i
  );
  if (monthNameMatch) {
    const mon = MONTHS[monthNameMatch[1].toLowerCase()] || '01';
    const day = monthNameMatch[2].padStart(2, '0');
    const year = monthNameMatch[3] || String(defaultYear);
    return `${year}-${mon}-${day}`;
  }

  const slashMatch = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2}|\d{2})\b/);
  if (slashMatch) {
    const a = parseInt(slashMatch[1], 10);
    const b = parseInt(slashMatch[2], 10);
    const rawYear = slashMatch[3];
    const year = rawYear.length === 2 ? `20${rawYear}` : rawYear;
    if (a > 12 && b <= 12) {
      return `${year}-${String(b).padStart(2, '0')}-${String(a).padStart(2, '0')}`;
    }
    return `${year}-${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}`;
  }

  return today.toISOString().slice(0, 10);
}

function to24Hour(hourStr: string, minStr: string, meridiem?: string): string {
  let hour = parseInt(hourStr, 10);
  const min = parseInt(minStr || '0', 10);
  if (meridiem) {
    const m = meridiem.toLowerCase();
    if (m === 'pm' && hour < 12) hour += 12;
    if (m === 'am' && hour === 12) hour = 0;
  }
  hour = Math.max(0, Math.min(23, hour));
  return `${String(hour).padStart(2, '0')}:${String(Math.max(0, Math.min(59, min))).padStart(2, '0')}`;
}

function addMinutes(time24: string, deltaMinutes: number): string {
  const [h, m] = time24.split(':').map(Number);
  const total = (h * 60 + m + deltaMinutes) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function parseTimeRange(text: string, isExam: boolean): { startTime: string; endTime: string } {
  const rangeMatch = text.match(
    /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|—|to)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i
  );
  if (rangeMatch) {
    const endMeridiem = rangeMatch[6];
    const startMeridiem = rangeMatch[3] || (endMeridiem && parseInt(rangeMatch[1], 10) <= parseInt(rangeMatch[4], 10) ? endMeridiem : undefined);
    const startTime = to24Hour(rangeMatch[1], rangeMatch[2] || '00', startMeridiem);
    const endTime = to24Hour(rangeMatch[4], rangeMatch[5] || '00', endMeridiem);
    return { startTime, endTime };
  }

  const singleMatch = text.match(/\b(\d{1,2}):(\d{2})\s*(am|pm)?\b/i);
  if (singleMatch) {
    const startTime = to24Hour(singleMatch[1], singleMatch[2], singleMatch[3]);
    return { startTime, endTime: addMinutes(startTime, isExam ? 120 : 60) };
  }

  return { startTime: '09:00', endTime: isExam ? '11:00' : '10:00' };
}

export function extractExamEvent(rawText: string): ExamEventData {
  const lines = cleanLines(rawText);
  const isExam = /\b(exam|midterm|final|quiz|test|assessment)\b/i.test(rawText);

  const date = parseDateToISO(rawText);
  const { startTime, endTime } = parseTimeRange(rawText, isExam);

  const isGenericBanner = (line: string) =>
    /^(university|department|official|important)?\s*(exam\s*)?(notice|announcement|memo|reminder|calendar|schedule)\b/i.test(line) &&
    line === line.toUpperCase();

  const titleCandidate =
    lines.find(
      (l) =>
        !isGenericBanner(l) &&
        /\b(exam|midterm|final|quiz|lecture|workshop|conference|meeting|interview|webinar|hackathon|deadline)\b/i.test(l) &&
        l.length < 90
    ) ||
    lines.find((l) => !isGenericBanner(l) && l.length > 4 && !/^(date|time|location|venue|room|notes?):/i.test(l)) ||
    (isExam ? 'Scheduled Exam' : 'Calendar Event');

  const cleanedTitle = titleCandidate
    .replace(/^(event|title|subject|exam|notice)\s*[:|-]\s*/i, '')
    .slice(0, 100);

  const urlMatch = rawText.match(/https?:\/\/(?:[\w-]+\.)?(?:zoom\.us|meet\.google\.com|teams\.microsoft\.com|[\w.-]+)\/[^\s)]+/i);
  const locLine = lines.find((l) => /^(location|venue|room|place|hall|where|link)\s*[:|-]/i.test(l));
  let location = '';
  if (locLine) {
    location = locLine.replace(/^(location|venue|room|place|hall|where|link)\s*[:|-]\s*/i, '').trim();
  } else if (urlMatch) {
    location = urlMatch[0];
  } else {
    const roomMatch = rawText.match(/\b((?:Room|Rm|Hall|Bldg|Building|Auditorium|Lab)\s+[A-Z0-9-]+(?:\s*,\s*[\w\s]+)?)\b/i);
    if (roomMatch) location = roomMatch[1];
  }

  const orgLine = lines.find((l) => /^(organizer|instructor|professor|host|department|course)\s*[:|-]/i.test(l));
  const organizer = orgLine ? orgLine.replace(/^(organizer|instructor|professor|host|department|course)\s*[:|-]\s*/i, '').trim() : '';

  return {
    kind: 'exam_event',
    title: cleanedTitle,
    date,
    startTime,
    endTime,
    location: location || 'TBD',
    organizer,
    description: lines.slice(0, 6).join('\n'),
  };
}

export function extractCodeError(rawText: string): CodeErrorData {
  const lines = cleanLines(rawText);

  const errMatch = rawText.match(
    /\b(TypeError|SyntaxError|ReferenceError|RangeError|ModuleNotFoundError|ImportError|KeyError|ValueError|AttributeError|IndexError|NullPointerException|RuntimeException|UnhandledPromiseRejection|npm ERR!|ERR_[A-Z0-9_]+|TS\d{4}|ENOENT|EADDRINUSE|ECONNREFUSED)\b[:\s-]*(.*)/i
  );

  const errorType = errMatch ? errMatch[1] : 'Runtime Error';
  const errorMessage = (errMatch && errMatch[2] ? errMatch[2].trim() : '') ||
    lines.find((l) => /error|exception|failed|cannot|undefined/i.test(l)) ||
    lines[0] ||
    'Unknown error detected in screenshot';

  const fileMatch = rawText.match(/([\w./\\-]+\.(?:tsx?|jsx?|py|go|rs|java|cpp|c|cs|rb|php|json|ya?ml))(?:[:\s]+(?:line\s+)?(\d+))?/i);
  const pyFileMatch = rawText.match(/File\s+"([^"]+)",\s+line\s+(\d+)/i);

  const filePath = (pyFileMatch?.[1] || fileMatch?.[1] || 'src/index.ts').trim();
  const lineNumber = (pyFileMatch?.[2] || fileMatch?.[2] || '').trim();

  let language = 'TypeScript / JavaScript';
  if (/\.py\b|Traceback|ModuleNotFoundError|pip\s+install/i.test(rawText)) language = 'Python';
  else if (/\.rs\b|cargo\b|rustc/i.test(rawText)) language = 'Rust';
  else if (/\.go\b|panic:/i.test(rawText)) language = 'Go';
  else if (/\.java\b|NullPointerException/i.test(rawText)) language = 'Java';
  else if (/npm ERR!|ENOENT|EADDRINUSE/i.test(rawText)) language = 'Node.js / Shell';

  let rootCause = 'An unexpected runtime or compile-time condition triggered an unhandled exception.';
  let fixTitle = 'Guard against invalid state and handle error gracefully';
  let fixCode = '';
  let terminalCommand = '';

  if (/cannot read propert|undefined is not an object|reading '(\w+)'/i.test(rawText)) {
    const propMatch = rawText.match(/reading '([\w$]+)'|properties of (\w+)/i);
    const prop = propMatch?.[1] || 'map';
    rootCause = `Attempted to access .${prop} on an undefined or null value before data finished loading.`;
    fixTitle = 'Use optional chaining and a safe default fallback';
    fixCode = `// Safe guard before accessing .${prop}
const safeItems = Array.isArray(data?.items) ? data.items : [];
const result = safeItems.${prop === 'map' ? 'map((item) => item)' : prop};`;
  } else if (/modulenotfounderror:\s*no module named\s*['"]?([\w.-]+)['"]?/i.test(rawText)) {
    const pkg = rawText.match(/no module named\s*['"]?([\w.-]+)['"]?/i)?.[1] || 'package';
    rootCause = `Python cannot locate the ${pkg} module in the active environment.`;
    fixTitle = `Install missing Python package (${pkg})`;
    terminalCommand = `pip install ${pkg}`;
    fixCode = `python -m pip install ${pkg}`;
  } else if (/cannot find module\s*['"]([^'"]+)['"]/i.test(rawText)) {
    const mod = rawText.match(/cannot find module\s*['"]([^'"]+)['"]/i)?.[1] || 'missing-package';
    rootCause = `The module ${mod} could not be resolved.`;
    fixTitle = `Install missing npm package (${mod})`;
    terminalCommand = mod.startsWith('.') ? '' : `npm install ${mod}`;
    fixCode = mod.startsWith('.') ? `import target from '${mod}';` : `npm install ${mod}`;
  } else {
    fixCode = `try {
  if (!input) throw new Error('Missing required input');
} catch (error) {
  console.error('[${errorType}]', error);
}`;
  }

  return {
    kind: 'code_error',
    errorType,
    errorMessage: errorMessage.slice(0, 180),
    language,
    filePath,
    lineNumber,
    rootCause,
    fixTitle,
    fixCode,
    terminalCommand,
  };
}

export function extractReceipt(rawText: string): ReceiptData {
  const lines = cleanLines(rawText);
  const date = parseDateToISO(rawText);

  let currency = 'USD';
  if (/€|\bEUR\b/i.test(rawText)) currency = 'EUR';
  else if (/£|\bGBP\b/i.test(rawText)) currency = 'GBP';
  else if (/₹|\bINR\b|\bRs\.?/i.test(rawText)) currency = 'INR';

  const ignoreMerchant = /^(receipt|invoice|tax invoice|order|welcome|date|time|cashier|tel|phone|www\.|http|urgent)/i;
  const merchantLine =
    lines.find((l) => l.length >= 3 && l.length <= 50 && !ignoreMerchant.test(l) && !/^\d+([.,]\d+)?$/.test(l)) ||
    'Unknown Merchant';
  const merchant = merchantLine.replace(/[^a-zA-Z0-9\s&'.,-]/g, '').trim() || 'Unknown Merchant';

  const recNumMatch = rawText.match(/\b(?:receipt|invoice|order|ref|tx)\s*(?:#|no\.?|id|:|-)+\s*([A-Z0-9-]{3,20})\b/i);
  const receiptNumber = recNumMatch ? recNumMatch[1] : `REC-${Math.floor(1000 + Math.random() * 9000)}`;

  const payMatch = rawText.match(/\b(Visa|Mastercard|Amex|UPI|Debit|Credit|Cash)\b(?:\s*(?:\*{2,4}|••••|ending\s+in)?\s*(\d{4}))?/i);
  const paymentMethod = payMatch ? (payMatch[2] ? `${payMatch[1]} •••• ${payMatch[2]}` : payMatch[1]) : 'Card / UPI';

  const extractLabeledAmount = (labelPattern: string): number => {
    const inlineRegex = new RegExp(`(?:${labelPattern})\\s*[:\\-$€£₹\\s]{0,6}[$€£₹]?\\s*(\\d{1,6}(?:[.,]\\d{2}))`, 'i');
    for (const line of lines) {
      const m = line.match(inlineRegex);
      if (m) {
        return parseFloat(m[1].replace(',', '.'));
      }
    }
    return 0;
  };

  let subtotal = extractLabeledAmount('\\b(?:subtotal|sub-total|sub total|net)\\b');
  const tax = extractLabeledAmount('\\b(?:sales tax|tax|vat|gst|hst)\\b');
  const tip = extractLabeledAmount('\\b(?:tip|gratuity|service charge)\\b');
  let total = extractLabeledAmount('\\b(?:grand\\s*total|total\\s*due|amount\\s*due|amount\\s*paid|total)\\b');

  const items: ReceiptLineItem[] = [];
  const summaryWord = /\b(subtotal|sub-total|tax|vat|gst|tip|gratuity|total|amount|balance|change|visa|mastercard|discount|cash)\b/i;

  for (const line of lines) {
    if (summaryWord.test(line)) continue;
    const itemMatch = line.match(/^(?:(\d+)\s*[xX*]?\s+)?([A-Za-z][A-Za-z0-9\s&'.,/-]{1,42}?)\s+[$€£₹]?\s*(\d{1,5}[.,]\d{2})\s*$/);
    if (itemMatch) {
      const qty = itemMatch[1] ? parseInt(itemMatch[1], 10) : 1;
      const name = itemMatch[2].trim();
      const price = parseFloat(itemMatch[3].replace(',', '.'));
      if (name.length >= 2 && price > 0) {
        items.push({ name, qty, price });
      }
    }
  }

  if (subtotal === 0 && items.length > 0) {
    subtotal = Number(items.reduce((sum, it) => sum + it.price, 0).toFixed(2));
  }
  if (total === 0) {
    if (subtotal > 0) total = Number((subtotal + tax + tip).toFixed(2));
    else {
      const allMoney = (rawText.match(/\d{1,5}\.\d{2}/g) || []).map((v) => parseFloat(v));
      total = allMoney.length > 0 ? Math.max(...allMoney) : 0;
    }
  }
  if (subtotal === 0 && total > 0) {
    subtotal = Number(Math.max(0, total - tax - tip).toFixed(2));
  }

  const lower = rawText.toLowerCase();
  let category = 'General Expense';
  if (/\b(coffee|cafe|espresso|latte|bakery|restaurant|bistro|lunch|dinner|food)\b/.test(lower)) category = 'Meals & Dining';
  else if (/\b(aws|vercel|github|cloud|saas|software|subscription|hosting)\b/.test(lower)) category = 'Software & Cloud';
  else if (/\b(uber|lyft|taxi|airline|flight|hotel|train|metro|parking)\b/.test(lower)) category = 'Travel & Transit';

  return {
    kind: 'receipt',
    merchant,
    date,
    receiptNumber,
    category,
    currency,
    paymentMethod,
    subtotal,
    tax,
    tip,
    total,
    items,
  };
}

export function extractNote(rawText: string): NoteData {
  const lines = cleanLines(rawText);
  const title =
    lines[0]?.replace(/^(#|notes?:|title:|summary:|todo:?)\s*/i, '').slice(0, 90) || 'Captured Note';

  const checklist: NoteActionItem[] = [];
  const keyPoints: string[] = [];

  lines.slice(1).forEach((line, idx) => {
    const isTodo = /^(?:\[[ xX]?\]|[-*•●▪]|\d+[.)]|todo:|action:)/i.test(line);
    const cleaned = line.replace(/^(?:\[[ xX]?\]|[-*•●▪]|\d+[.)]|todo:|action:)\s*/i, '').trim();
    if (!cleaned) return;
    const checked = /^\[[xX]\]/.test(line);

    if (isTodo || /\b(must|should|need to|follow up|send|review|prepare|submit|create|fix)\b/i.test(cleaned)) {
      checklist.push({ id: `task-${idx}-${Date.now()}`, text: cleaned, done: checked });
    } else {
      keyPoints.push(cleaned);
    }
  });

  if (checklist.length === 0 && keyPoints.length > 0) {
    checklist.push({ id: `task-0-${Date.now()}`, text: keyPoints[0], done: false });
  }

  const tagMatches = rawText.match(/#[a-zA-Z0-9_-]+/g) || [];
  const tags = Array.from(new Set(tagMatches.map((t) => t.replace('#', '').toLowerCase())));
  if (tags.length === 0) tags.push('captured-note');

  const summarySource = keyPoints.length > 0 ? keyPoints : lines.slice(1);
  const summary = summarySource.slice(0, 2).join(' ') || lines[0] || 'Text extracted from screenshot.';

  return {
    kind: 'note',
    title,
    summary: summary.slice(0, 240),
    tags,
    keyPoints: keyPoints.slice(0, 6),
    checklist: checklist.slice(0, 8),
  };
}

export function extractByCategory(rawText: string, category: ScreenshotCategory): ExtractedData {
  switch (category) {
    case 'exam_event':
      return extractExamEvent(rawText);
    case 'code_error':
      return extractCodeError(rawText);
    case 'receipt':
      return extractReceipt(rawText);
    case 'note':
      return extractNote(rawText);
  }
}
