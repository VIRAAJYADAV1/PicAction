export type SampleScenario = 'scam_payment' | 'receipt' | 'exam_event' | 'code_error';

export const SAMPLE_SCENARIOS: Array<{ id: SampleScenario; label: string; fileName: string }> = [
  { id: 'scam_payment', label: 'Scam UPI Alert', fileName: 'suspicious-kyc-refund-upi.png' },
  { id: 'receipt', label: 'Receipt + Card/Phone', fileName: 'blue-bottle-receipt-private.png' },
  { id: 'exam_event', label: 'Exam + Phone', fileName: 'cs301-exam-notice.png' },
  { id: 'code_error', label: 'Code Error + Secret', fileName: 'vite-error-with-secret.png' },
];

function drawLines(
  ctx: CanvasRenderingContext2D,
  lines: Array<{ text: string; font: string; color: string; y: number; x?: number }>
) {
  for (const l of lines) {
    ctx.font = l.font;
    ctx.fillStyle = l.color;
    ctx.fillText(l.text, l.x ?? 48, l.y);
  }
}

export async function generateSampleScreenshotFile(scenario: SampleScenario): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 560;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  if (scenario === 'scam_payment') {
    ctx.fillStyle = '#fff5f5';
    ctx.fillRect(0, 0, 960, 560);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 960, 82);

    drawLines(ctx, [
      { text: 'URGENT KYC UPDATE - REFUND INVOICE #INV-909', font: 'bold 25px sans-serif', color: '#ffffff', y: 50 },
      { text: 'Your account will be suspended within 2 hours!', font: 'bold 26px sans-serif', color: '#991b1b', y: 140 },
      { text: 'Verify at: http://paytm-kyc-verify.xyz/claim', font: '600 22px monospace', color: '#1e293b', y: 195 },
      { text: 'Send fee or enter UPI PIN to receive refund:', font: '22px sans-serif', color: '#334155', y: 245 },
      { text: 'UPI ID: refund.care@ybl', font: 'bold 24px monospace', color: '#b91c1c', y: 292 },
      { text: 'Phone: +91 98765 43210', font: '22px monospace', color: '#0f172a', y: 345 },
      { text: 'Account: 918273645501', font: '22px monospace', color: '#0f172a', y: 388 },
      { text: 'Subtotal $100.00   Tax $10.00   Total $499.00', font: 'bold 22px monospace', color: '#7f1d1d', y: 452 },
    ]);
  } else if (scenario === 'receipt') {
    ctx.fillStyle = '#fafafa';
    ctx.fillRect(0, 0, 960, 560);
    ctx.strokeStyle = '#d4d4d8';
    ctx.lineWidth = 3;
    ctx.strokeRect(150, 22, 660, 516);

    drawLines(ctx, [
      { text: 'BLUE BOTTLE COFFEE', font: 'bold 30px monospace', color: '#111827', y: 74, x: 200 },
      { text: 'Receipt #BB-4821   Date: 2026-12-14', font: '20px monospace', color: '#374151', y: 118, x: 200 },
      { text: 'Phone: (415) 890-4412', font: '19px monospace', color: '#1e293b', y: 156, x: 200 },
      { text: 'Card: 4532 8910 2234 5678', font: '19px monospace', color: '#1e293b', y: 190, x: 200 },
      { text: '2x Pour Over Coffee               $11.50', font: '21px monospace', color: '#111827', y: 245, x: 200 },
      { text: '1x Almond Croissant                $5.25', font: '21px monospace', color: '#111827', y: 285, x: 200 },
      { text: '1x Matcha Latte                    $6.50', font: '21px monospace', color: '#111827', y: 325, x: 200 },
      { text: 'Subtotal                          $23.25', font: '21px monospace', color: '#1f2937', y: 382, x: 200 },
      { text: 'Sales Tax                          $2.09', font: '21px monospace', color: '#1f2937', y: 418, x: 200 },
      { text: 'Tip                                $3.50', font: '21px monospace', color: '#1f2937', y: 454, x: 200 },
      { text: 'TOTAL                             $28.84', font: 'bold 24px monospace', color: '#059669', y: 500, x: 200 },
    ]);
  } else if (scenario === 'exam_event') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 960, 560);
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, 960, 86);

    drawLines(ctx, [
      { text: 'UNIVERSITY EXAM NOTICE - FALL SEMESTER', font: 'bold 26px sans-serif', color: '#ffffff', y: 52 },
      { text: 'CS301 Algorithms Final Exam', font: 'bold 34px sans-serif', color: '#0f172a', y: 148 },
      { text: 'Date: December 18, 2026', font: '600 24px sans-serif', color: '#1e293b', y: 215 },
      { text: 'Time: 09:30 AM - 11:30 AM', font: '600 24px sans-serif', color: '#1e293b', y: 262 },
      { text: 'Location: Room 402, Turing Hall', font: '600 24px sans-serif', color: '#1e293b', y: 309 },
      { text: 'Instructor: Prof. Alan Vance', font: '500 22px sans-serif', color: '#334155', y: 356 },
      { text: 'Phone: +1 555-391-8840', font: '600 22px monospace', color: '#0f172a', y: 412 },
    ]);
  } else {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 960, 560);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 960, 54);

    drawLines(ctx, [
      { text: 'TERMINAL - npm run dev', font: '600 20px monospace', color: '#94a3b8', y: 34, x: 36 },
      { text: 'Uncaught TypeError: Cannot read properties of undefined', font: 'bold 23px monospace', color: '#f87171', y: 120, x: 36 },
      { text: "(reading 'map')", font: 'bold 23px monospace', color: '#f87171', y: 158, x: 36 },
      { text: 'at UserDashboard (src/components/UserDashboard.tsx:42:18)', font: '20px monospace', color: '#e2e8f0', y: 222, x: 52 },
      { text: 'Password: SuperSecret99!', font: '20px monospace', color: '#fbbf24', y: 292, x: 36 },
      { text: 'Build failed with exit code 1', font: 'bold 20px monospace', color: '#f87171', y: 362, x: 36 },
    ]);
  }

  const spec = SAMPLE_SCENARIOS.find((s) => s.id === scenario)!;
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to encode sample PNG'));
        return;
      }
      resolve(new File([blob], spec.fileName, { type: 'image/png' }));
    }, 'image/png');
  });
}
