import React from 'react';
import { Calendar, FileSpreadsheet, ShieldAlert, Trash2 } from 'lucide-react';
import type { ExamEventData, PicItem, ReceiptData, ScreenshotCategory } from '../types';
import { buildIcsContent, buildReceiptsCsv, triggerFileDownload } from '../engine/actions';

export type BatchFilter = ScreenshotCategory | 'all' | 'scam_alerts';

interface BatchToolbarProps {
  items: PicItem[];
  activeFilter: BatchFilter;
  onFilterChange: (filter: BatchFilter) => void;
  onClearAll: () => void;
}

export const BatchToolbar: React.FC<BatchToolbarProps> = ({
  items,
  activeFilter,
  onFilterChange,
  onClearAll,
}) => {
  if (items.length === 0) return null;

  const readyItems = items.filter((i) => i.status === 'ready');
  const scamAlertsCount = readyItems.filter(
    (i) => i.scamShield && i.scamShield.severity !== 'safe'
  ).length;
  const totalBlurred = readyItems.reduce(
    (sum, i) => sum + (i.privacyShield?.redactedCount || 0),
    0
  );

  const receipts = readyItems
    .map((i) => i.extracted)
    .filter((d): d is ReceiptData => d?.kind === 'receipt');

  const events = readyItems
    .map((i) => i.extracted)
    .filter((d): d is ExamEventData => d?.kind === 'exam_event');

  return (
    <section className="batch-toolbar" aria-label="Batch filters and bulk exports">
      <div className="batch-toolbar__row">
        <div className="filter-pills" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === 'all'}
            className={`filter-pill ${activeFilter === 'all' ? 'filter-pill--active' : ''}`}
            onClick={() => onFilterChange('all')}
          >
            All ({items.length})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === 'scam_alerts'}
            className={`filter-pill ${activeFilter === 'scam_alerts' ? 'filter-pill--active' : ''}`}
            onClick={() => onFilterChange('scam_alerts')}
          >
            <ShieldAlert size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
            Scam Alerts ({scamAlertsCount})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === 'receipt'}
            className={`filter-pill ${activeFilter === 'receipt' ? 'filter-pill--active' : ''}`}
            onClick={() => onFilterChange('receipt')}
          >
            Receipts ({items.filter((i) => i.classification?.category === 'receipt').length})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === 'exam_event'}
            className={`filter-pill ${activeFilter === 'exam_event' ? 'filter-pill--active' : ''}`}
            onClick={() => onFilterChange('exam_event')}
          >
            Exams / Events ({items.filter((i) => i.classification?.category === 'exam_event').length})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === 'code_error'}
            className={`filter-pill ${activeFilter === 'code_error' ? 'filter-pill--active' : ''}`}
            onClick={() => onFilterChange('code_error')}
          >
            Code Errors ({items.filter((i) => i.classification?.category === 'code_error').length})
          </button>
        </div>

        <div className="batch-actions">
          {totalBlurred > 0 && (
            <span className="shield-summary-badge">
              {totalBlurred} sensitive item{totalBlurred > 1 ? 's' : ''} blurred
            </span>
          )}

          {receipts.length > 0 && (
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() =>
                triggerFileDownload(
                  `picaction-expenses-${new Date().toISOString().slice(0, 10)}.csv`,
                  buildReceiptsCsv(receipts),
                  'text/csv'
                )
              }
            >
              <FileSpreadsheet size={15} />
              Export All Receipts CSV ({receipts.length})
            </button>
          )}

          {events.length > 0 && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() =>
                triggerFileDownload(
                  `picaction-events-${new Date().toISOString().slice(0, 10)}.ics`,
                  buildIcsContent(events),
                  'text/calendar'
                )
              }
            >
              <Calendar size={15} />
              Export .ics ({events.length})
            </button>
          )}

          <button type="button" className="btn btn--ghost btn--sm" onClick={onClearAll}>
            <Trash2 size={15} />
            Clear All
          </button>
        </div>
      </div>
    </section>
  );
};
