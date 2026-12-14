import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Lock,
  Maximize2,
  MessageCircle,
  Receipt,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  StickyNote,
  Trash2,
} from 'lucide-react';
import type {
  CodeErrorData,
  ExamEventData,
  ExtractedData,
  NoteData,
  PicItem,
  ReceiptData,
  ScreenshotCategory,
} from '../types';
import {
  buildCodeIssueReport,
  buildGoogleCalendarUrl,
  buildIcsContent,
  buildNoteMarkdown,
  buildReceiptsCsv,
  triggerFileDownload,
} from '../engine/actions';
import { buildWhatsAppShareUrl } from '../engine/whatsappReply';

interface ActionCardProps {
  item: PicItem;
  onCategoryChange: (id: string, newCategory: ScreenshotCategory) => void;
  onUpdateExtracted: (id: string, updated: ExtractedData) => void;
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
  onPreviewImage: (url: string, title: string) => void;
}

const CATEGORY_META: Record<
  ScreenshotCategory,
  { label: string; icon: React.ReactNode; badgeClass: string }
> = {
  exam_event: { label: 'Exam / Event', icon: <Calendar size={14} />, badgeClass: 'badge--event' },
  code_error: { label: 'Code Error', icon: <Code2 size={14} />, badgeClass: 'badge--code' },
  receipt: { label: 'Receipt / Payment', icon: <Receipt size={14} />, badgeClass: 'badge--receipt' },
  note: { label: 'Action Note', icon: <StickyNote size={14} />, badgeClass: 'badge--note' },
};

