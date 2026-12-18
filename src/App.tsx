import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BadgeCheck, Check, Cookie, Copy, Cpu, ExternalLink, Eye, FileCheck2, Headphones, Lock, Mail, MessageCircle, Moon, Scale, Settings2, ShieldAlert, ShieldCheck, Snowflake, Sun, X, Zap } from 'lucide-react';
import type { ExtractedData, PicItem, ScreenshotCategory } from './types';
import { extractByCategory } from './engine/classifier';
import { processPicActionClientSide } from './engine/ocr';
import { generateSampleScreenshotFile, SAMPLE_SCENARIOS, type SampleScenario } from './engine/sampleGenerator';
import { buildWhatsAppReplies } from './engine/whatsappReply';
import { DropZone } from './components/DropZone';
import { BatchToolbar, type BatchFilter } from './components/BatchToolbar';
import { ActionCard } from './components/ActionCard';
import { WinterBackdrop } from './components/WinterBackdrop';

const STORAGE_FLAG = 'picaction_india_v1';

const IndiaFlagIcon: React.FC<{ size?: number }> = ({ size = 18 }) => {
  const height = Math.round((size * 2) / 3);
  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 24 16"
      aria-hidden="true"
      style={{ borderRadius: 2, flexShrink: 0, boxShadow: '0 0 0 1px rgba(255,255,255,0.2)' }}
    >
      <rect width="24" height="5.33" y="0" fill="#FF9933" />
      <rect width="24" height="5.34" y="5.33" fill="#FFFFFF" />
      <rect width="24" height="5.33" y="10.67" fill="#138808" />
      <circle cx="12" cy="8" r="2.1" fill="none" stroke="#000080" strokeWidth="0.7" />
      <circle cx="12" cy="8" r="0.5" fill="#000080" />
    </svg>
  );
};

