import type { CodeErrorData, ExamEventData, NoteData, ReceiptData } from '../types';

function padDateToken(dateIso: string, time24: string): string {
  const cleanDate = (dateIso || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
  const [hh = '09', mm = '00'] = (time24 || '09:00').split(':');
  return `${cleanDate}T${hh.padStart(2, '0')}${mm.padStart(2, '0')}00`;
}

export function buildGoogleCalendarUrl(event: ExamEventData): string {
  const start = padDateToken(event.date, event.startTime);
  let end = padDateToken(event.date, event.endTime);
  if (end <= start) {
    const [h, m] = event.startTime.split(':').map(Number);
    const nextH = String((h + 1) % 24).padStart(2, '0');
    end = padDateToken(event.date, `${nextH}:${String(m || 0).padStart(2, '0')}`);
  }

  const detailsParts = [
    event.organizer ? `Organizer/Course: ${event.organizer}` : '',
    event.description,
    'Created with PicAction AI (100% Client-Side)',
  ].filter(Boolean);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title || 'Scheduled Event',
    dates: `${start}/${end}`,
    details: detailsParts.join('\n\n'),
    location: event.location || '',
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(val: string): string {
  return (val || '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildIcsContent(events: ExamEventData[]): string {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const vevents = events
    .map((ev, idx) => {
      const start = padDateToken(ev.date, ev.startTime);
      const end = padDateToken(ev.date, ev.endTime);
      return [
        'BEGIN:VEVENT',
        `UID:picaction-${Date.now()}-${idx}@picaction.local`,
        `DTSTAMP:${nowStamp}`,
        `DTSTART:${start}`,
        `DTEND:${end}`,
        `SUMMARY:${escapeIcsText(ev.title)}`,
        `LOCATION:${escapeIcsText(ev.location)}`,
        `DESCRIPTION:${escapeIcsText(ev.description)}`,
        'END:VEVENT',
      ].join('\r\n');
    })
    .join('\r\n');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PicAction AI//Screenshot Calendar Export//EN',
    'CALSCALE:GREGORIAN',
    vevents,
    'END:VCALENDAR',
  ].join('\r\n');
}

function csvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildReceiptsCsv(receipts: ReceiptData[]): string {
  const headers = [
    'Date',
    'Merchant',
    'Category',
    'Receipt #',
    'Payment Method',
    'Currency',
    'Subtotal',
    'Tax',
    'Tip',
    'Total',
    'Line Items',
  ];

  const rows = receipts.map((r) => {
    const lineSummary =
      r.items.length > 0
        ? r.items.map((it) => `${it.qty}x ${it.name} (${it.price.toFixed(2)})`).join('; ')
        : '—';
    return [
      r.date,
      r.merchant,
      r.category,
      r.receiptNumber,
      r.paymentMethod,
      r.currency,
      r.subtotal.toFixed(2),
      r.tax.toFixed(2),
      r.tip.toFixed(2),
      r.total.toFixed(2),
      lineSummary,
    ]
      .map(csvCell)
      .join(',');
  });

  return [headers.map(csvCell).join(','), ...rows].join('\r\n');
}

export function buildNoteMarkdown(note: NoteData): string {
  const lines: string[] = [`# ${note.title}`, ''];
  if (note.tags.length > 0) lines.push(`Tags: ${note.tags.map((t) => `#${t}`).join(' ')}`, '');
  if (note.summary) lines.push('## Summary', note.summary, '');
  if (note.checklist.length > 0) {
    lines.push('## Action Items');
    note.checklist.forEach((item) => lines.push(`- [${item.done ? 'x' : ' '}] ${item.text}`));
    lines.push('');
  }
  return lines.join('\n');
}

export function buildCodeIssueReport(err: CodeErrorData): string {
  return [
    `### ${err.errorType}: ${err.errorMessage}`,
    `- **Language:** ${err.language}`,
    `- **Location:** \`${err.filePath}${err.lineNumber ? `:${err.lineNumber}` : ''}\``,
    `- **Root Cause:** ${err.rootCause}`,
    '',
    `#### Suggested Fix (${err.fixTitle})`,
    '```',
    err.fixCode,
    '```',
  ].join('\n');
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