export const ActionCard: React.FC<ActionCardProps> = ({
  item,
  onCategoryChange,
  onUpdateExtracted,
  onRemove,
  onRetry,
  onPreviewImage,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showRawText, setShowRawText] = useState(false);
  const [revealOriginalImage, setRevealOriginalImage] = useState(false);

  // WhatsApp draft state synced when bundle loads
  const [selectedTone, setSelectedTone] = useState<string>('confirmation');
  const [waDraft, setWaDraft] = useState<string>('');

  useEffect(() => {
    if (item.whatsappBundle && item.whatsappBundle.options.length > 0) {
      const preferred =
        item.whatsappBundle.options.find((o) => o.tone === item.whatsappBundle?.recommendedTone) ||
        item.whatsappBundle.options[0];
      setSelectedTone(preferred.tone);
      setWaDraft(preferred.message);
    }
  }, [item.whatsappBundle]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
  };

  const activeCategory: ScreenshotCategory = item.classification?.category || 'note';
  const meta = CATEGORY_META[activeCategory];

  const hasBlurredImage = Boolean(item.redactedUrl);
  const displayImageUrl =
    hasBlurredImage && !revealOriginalImage ? item.redactedUrl! : item.originalUrl;

  return (
    <article
      className="snap-card"
      data-category={activeCategory}
      data-status={item.status}
      data-scam={item.scamShield?.severity || 'pending'}
    >
      {/* Left Thumbnail & Privacy Shield Preview */}
      <div className="snap-card__media">
        <button
          type="button"
          className="thumb-btn"
          onClick={() => onPreviewImage(displayImageUrl, item.fileName)}
          title="Click to inspect full image"
        >
          <img src={displayImageUrl} alt={item.fileName} className="thumb-img" />
          {hasBlurredImage && !revealOriginalImage && (
            <span className="thumb-shield-tag">
              <Lock size={11} /> Blurred
            </span>
          )}
          <span className="thumb-zoom">
            <Maximize2 size={14} />
          </span>
        </button>

        {hasBlurredImage && (
          <button
            type="button"
            className="btn btn--ghost btn--xs"
            onClick={() => setRevealOriginalImage((v) => !v)}
          >
            {revealOriginalImage ? <EyeOff size={13} /> : <Eye size={13} />}
            {revealOriginalImage ? 'Re-Apply Blur' : 'Reveal Original'}
          </button>
        )}

        <div className="media-meta">
          <span className="file-name" title={item.fileName}>
            {item.fileName}
          </span>
          <span className="file-source">
            {item.source.toUpperCase()} • {Math.max(1, Math.round(item.fileSize / 1024))} KB
          </span>
        </div>
      </div>

      {/* Right Column */}
      <div className="snap-card__body">
        <header className="snap-card__header">
          <div className="snap-card__badges">
            <span className={`category-badge ${meta.badgeClass}`}>
              {meta.icon}
              {meta.label}
            </span>

            {item.privacyShield?.enabled && (
              <span
                className={`shield-pill ${
                  item.privacyShield.redactedCount > 0 ? 'shield-pill--active' : ''
                }`}
              >
                <Lock size={12} />
                {item.privacyShield.redactedCount > 0
                  ? `Privacy Shield: ${item.privacyShield.redactedCount} masked`
                  : 'Privacy Shield: Clean'}
              </span>
            )}

            {item.status === 'ready' && (
              <span className="engine-pill">Local OCR {item.ocrConfidence}%</span>
            )}
          </div>

          <div className="snap-card__controls">
            {item.status === 'ready' && (
              <select
                aria-label="Change detected category"
                className="category-select"
                value={activeCategory}
                onChange={(e) => onCategoryChange(item.id, e.target.value as ScreenshotCategory)}
              >
                <option value="exam_event">Exam / Event</option>
                <option value="code_error">Code Error</option>
                <option value="receipt">Receipt / Payment</option>
                <option value="note">Action Note</option>
              </select>
            )}

            <button type="button" className="icon-btn" title="Re-scan" onClick={() => onRetry(item.id)}>
              <RefreshCw size={15} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn--danger"
              title="Remove"
              onClick={() => onRemove(item.id)}
            >
              <Trash2 size={15} />
            </button>
          </div>
        </header>

        {/* Progress / Error */}
        {(item.status === 'queued' ||
          item.status === 'privacy_scan' ||
          item.status === 'ocr' ||
          item.status === 'analyzing') && (
          <div className="progress-panel">
            <div className="progress-panel__top">
              <span>{item.progressStage}</span>
              <span>{item.progress}%</span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${item.progress}%` }} />
            </div>
          </div>
        )}

        {item.status === 'error' && (
          <div className="error-banner">
            <p>{item.errorMessage || 'Failed to scan screenshot.'}</p>
            <button type="button" className="btn btn--sm btn--secondary" onClick={() => onRetry(item.id)}>
              Retry
            </button>
          </div>
        )}

        {item.status === 'ready' && (
          <>
            {/* PRIVACY SHIELD BREAKDOWN */}
            {item.privacyShield && item.privacyShield.redactedCount > 0 && (
              <div className="privacy-banner">
                <div className="privacy-banner__title">
                  <Lock size={14} />
                  <span>
                    Privacy Shield automatically blurred sensitive fields before action processing:
                  </span>
                </div>
                <div className="privacy-tags">
                  {item.privacyShield.countsByKind.account_number > 0 && (
                    <span className="privacy-tag">
                      {item.privacyShield.countsByKind.account_number} Account / Card No.
                    </span>
                  )}
                  {item.privacyShield.countsByKind.phone_number > 0 && (
                    <span className="privacy-tag">
                      {item.privacyShield.countsByKind.phone_number} Phone Number
                    </span>
                  )}
                  {item.privacyShield.countsByKind.password_secret > 0 && (
                    <span className="privacy-tag">
                      {item.privacyShield.countsByKind.password_secret} Password / Secret
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* SCAM SHIELD PANEL */}
            {item.scamShield && (
              <div className={`scam-panel scam-panel--${item.scamShield.severity}`}>
                <div className="scam-panel__header">
                  <div className="scam-panel__title">
                    {item.scamShield.severity === 'high_risk' ? (
                      <ShieldAlert size={17} />
                    ) : item.scamShield.severity === 'caution' ? (
                      <AlertTriangle size={17} />
                    ) : (
                      <ShieldCheck size={17} />
                    )}
                    <strong>
                      Scam Shield:{' '}
                      {item.scamShield.severity === 'high_risk'
                        ? `HIGH RISK ALERT (${item.scamShield.riskScore}/100)`
                        : item.scamShield.severity === 'caution'
                        ? `Caution (${item.scamShield.riskScore}/100)`
                        : 'Verified Safe (0/100)'}
                    </strong>
                  </div>

                  {item.scamShield.findings.length > 0 && (
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      onClick={() =>
                        copyText(
                          'scam-warn',
                          `PicAction Scam Shield Alert (${item.scamShield!.riskScore}/100):\n` +
                            item.scamShield!.findings
                              .map((f) => `- ${f.title}: ${f.matchedToken}`)
                              .join('\n')
                        )
                      }
                    >
                      {copiedKey === 'scam-warn' ? <Check size={12} /> : <Copy size={12} />}
                      {copiedKey === 'scam-warn' ? 'Copied!' : 'Copy Alert'}
                    </button>
                  )}
                </div>

                <p className="scam-panel__summary">{item.scamShield.summary}</p>

                {item.scamShield.findings.length > 0 && (
                  <ul className="scam-findings">
                    {item.scamShield.findings.map((finding, idx) => (
                      <li key={idx}>
                        <strong>{finding.title}:</strong> {finding.detail}{' '}
                        <code>{finding.matchedToken}</code>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* PRIMARY 1-CLICK ACTION SECTION */}
            {item.extracted?.kind === 'exam_event' && (
              <ExamEventSection
                data={item.extracted}
                copiedKey={copiedKey}
                onCopy={copyText}
                onChange={(updated) => onUpdateExtracted(item.id, updated)}
              />
            )}

            {item.extracted?.kind === 'code_error' && (
              <CodeErrorSection
                data={item.extracted}
                copiedKey={copiedKey}
                onCopy={copyText}
                onChange={(updated) => onUpdateExtracted(item.id, updated)}
              />
            )}

            {item.extracted?.kind === 'receipt' && (
              <ReceiptSection
                data={item.extracted}
                copiedKey={copiedKey}
                onCopy={copyText}
                onChange={(updated) => onUpdateExtracted(item.id, updated)}
              />
            )}

            {item.extracted?.kind === 'note' && (
              <NoteSection
                data={item.extracted}
                copiedKey={copiedKey}
                onCopy={copyText}
                onChange={(updated) => onUpdateExtracted(item.id, updated)}
              />
            )}

            {/* WHATSAPP AUTO-REPLY GENERATOR */}
            {item.whatsappBundle && (
              <div className="wa-panel">
                <div className="wa-panel__header">
                  <div className="wa-panel__title">
                    <MessageCircle size={15} />
                    <span>WhatsApp Auto-Reply Generator</span>
                  </div>
                  <div className="wa-tone-chips">
                    {item.whatsappBundle.options.map((opt) => (
                      <button
                        key={opt.tone}
                        type="button"
                        className={`chip-btn ${selectedTone === opt.tone ? 'chip-btn--active' : ''}`}
                        onClick={() => {
                          setSelectedTone(opt.tone);
                          setWaDraft(opt.message);
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  className="wa-textarea"
                  aria-label="WhatsApp Auto-Reply message"
                  rows={3}
                  value={waDraft}
                  onChange={(e) => setWaDraft(e.target.value)}
                />

                <div className="wa-panel__actions">
                  <button
                    type="button"
                    className="btn btn--whatsapp btn--sm"
                    onClick={() => copyText('wa-reply', waDraft)}
                  >
                    {copiedKey === 'wa-reply' ? <Check size={14} /> : <Copy size={14} />}
                    {copiedKey === 'wa-reply' ? 'Copied WhatsApp Reply!' : 'Copy WhatsApp Reply'}
                  </button>

                  <a
                    href={buildWhatsAppShareUrl(waDraft)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn--secondary btn--sm"
                  >
                    <MessageCircle size={14} />
                    Send on WhatsApp
                    <ExternalLink size={12} />
                  </a>
                </div>
              </div>
            )}

            <footer className="snap-card__footer">
              <span className="footer-note">
                Processed locally in browser • Privacy-Shielded text used for actions &amp; replies
              </span>
              <button
                type="button"
                className="text-toggle-btn"
                onClick={() => setShowRawText((v) => !v)}
              >
                {showRawText ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                {showRawText ? 'Hide Extracted Text' : 'Inspect Masked Text'}
              </button>
            </footer>

            {showRawText && (
              <pre className="raw-ocr-box">{item.safeText || '(No text extracted)'}</pre>
            )}
          </>
        )}
      </div>
    </article>
  );
};

// ============================================================================
// SUB-SECTIONS FOR 1-CLICK ACTIONS
// ============================================================================

const ExamEventSection: React.FC<{
  data: ExamEventData;
  copiedKey: string | null;
  onCopy: (key: string, text: string) => void;
  onChange: (updated: ExamEventData) => void;
}> = ({ data, copiedKey, onCopy, onChange }) => (
  <div className="action-section">
    <div className="field-grid field-grid--2">
      <label className="field field--full">
        <span>Event / Exam Title</span>
        <input type="text" value={data.title} onChange={(e) => onChange({ ...data, title: e.target.value })} />
      </label>
      <label className="field">
        <span>Date</span>
        <input type="date" value={data.date} onChange={(e) => onChange({ ...data, date: e.target.value })} />
      </label>
      <div className="field-row">
        <label className="field">
          <span>Start</span>
          <input type="time" value={data.startTime} onChange={(e) => onChange({ ...data, startTime: e.target.value })} />
        </label>
        <label className="field">
          <span>End</span>
          <input type="time" value={data.endTime} onChange={(e) => onChange({ ...data, endTime: e.target.value })} />
        </label>
      </div>
      <label className="field field--full">
        <span>Location</span>
        <input type="text" value={data.location} onChange={(e) => onChange({ ...data, location: e.target.value })} />
      </label>
    </div>

    <div className="action-bar">
      <a href={buildGoogleCalendarUrl(data)} target="_blank" rel="noopener noreferrer" className="btn btn--primary btn--sm">
        <Calendar size={15} />
        Add to Google Calendar
        <ExternalLink size={13} />
      </a>
      <button
        type="button"
        className="btn btn--secondary btn--sm"
        onClick={() => triggerFileDownload('event.ics', buildIcsContent([data]), 'text/calendar')}
      >
        <Download size={15} />
        Download .ics
      </button>
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        onClick={() => onCopy('ev', `${data.title} — ${data.date} ${data.startTime}-${data.endTime} @ ${data.location}`)}
      >
        {copiedKey === 'ev' ? <Check size={14} /> : <Copy size={14} />}
        {copiedKey === 'ev' ? 'Copied!' : 'Copy Details'}
      </button>
    </div>
  </div>
);

const CodeErrorSection: React.FC<{
  data: CodeErrorData;
  copiedKey: string | null;
  onCopy: (key: string, text: string) => void;
  onChange: (updated: CodeErrorData) => void;
}> = ({ data, copiedKey, onCopy, onChange }) => (
  <div className="action-section">
    <div className="error-summary-box">
      <div className="error-summary-box__top">
        <span className="error-type-tag">{data.errorType}</span>
        <span className="error-lang-tag">{data.language}</span>
        <span className="error-path-tag">
          {data.filePath}
          {data.lineNumber ? `:${data.lineNumber}` : ''}
        </span>
      </div>
      <p className="error-msg-text">{data.errorMessage}</p>
      <p className="error-cause-text">
        <strong>Root Cause:</strong> {data.rootCause}
      </p>
    </div>

    <div className="code-fix-panel">
      <div className="code-fix-panel__header">
        <span>{data.fixTitle}</span>
        <button type="button" className="btn btn--primary btn--xs" onClick={() => onCopy('fix', data.fixCode)}>
          {copiedKey === 'fix' ? <Check size={13} /> : <Copy size={13} />}
          {copiedKey === 'fix' ? 'Copied Fix!' : 'Copy Fix'}
        </button>
      </div>
      <textarea
        className="code-fix-editor"
        rows={Math.min(7, Math.max(3, data.fixCode.split('\n').length))}
        value={data.fixCode}
        onChange={(e) => onChange({ ...data, fixCode: e.target.value })}
        spellCheck={false}
      />
    </div>

    <div className="action-bar">
      <button type="button" className="btn btn--secondary btn--sm" onClick={() => onCopy('bug-md', buildCodeIssueReport(data))}>
        {copiedKey === 'bug-md' ? <Check size={14} /> : <FileText size={14} />}
        {copiedKey === 'bug-md' ? 'Copied Report!' : 'Copy Debug Report'}
      </button>
    </div>
  </div>
);

const ReceiptSection: React.FC<{
  data: ReceiptData;
  copiedKey: string | null;
  onCopy: (key: string, text: string) => void;
  onChange: (updated: ReceiptData) => void;
}> = ({ data, copiedKey, onCopy, onChange }) => {
  const csv = buildReceiptsCsv([data]);
  return (
    <div className="action-section">
      <div className="field-grid field-grid--3">
        <label className="field">
          <span>Merchant</span>
          <input type="text" value={data.merchant} onChange={(e) => onChange({ ...data, merchant: e.target.value })} />
        </label>
        <label className="field">
          <span>Date</span>
          <input type="date" value={data.date} onChange={(e) => onChange({ ...data, date: e.target.value })} />
        </label>
        <label className="field">
          <span>Total ({data.currency})</span>
          <input
            type="number"
            step="0.01"
            className="input--bold"
            value={data.total}
            onChange={(e) => onChange({ ...data, total: parseFloat(e.target.value) || 0 })}
          />
        </label>
      </div>

      <div className="action-bar">
        <button
          type="button"
          className="btn btn--primary btn--sm"
          onClick={() => triggerFileDownload(`expense-${data.date}.csv`, csv, 'text/csv')}
        >
          <FileSpreadsheet size={15} />
          Download Expense CSV
        </button>
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => onCopy('csv', csv)}>
          {copiedKey === 'csv' ? <Check size={14} /> : <Copy size={14} />}
          {copiedKey === 'csv' ? 'Copied CSV!' : 'Copy CSV Row'}
        </button>
      </div>
    </div>
  );
};

const NoteSection: React.FC<{
  data: NoteData;
  copiedKey: string | null;
  onCopy: (key: string, text: string) => void;
  onChange: (updated: NoteData) => void;
}> = ({ data, copiedKey, onCopy, onChange }) => {
  const md = buildNoteMarkdown(data);
  return (
    <div className="action-section">
      <label className="field">
        <span>Note Title</span>
        <input type="text" value={data.title} onChange={(e) => onChange({ ...data, title: e.target.value })} />
      </label>
      {data.checklist.length > 0 && (
        <div className="note-checklist">
          {data.checklist.map((task) => (
            <label key={task.id} className={`todo-row ${task.done ? 'todo-row--done' : ''}`}>
              <input
                type="checkbox"
                checked={task.done}
                onChange={() =>
                  onChange({
                    ...data,
                    checklist: data.checklist.map((c) => (c.id === task.id ? { ...c, done: !c.done } : c)),
                  })
                }
              />
              <span>{task.text}</span>
            </label>
          ))}
        </div>
      )}
      <div className="action-bar">
        <button type="button" className="btn btn--primary btn--sm" onClick={() => onCopy('md', md)}>
          {copiedKey === 'md' ? <Check size={14} /> : <Copy size={14} />}
          {copiedKey === 'md' ? 'Copied Markdown!' : 'Copy Markdown'}
        </button>
        <button
          type="button"
          className="btn btn--secondary btn--sm"
          onClick={() => triggerFileDownload('note.md', md, 'text/markdown')}
        >
          <Download size={14} />
          Download .md
        </button>
      </div>
    </div>
  );
};
