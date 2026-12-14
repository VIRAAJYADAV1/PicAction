import type {
  ExtractedData,
  ScamShieldReport,
  ScreenshotCategory,
  WhatsAppReplyBundle,
  WhatsAppReplyOption,
} from '../types';

export function buildWhatsAppReplies(
  _category: ScreenshotCategory,
  safeText: string,
  extracted: ExtractedData,
  scamShield: ScamShieldReport
): WhatsAppReplyBundle {
  const options: WhatsAppReplyOption[] = [];

  if (scamShield.severity === 'high_risk') {
    const flagged = scamShield.findings.map((f) => f.matchedToken).slice(0, 2).join(', ');
    options.push({
      tone: 'safe_decline',
      label: 'Scam Alert / Safe Decline',
      message: `Hi, I received this payment/verification request, but my check flagged suspicious details${flagged ? ` (${flagged})` : ''}. I will not be clicking external links or approving any collect request — please verify through official channels.`,
    });
  }

  if (extracted.kind === 'receipt') {
    const amt = `${extracted.currency} ${extracted.total.toFixed(2)}`;
    const refPart = extracted.receiptNumber ? ` (Ref: ${extracted.receiptNumber})` : '';

    options.push({
      tone: 'confirmation',
      label: 'Payment Confirmation',
      message: `Hi! Payment of ${amt} to ${extracted.merchant}${refPart} on ${extracted.date} is confirmed. Let me know once settled on your end!`,
    });

    options.push({
      tone: 'reimbursement',
      label: 'Expense Claim',
      message: `Sharing receipt details for reimbursement: ${extracted.merchant} on ${extracted.date} — Total ${amt} (${extracted.category})${refPart}.`,
    });

    options.push({
      tone: 'split_bill',
      label: 'Split Bill',
      message: `Hey! Just logged our ${extracted.merchant} bill (${amt} on ${extracted.date}). Split amount is ${extracted.currency} ${(extracted.total / 2).toFixed(2)} each — let me know when you send yours!`,
    });

    return {
      recommendedTone: scamShield.severity === 'high_risk' ? 'safe_decline' : 'confirmation',
      options,
    };
  }

  if (extracted.kind === 'exam_event') {
    options.push({
      tone: 'reminder',
      label: 'Event Reminder',
      message: `Heads up! "${extracted.title}" is scheduled for ${extracted.date} from ${extracted.startTime} to ${extracted.endTime} at ${extracted.location}.`,
    });
    options.push({
      tone: 'confirmation',
      label: 'RSVP / Confirm',
      message: `Confirming I've added "${extracted.title}" (${extracted.date}, ${extracted.startTime}) to my calendar. See you there!`,
    });

    return {
      recommendedTone: scamShield.severity === 'high_risk' ? 'safe_decline' : 'reminder',
      options,
    };
  }

  if (extracted.kind === 'code_error') {
    options.push({
      tone: 'dev_update',
      label: 'Dev Bug Update',
      message: `Hey team, ran into "${extracted.errorType}" at ${extracted.filePath}${extracted.lineNumber ? `:${extracted.lineNumber}` : ''}. Root cause: ${extracted.rootCause} — applying fix now.`,
    });

    return {
      recommendedTone: scamShield.severity === 'high_risk' ? 'safe_decline' : 'dev_update',
      options,
    };
  }

  // Note fallback (uses Privacy-Shielded safeText summary)
  const noteData = extracted;
  const tasksPreview =
    noteData.checklist.length > 0
      ? `\nAction items:\n${noteData.checklist.slice(0, 3).map((t) => `• ${t.text}`).join('\n')}`
      : '';

  options.push({
    tone: 'confirmation',
    label: 'Action Summary',
    message: `*${noteData.title}*\n${noteData.summary || safeText.slice(0, 120)}${tasksPreview}`,
  });

  return {
    recommendedTone: scamShield.severity === 'high_risk' ? 'safe_decline' : 'confirmation',
    options,
  };
}

export function buildWhatsAppShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