export function App() {
  const [items, setItems] = useState<PicItem[]>([]);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('picaction_theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [privacyShieldEnabled, setPrivacyShieldEnabled] = useState(true);
  const [winterEnabled, setWinterEnabled] = useState(true);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('picaction_theme', theme);
  }, [theme]);
  const [activeFilter, setActiveFilter] = useState<BatchFilter>('all');
  const [previewModal, setPreviewModal] = useState<{ url: string; title: string } | null>(null);
  const [supportOpen, setSupportOpen] = useState(false);
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | null>(null);
  const [cookieConsent, setCookieConsent] = useState<{
    essential: boolean;
    preferences: boolean;
    analytics: boolean;
    status: 'accepted_all' | 'essential_only' | 'custom';
  } | null>(() => {
    try {
      const raw = localStorage.getItem('picaction_cookie_consent');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [cookieBannerOpen, setCookieBannerOpen] = useState<boolean>(() => {
    try {
      return !localStorage.getItem('picaction_cookie_consent');
    } catch {
      return true;
    }
  });
  const [cookieCustomizing, setCookieCustomizing] = useState(false);
  const [cookiePrefDraft, setCookiePrefDraft] = useState<boolean>(
    cookieConsent?.preferences ?? true
  );
  const [cookieAnalyticsDraft, setCookieAnalyticsDraft] = useState<boolean>(
    cookieConsent?.analytics ?? false
  );
  const [copiedEmail, setCopiedEmail] = useState(false);

  const saveCookieChoice = (
    status: 'accepted_all' | 'essential_only' | 'custom',
    preferences: boolean,
    analytics: boolean
  ) => {
    const next = { essential: true, preferences, analytics, status, updatedAt: Date.now() };
    setCookieConsent(next);
    setCookiePrefDraft(preferences);
    setCookieAnalyticsDraft(analytics);
    try {
      localStorage.setItem('picaction_cookie_consent', JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    setCookieBannerOpen(false);
    setCookieCustomizing(false);
  };
  const [pasteToast, setPasteToast] = useState<string | null>(null);

  const SUPPORT_WHATSAPP_WA = '916389088741';
  const SUPPORT_EMAIL = 'viraajyadav9026@gmail.com';

  const copySupportEmail = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = SUPPORT_EMAIL;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 1800);
  };

  const itemsRef = useRef<PicItem[]>(items);
  itemsRef.current = items;

  const privacyRef = useRef<boolean>(privacyShieldEnabled);
  privacyRef.current = privacyShieldEnabled;

  const processItem = useCallback(async (id: string, originalUrl: string) => {
    const updateItem = (patch: Partial<PicItem>) => {
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
    };

    try {
      updateItem({ status: 'privacy_scan', progress: 5, progressStage: 'Initializing local shields' });

      const result = await processPicActionClientSide(
        originalUrl,
        privacyRef.current,
        (progress, stage) => {
          updateItem({
            status: progress < 75 ? 'privacy_scan' : progress < 90 ? 'ocr' : 'analyzing',
            progress,
            progressStage: stage,
          });
        }
      );

      updateItem({
        status: 'ready',
        progress: 100,
        progressStage: 'Ready',
        rawText: result.rawText,
        safeText: result.safeText,
        ocrConfidence: result.ocrConfidence,
        redactedUrl: result.redactedUrl,
        privacyShield: result.privacyShield,
        scamShield: result.scamShield,
        classification: result.classification,
        extracted: result.extracted,
        whatsappBundle: result.whatsappBundle,
      });
    } catch (err) {
      updateItem({
        status: 'error',
        progress: 0,
        progressStage: 'Failed',
        errorMessage: err instanceof Error ? err.message : 'Client-side processing failed.',
      });
    }
  }, []);

  const enqueueFiles = useCallback(
    (files: File[], source: 'drop' | 'paste' | 'picker' | 'sample') => {
      const validImages = files.filter((f) => f.type.startsWith('image/'));
      if (validImages.length === 0) return;

      const newItems: PicItem[] = validImages.map((file, idx) => ({
        id: `pic-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        fileName: file.name || `screenshot-${Date.now()}.png`,
        fileSize: file.size,
        originalUrl: URL.createObjectURL(file),
        redactedUrl: null,
        source,
        createdAt: Date.now(),
        status: 'queued',
        progress: 0,
        progressStage: 'Queued in batch',
        rawText: '',
        safeText: '',
        ocrConfidence: 0,
        privacyShield: null,
        scamShield: null,
        classification: null,
        extracted: null,
        whatsappBundle: null,
      }));

      setItems((prev) => [...newItems, ...prev]);

      newItems.forEach((item) => {
        void processItem(item.id, item.originalUrl);
      });
    },
    [processItem]
  );

  // Global Ctrl+V / Cmd+V clipboard paste listener
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const clipboardItems = e.clipboardData?.items;
      if (!clipboardItems) return;

      const pastedImages: File[] = [];
      for (let i = 0; i < clipboardItems.length; i++) {
        const entry = clipboardItems[i];
        if (entry.type.startsWith('image/')) {
          const file = entry.getAsFile();
          if (file) {
            const ext = entry.type.split('/')[1] || 'png';
            pastedImages.push(new File([file], `pasted-pic-${Date.now()}.${ext}`, { type: entry.type }));
          }
        }
      }

      if (pastedImages.length > 0) {
        e.preventDefault();
        enqueueFiles(pastedImages, 'paste');
        setPasteToast(`Pasted ${pastedImages.length} screenshot${pastedImages.length > 1 ? 's' : ''}!`);
        setTimeout(() => setPasteToast(null), 2400);
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [enqueueFiles]);

  useEffect(() => {
    return () => {
      itemsRef.current.forEach((it) => URL.revokeObjectURL(it.originalUrl));
    };
  }, []);

  const handleLoadSample = async (scenario: SampleScenario | 'all') => {
    const targets: SampleScenario[] =
      scenario === 'all' ? SAMPLE_SCENARIOS.map((s) => s.id) : [scenario];
    const files = await Promise.all(targets.map((sc) => generateSampleScreenshotFile(sc)));
    enqueueFiles(files, 'sample');
  };

  const handleCategoryChange = (id: string, newCategory: ScreenshotCategory) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextExtracted = extractByCategory(item.safeText || item.rawText, newCategory);
        const nextWa = item.scamShield
          ? buildWhatsAppReplies(newCategory, item.safeText, nextExtracted, item.scamShield)
          : item.whatsappBundle;
        return {
          ...item,
          classification: {
            category: newCategory,
            confidence: 100,
            signals: ['Manual override'],
          },
          extracted: nextExtracted,
          whatsappBundle: nextWa,
        };
      })
    );
  };

  const handleUpdateExtracted = (id: string, updated: ExtractedData) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextWa =
          item.scamShield && item.classification
            ? buildWhatsAppReplies(item.classification.category, item.safeText, updated, item.scamShield)
            : item.whatsappBundle;
        return { ...item, extracted: updated, whatsappBundle: nextWa };
      })
    );
  };

  const handleRemove = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) URL.revokeObjectURL(target.originalUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  const handleClearAll = () => {
    items.forEach((i) => URL.revokeObjectURL(i.originalUrl));
    setItems([]);
    setActiveFilter('all');
  };

  const isBatchBusy = items.some(
    (i) => i.status === 'queued' || i.status === 'privacy_scan' || i.status === 'ocr' || i.status === 'analyzing'
  );

  const visibleItems = items.filter((item) => {
    if (activeFilter === 'all') return true;
    if (activeFilter === 'scam_alerts') {
      return Boolean(item.scamShield && item.scamShield.severity !== 'safe');
    }
    return item.classification?.category === activeFilter;
  });

  return (
    <div className="app-shell" data-brand={STORAGE_FLAG} data-theme={theme}>
      <WinterBackdrop enabled={winterEnabled} theme={theme} />
      <div className="tricolor-hairline" aria-hidden="true" />
      <header className="topbar">
        <a
          href="/"
          className="topbar__brand topbar__brand--link"
          title="Refresh PicAction AI"
          onClick={(e) => {
            e.preventDefault();
            window.location.reload();
          }}
        >
          <div className="brand-mark brand-mark--logo">
            <img src="/logo.jpg" alt="PicAction AI" className="brand-logo-img" />
          </div>
          <div>
            <div className="brand-title-row">
              <h1>PicAction AI</h1>
              <span className="verified-brand-pill" title="Verified Secure Client-Side Application">
                <BadgeCheck size={13} />
                Verified
              </span>
              <span className="india-pill">
                <IndiaFlagIcon size={15} />
                India
              </span>
            </div>
            <p className="topbar__subtitle">100% On-Device Screenshot Actions, Privacy &amp; UPI Scam Shield</p>
          </div>
        </a>

        <div className="topbar__right">
          <div className="theme-switcher" role="group" aria-label="Color Theme">
            <button
              type="button"
              className={`theme-switcher__btn ${theme === 'dark' ? 'theme-switcher__btn--active' : ''}`}
              onClick={() => setTheme('dark')}
              aria-pressed={theme === 'dark'}
              title="Switch to Dark (Black) Theme"
            >
              <Moon size={13} />
              <span>Dark</span>
            </button>
            <button
              type="button"
              className={`theme-switcher__btn ${theme === 'light' ? 'theme-switcher__btn--active' : ''}`}
              onClick={() => setTheme('light')}
              aria-pressed={theme === 'light'}
              title="Switch to Light (White) Theme"
            >
              <Sun size={13} />
              <span>Light</span>
            </button>
          </div>
          <button
            type="button"
            className={`winter-toggle-btn ${winterEnabled ? 'winter-toggle-btn--on' : ''}`}
            onClick={() => setWinterEnabled((v) => !v)}
            title="Toggle background snowfall animation"
          >
            <Snowflake size={14} />
            <span>Winter</span>
          </button>
          <button
            type="button"
            className="support-nav-btn"
            onClick={() => setSupportOpen(true)}
            title="Contact Team Support"
          >
            <Headphones size={14} />
            <span>Team Support</span>
          </button>
          <button
            type="button"
            className={`shield-toggle-btn ${privacyShieldEnabled ? 'shield-toggle-btn--on' : ''}`}
            onClick={() => setPrivacyShieldEnabled((v) => !v)}
            title="Automatically detect & blur account numbers, phone numbers, and passwords before processing"
          >
            <Lock size={14} />
            <span>Privacy Shield: {privacyShieldEnabled ? 'ON' : 'OFF'}</span>
          </button>
          <span className="local-badge">
            <ShieldCheck size={13} />
            Zero Uploads
          </span>
        </div>
      </header>

      <main className="main-container">
        <section className="hero-banner" aria-label="PicAction AI Overview">
          <div className="hero-banner__eyebrow">
            <IndiaFlagIcon size={16} />
            <span>Made in India • Built for UPI, GST Bills, Exams &amp; Dev Teams</span>
          </div>
          <h2 className="hero-banner__title">
            Turn Any Screenshot Into <span>1-Click Verified Actions</span>
          </h2>
          <p className="hero-banner__subtitle">
            Scan receipts, UPI payment alerts, exam notices, and code errors directly inside your browser — with automatic bank/phone blurring and zero server uploads.
          </p>

          <div className="trust-metrics-strip">
            <div className="metric-pill">
              <strong>0 Bytes</strong>
              <span>Uploaded to Cloud</span>
            </div>
            <div className="metric-pill">
              <strong>UPI + ₹</strong>
              <span>Scam &amp; Phishing Guard</span>
            </div>
            <div className="metric-pill">
              <strong>Auto-Blur</strong>
              <span>A/C, +91 &amp; Passwords</span>
            </div>
            <div className="metric-pill">
              <strong>1-Click</strong>
              <span>WhatsApp, CSV &amp; Calendar</span>
            </div>
          </div>
        </section>

        <DropZone
          onFilesAdded={enqueueFiles}
          onLoadSample={handleLoadSample}
          isBatchBusy={isBatchBusy}
        />

        <BatchToolbar
          items={items}
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
          onClearAll={handleClearAll}
        />

        {visibleItems.length > 0 ? (
          <section className="cards-list" aria-label="Processed screenshots">
            {visibleItems.map((item) => (
              <ActionCard
                key={item.id}
                item={item}
                onCategoryChange={handleCategoryChange}
                onUpdateExtracted={handleUpdateExtracted}
                onRemove={handleRemove}
                onRetry={(id) => {
                  const found = items.find((i) => i.id === id);
                  if (found) void processItem(id, found.originalUrl);
                }}
                onPreviewImage={(url, title) => setPreviewModal({ url, title })}
              />
            ))}
          </section>
        ) : items.length > 0 ? (
          <div className="empty-filter-state">No screenshots match this filter.</div>
        ) : (
          <section className="capabilities-grid" aria-label="PicAction AI Client-Side Shields">
            <div className="cap-card">
              <span className="cap-badge cap-badge--scam">
                <ShieldAlert size={13} /> Scam Shield
              </span>
              <h3>UPI, Invoice &amp; Phishing Guard</h3>
              <p>
                Pattern-matches suspicious refund/KYC UPI IDs, brand-lookalike links, coercion cues, and tampered invoice math locally.
              </p>
            </div>
            <div className="cap-card">
              <span className="cap-badge cap-badge--privacy">
                <Lock size={13} /> Privacy Shield
              </span>
              <h3>Auto-Blur Sensitive Data</h3>
              <p>
                Detects account/card numbers, phone numbers, and passwords on the canvas and blurs them before extracting actions.
              </p>
            </div>
            <div className="cap-card">
              <span className="cap-badge cap-badge--wa">
                <MessageCircle size={13} /> WhatsApp Auto-Reply
              </span>
              <h3>1-Click Ready-to-Send Replies</h3>
              <p>
                Generates payment confirmations, expense claims, safe scam declines, and reminders with one-click copy or WhatsApp launch.
              </p>
            </div>
          </section>
        )}
        <section className="trust-section" aria-label="Why customers trust PicAction AI">
          <div className="trust-section__header">
            <div className="trust-pill">
              <IndiaFlagIcon size={14} />
              <span>Trusted Indian Client-Side Security</span>
            </div>
            <h2>Why Customers Across India Trust PicAction AI</h2>
            <p>
              Engineered for privacy-first speed — whether checking a suspicious UPI/KYC link, logging ₹ GST receipts, or blurring bank details before sharing.
            </p>
          </div>

          <div className="trust-grid">
            <div className="trust-card">
              <div className="trust-card__icon">
                <Lock size={18} />
              </div>
              <h4>Zero Server Uploads</h4>
              <p>100% of OCR scanning, blurring, and classification happens inside your browser. Your images never leave your device.</p>
            </div>

            <div className="trust-card">
              <div className="trust-card__icon">
                <ShieldCheck size={18} />
              </div>
              <h4>Auto-Redacts Sensitive Data</h4>
              <p>Privacy Shield detects and blurs account numbers, phone numbers, and passwords before actions or replies are created.</p>
            </div>

            <div className="trust-card">
              <div className="trust-card__icon">
                <ShieldAlert size={18} />
              </div>
              <h4>Proactive Scam &amp; UPI Protection</h4>
              <p>Scam Shield flags suspicious refund/KYC UPI IDs, phishing links, urgency threats, and tampered bills before you pay.</p>
            </div>

            <div className="trust-card">
              <div className="trust-card__icon">
                <Cpu size={18} />
              </div>
              <h4>No External API Keys Needed</h4>
              <p>Runs reliably with zero subscriptions, zero API key setup, and no hidden cloud data retention.</p>
            </div>

            <div className="trust-card">
              <div className="trust-card__icon">
                <Zap size={18} />
              </div>
              <h4>Instant 1-Click Productivity</h4>
              <p>Turn batches of screenshots into Google Calendar invites, Expense CSVs, code fixes, and WhatsApp replies in seconds.</p>
            </div>

            <div className="trust-card">
              <div className="trust-card__icon">
                <Eye size={18} />
              </div>
              <h4>Full Transparency &amp; Control</h4>
              <p>Inspect masked OCR text, toggle original blur anytime, or edit any extracted detail before exporting.</p>
            </div>
          </div>
        </section>
      </main>

      {pasteToast && <div className="toast-banner">{pasteToast}</div>}

      {previewModal && (
        <div
          className="modal-backdrop"
          onClick={() => setPreviewModal(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Screenshot preview"
        >
          <div className="lightbox-panel" onClick={(e) => e.stopPropagation()}>
            <div className="lightbox-panel__top">
              <span>{previewModal.title}</span>
              <button type="button" className="icon-btn" onClick={() => setPreviewModal(null)}>
                <X size={18} />
              </button>
            </div>
            <img src={previewModal.url} alt={previewModal.title} className="lightbox-img" />
          </div>
        </div>
      )}

      <footer className="support-footer" aria-label="Team Support">
        <div className="support-footer__inner">
          <div className="support-footer__heading">
            <Headphones size={17} />
            <div>
              <strong>Team Support</strong>
              <span>Need help? Reach our support team directly on WhatsApp or Gmail.</span>
            </div>
          </div>

          <div className="support-footer__links">
            <a
              href={`https://wa.me/${SUPPORT_WHATSAPP_WA}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn--whatsapp btn--sm"
            >
              <MessageCircle size={15} />
              Chat on WhatsApp
              <ExternalLink size={12} />
            </a>

            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="btn btn--secondary btn--sm"
            >
              <Mail size={15} />
              Gmail: {SUPPORT_EMAIL}
            </a>
          </div>
        </div>

        <div className="legal-bar">
          <div className="legal-bar__links">
            <button
              type="button"
              className="legal-link-btn"
              onClick={() => setLegalModal('terms')}
            >
              <Scale size={13} />
              Terms &amp; Conditions
            </button>
            <span className="owner-credit__sep">•</span>
            <button
              type="button"
              className="legal-link-btn"
              onClick={() => setLegalModal('privacy')}
            >
              <FileCheck2 size={13} />
              Privacy Policy
            </button>
            <span className="owner-credit__sep">•</span>
            <button
              type="button"
              className="legal-link-btn"
              onClick={() => {
                setCookieCustomizing(false);
                setCookieBannerOpen(true);
              }}
            >
              <Cookie size={13} />
              Cookie Settings
            </button>
          </div>
          <p className="legal-bar__note">
            100% client-side processing — screenshots never leave your device. Verify payment recipients before transacting.
          </p>
        </div>

        <div className="owner-credit">
          <span className="owner-credit__made">
            <IndiaFlagIcon size={14} />
            Made in India
          </span>
          <span className="owner-credit__sep">•</span>
          <span>
            Owner: <strong>VIRAAJ YADAV</strong>
          </span>
        </div>

        <div className="copyright-verified-bar">
          <span className="copyright-text">© 2026 PicAction AI. All Rights Reserved.</span>
          <div className="verified-seals">
            <span className="verified-seal">
              <BadgeCheck size={14} />
              Verified Safe
            </span>
            <span className="verified-seal">
              <Lock size={13} />
              100% Client-Side Secure
            </span>
            <span className="verified-seal">
              <ShieldCheck size={14} />
              Zero Data Retention
            </span>
          </div>
        </div>
      </footer>

      {supportOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setSupportOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Team Support"
        >
          <div className="support-modal" onClick={(e) => e.stopPropagation()}>
            <div className="support-modal__header">
              <div className="support-modal__title">
                <Headphones size={18} />
                <h3>Team Support</h3>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSupportOpen(false)}
                aria-label="Close Team Support"
              >
                <X size={18} />
              </button>
            </div>

            <div className="support-modal__body">
              <p className="support-modal__desc">
                Have a question, bug report, or feedback about PicAction AI? Contact our support team directly:
              </p>

              <div className="support-contact-card">
                <div className="support-contact-card__info">
                  <span className="support-contact-label">WhatsApp Support</span>
                  <strong>Official Support Chat</strong>
                </div>
                <div className="support-contact-card__actions">
                  <a
                    href={`https://wa.me/${SUPPORT_WHATSAPP_WA}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn--whatsapp btn--xs"
                  >
                    <MessageCircle size={13} />
                    Chat on WhatsApp
                  </a>
                </div>
              </div>

              <div className="support-contact-card">
                <div className="support-contact-card__info">
                  <span className="support-contact-label">Gmail Support</span>
                  <strong>{SUPPORT_EMAIL}</strong>
                </div>
                <div className="support-contact-card__actions">
                  <button
                    type="button"
                    className="btn btn--ghost btn--xs"
                    onClick={copySupportEmail}
                  >
                    {copiedEmail ? <Check size={13} /> : <Copy size={13} />}
                    {copiedEmail ? 'Copied' : 'Copy'}
                  </button>
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="btn btn--primary btn--xs"
                  >
                    <Mail size={13} />
                    Email
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {legalModal && (
        <div
          className="modal-backdrop"
          onClick={() => setLegalModal(null)}
          role="dialog"
          aria-modal="true"
          aria-label={legalModal === 'terms' ? 'Terms and Conditions' : 'Privacy Policy'}
        >
          <div className="legal-modal" onClick={(e) => e.stopPropagation()}>
            <div className="support-modal__header">
              <div className="support-modal__title">
                {legalModal === 'terms' ? <Scale size={18} /> : <FileCheck2 size={18} />}
                <h3>{legalModal === 'terms' ? 'Terms & Conditions' : 'Privacy Policy'}</h3>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setLegalModal(null)}
                aria-label="Close legal dialog"
              >
                <X size={18} />
              </button>
            </div>

            <div className="legal-modal__tabs">
              <button
                type="button"
                className={`chip-btn ${legalModal === 'terms' ? 'chip-btn--active' : ''}`}
                onClick={() => setLegalModal('terms')}
              >
                Terms &amp; Conditions
              </button>
              <button
                type="button"
                className={`chip-btn ${legalModal === 'privacy' ? 'chip-btn--active' : ''}`}
                onClick={() => setLegalModal('privacy')}
              >
                Privacy Policy
              </button>
            </div>

            <div className="legal-modal__body">
              {legalModal === 'terms' ? (
                <>
                  <div className="legal-clause">
                    <h4>1. Local Client-Side Service</h4>
                    <p>
                      PicAction AI runs OCR extraction, Privacy Shield blurring, Scam Shield pattern checks, and action generation 100% locally inside your web browser.
                    </p>
                  </div>
                  <div className="legal-clause">
                    <h4>2. Advisory Security Shields</h4>
                    <p>
                      Scam Shield and Privacy Shield are assistive safety layers. You remain responsible for verifying UPI IDs, payment links, bank details, and extracted figures before completing any financial transaction.
                    </p>
                  </div>
                  <div className="legal-clause">
                    <h4>3. Acceptable Use</h4>
                    <p>
                      You may use PicAction AI for lawful personal, academic, and business productivity (expense CSVs, calendar events, code fixes, and WhatsApp message drafts). Unlawful surveillance, harassment, or impersonation is strictly prohibited.
                    </p>
                  </div>
                  <div className="legal-clause">
                    <h4>4. No Liability &amp; As-Is Output</h4>
                    <p>
                      OCR accuracy depends on image clarity. Extracted dates, amounts, code patches, and replies are provided &ldquo;as is&rdquo;; always review generated outputs before sending or exporting.
                    </p>
                  </div>
                  <div className="legal-clause">
                    <h4>5. Ownership &amp; Support</h4>
                    <p>
                      PicAction AI is owned by <strong>VIRAAJ YADAV</strong> (Made in India). For questions, reach Team Support via WhatsApp Chat or <strong>{SUPPORT_EMAIL}</strong>.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="legal-clause">
                    <h4>Zero Server Uploads</h4>
                    <p>
                      Screenshots uploaded, dragged, or pasted into PicAction AI are processed strictly in browser memory (URL.createObjectURL &amp; HTML5 Canvas). No images or OCR text are transmitted to external servers.
                    </p>
                  </div>
                  <div className="legal-clause">
                    <h4>Automatic Sensitive Data Redaction</h4>
                    <p>
                      When Privacy Shield is enabled, account numbers, card numbers, phone numbers, and passwords/secrets are blurred on-canvas and masked before generating actions or WhatsApp replies.
                    </p>
                  </div>
                  <div className="legal-clause">
                    <h4>No Tracking or Hidden Storage</h4>
                    <p>
                      PicAction AI requires no sign-up, no external API keys, and does not sell or retain your documents. Clearing or refreshing the page removes all in-memory items immediately.
                    </p>
                  </div>
                </>
              )}
            </div>

            <div className="legal-modal__footer">
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => setLegalModal(null)}
              >
                I Understand
              </button>
            </div>
          </div>
        </div>
      )}

      {cookieBannerOpen && (
        <aside
          className="cookie-banner"
          role="region"
          aria-label="Cookie Consent"
        >
          <div className="cookie-banner__main">
            <div className="cookie-banner__icon">
              <Cookie size={20} />
            </div>
            <div className="cookie-banner__copy">
              <strong>We Respect Your Privacy &amp; Cookie Choices</strong>
              <p>
                PicAction AI runs 100% locally in your browser. We use essential storage to keep your Dark/Light theme and Privacy Shield settings—never to track or upload your screenshots.{' '}
                <button
                  type="button"
                  className="cookie-inline-link"
                  onClick={() => setLegalModal('privacy')}
                >
                  Read Privacy Policy
                </button>
              </p>
            </div>
          </div>

          {cookieCustomizing && (
            <div className="cookie-customize-panel">
              <label className="cookie-option">
                <div>
                  <strong>Strictly Necessary Storage</strong>
                  <span>Required for core client-side OCR &amp; security shields.</span>
                </div>
                <input type="checkbox" checked disabled />
              </label>
              <label className="cookie-option">
                <div>
                  <strong>Theme &amp; UI Preferences</strong>
                  <span>Remembers your Dark/Light theme &amp; Winter animation choice.</span>
                </div>
                <input
                  type="checkbox"
                  checked={cookiePrefDraft}
                  onChange={(e) => setCookiePrefDraft(e.target.checked)}
                />
              </label>
              <label className="cookie-option">
                <div>
                  <strong>Local Performance Diagnostics</strong>
                  <span>Helps measure local OCR speed in browser memory only.</span>
                </div>
                <input
                  type="checkbox"
                  checked={cookieAnalyticsDraft}
                  onChange={(e) => setCookieAnalyticsDraft(e.target.checked)}
                />
              </label>
            </div>
          )}

          <div className="cookie-banner__actions">
            {cookieCustomizing ? (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => saveCookieChoice('custom', cookiePrefDraft, cookieAnalyticsDraft)}
              >
                <Check size={14} />
                Save Preferences
              </button>
            ) : (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setCookieCustomizing(true)}
              >
                <Settings2 size={14} />
                Customize
              </button>
            )}
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => saveCookieChoice('essential_only', false, false)}
            >
              Essential Only
            </button>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => saveCookieChoice('accepted_all', true, true)}
            >
              <Check size={14} />
              Accept All Cookies
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}

export default App;
