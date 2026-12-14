import React, { useRef, useState } from 'react';
import { Clipboard, FolderUp, Layers, ShieldCheck, Sparkles, UploadCloud } from 'lucide-react';
import { SAMPLE_SCENARIOS, type SampleScenario } from '../engine/sampleGenerator';

interface DropZoneProps {
  onFilesAdded: (files: File[], source: 'drop' | 'paste' | 'picker') => void;
  onLoadSample: (scenario: SampleScenario | 'all') => void;
  isBatchBusy: boolean;
}

export const DropZone: React.FC<DropZoneProps> = ({
  onFilesAdded,
  onLoadSample,
  isBatchBusy,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  const handleFiles = (fileList: FileList | null, source: 'drop' | 'picker') => {
    if (!fileList) return;
    const images = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (images.length > 0) {
      onFilesAdded(images, source);
    }
  };

  const handlePasteButtonClick = async () => {
    setPasteNotice(null);
    try {
      if (!navigator.clipboard || !navigator.clipboard.read) {
        setPasteNotice('Press Ctrl+V / Cmd+V anywhere on the page to paste a screenshot.');
        return;
      }
      const items = await navigator.clipboard.read();
      const imageFiles: File[] = [];
      let idx = 1;
      for (const item of items) {
        const imageType = item.types.find((t) => t.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          const ext = imageType.split('/')[1] || 'png';
          imageFiles.push(new File([blob], `clipboard-pic-${Date.now()}-${idx++}.${ext}`, { type: imageType }));
        }
      }
      if (imageFiles.length > 0) {
        onFilesAdded(imageFiles, 'paste');
      } else {
        setPasteNotice('No image found in clipboard. Copy a screenshot first or press Ctrl+V.');
      }
    } catch {
      setPasteNotice('Press Ctrl+V / Cmd+V anywhere on this page to paste from clipboard.');
    }
  };

  return (
    <section
      className={`dropzone ${isDragging ? 'dropzone--active' : ''}`}
      onDragEnter={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
        handleFiles(e.dataTransfer.files, 'drop');
      }}
      aria-label="Screenshot upload dropzone"
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={(e) => {
          handleFiles(e.target.files, 'picker');
          e.target.value = '';
        }}
      />

      <div className="dropzone__inner">
        <div className="dropzone__icon-ring">
          <UploadCloud size={28} />
        </div>

        <div className="dropzone__copy">
          <h2>
            Drop screenshots here, upload batch, or press <kbd>Ctrl</kbd>+<kbd>V</kbd>
          </h2>
          <p>
            <ShieldCheck size={14} style={{ verticalAlign: '-2px', marginRight: 5, color: '#34d399' }} />
            100% client-side with <strong>Privacy Shield</strong> redaction,{' '}
            <strong>Scam Shield</strong> payment checks &amp; <strong>WhatsApp Auto-Reply</strong>.
          </p>
        </div>

        <div className="dropzone__cta-row">
          <button type="button" className="btn btn--primary" onClick={() => inputRef.current?.click()}>
            <FolderUp size={16} />
            Upload Screenshots
          </button>

          <button type="button" className="btn btn--secondary" onClick={handlePasteButtonClick}>
            <Clipboard size={16} />
            Paste Clipboard
          </button>

          <button
            type="button"
            className="btn btn--accent"
            disabled={isBatchBusy}
            onClick={() => onLoadSample('all')}
          >
            <Layers size={16} />
            Try Batch (All 4 Demos)
          </button>
        </div>

        {pasteNotice && <div className="dropzone__notice">{pasteNotice}</div>}

        <div className="dropzone__samples">
          <span className="samples__label">
            <Sparkles size={13} /> Test scenario:
          </span>
          {SAMPLE_SCENARIOS.map((spec) => (
            <button
              key={spec.id}
              type="button"
              className="chip-btn"
              onClick={() => onLoadSample(spec.id)}
            >
              {spec.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
