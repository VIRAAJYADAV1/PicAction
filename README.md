# PicAction AI

100% client-side, zero-API-key web app that turns uploaded, dragged, or pasted screenshots into 1-click verified actions.

## Key Features
- **Privacy Shield**: Automatically detects and blurs sensitive data (account/card numbers, phone numbers, and passwords/secrets) directly on an HTML5 `<canvas>` before processing actions or replies.
- **Scam Shield**: Client-side pattern-matching engine that flags suspicious UPI IDs, phishing links, urgency/coercion threats, and invoice arithmetic mismatches.
- **WhatsApp Auto-Reply Generator**: Generates ready-to-send payment confirmations, expense claims, safe scam declines, event reminders, and bug updates with 1-click Copy or `wa.me` launch.
- **1-Click Action Items & Batch Queue**:
  - **Exam / Event**: Google Calendar link & `.ics` download
  - **Code Error**: Root-cause summary & copyable code fix
  - **Receipt / Bill**: Single & batch downloadable Expense CSV
  - **Action Note**: Interactive checklist & Markdown export
- **Winter Glassmorphic UI**: Pure black (`#000000`) background with frosted-glass green surfaces and animated Aurora + 6-arm crystalline snowfall (`WinterBackdrop`).

## Run Locally
```bash
npm install
npm run dev
```

## Build & Test
```bash
npm test
npm run build
```
