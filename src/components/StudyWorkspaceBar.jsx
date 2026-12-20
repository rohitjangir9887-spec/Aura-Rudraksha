import React, { useState } from "react";
import {
  GraduationCap,
  Search,
  ListChecks,
  Layers,
  BookOpen,
  Calculator,
  Image as ImageIcon,
  FileDown,
  X,
  ExternalLink,
  CheckCircle2,
  Printer,
  Globe
} from "lucide-react";
import { printStudyHtmlInIframe } from "../lib/studyPdfExport";
import "./StudyWorkspaceBar.css";

const STUDY_TOOLS = [
  {
    id: "research",
    label: "Research",
    icon: Search,
    promptPrefix: "इस विषय पर गहरी रिसर्च करके verified points, examples और diagram/photo सहित पूरा समझाओ: "
  },
  {
    id: "quiz",
    label: "Quiz MCQ",
    icon: ListChecks,
    promptPrefix: "इस विषय पर 5 से 10 exam-level MCQ questions (options A-D + Answer Key व explanation) बनाओ: "
  },
  {
    id: "flashcards",
    label: "Flashcards",
    icon: Layers,
    promptPrefix: "इस विषय के concise Q/A Flashcards बनाओ ताकि जल्दी याद हो सके: "
  },
  {
    id: "notes",
    label: "Notes",
    icon: BookOpen,
    promptPrefix: "इस विषय के structured exam-ready revision notes (headings, bullets, formulas, table) बनाओ: "
  },
  {
    id: "math",
    label: "Math Solve",
    icon: Calculator,
    promptPrefix: "इस प्रश्न को step-by-step पूरा solve करो और final answer highlight करो: "
  },
  {
    id: "photo",
    label: "Photo",
    icon: ImageIcon,
    promptPrefix: "मुझे इस विषय की clear educational photo / diagram दिखाओ और समझाओ: "
  }
];

export function StudyWorkspaceBar({
  onSelectToolPrompt,
  onExportFullPdf,
  onExitStudy,
  hasStudyContent = false,
  compact = false
}) {
  return (
    <div
      className={`aura-study-bar ${compact ? "is-compact" : ""}`}
      role="region"
      aria-label="Study with Aura Workspace"
    >
      <div className="aura-study-bar-head">
        <div className="aura-study-bar-brand">
          <span className="aura-study-bar-icon" aria-hidden="true">
            <GraduationCap size={14} strokeWidth={2.2} />
          </span>
          <div className="aura-study-bar-meta">
            <strong>Study with Aura</strong>
            <span>Free Research · Multi-Model · Diagrams · PDF</span>
          </div>
        </div>

        <div className="aura-study-bar-actions">
          <button
            type="button"
            onClick={onExportFullPdf}
            disabled={!hasStudyContent}
            className="aura-study-pdf-btn"
            title="Export full Study session as PDF"
          >
            <FileDown size={12} strokeWidth={2.2} />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={onExitStudy}
            className="aura-study-exit-btn"
            title="Return to Quick AI"
            aria-label="Exit Study Mode"
          >
            <X size={13} strokeWidth={2.2} />
            {!compact && <span>Exit</span>}
          </button>
        </div>
      </div>

      <div className="aura-study-tools-row" role="group" aria-label="100% Free Study Tools">
        {STUDY_TOOLS.map((tool) => {
          const Icon = tool.icon;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => onSelectToolPrompt?.(tool)}
              className="aura-study-tool-chip"
            >
              <Icon size={12} strokeWidth={2.1} aria-hidden="true" />
              <span>{tool.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function StudySourcesStrip({ studyMeta, onDownloadPdf, showPdfButton = true }) {
  const sources = Array.isArray(studyMeta?.sources) ? studyMeta.sources : [];
  const modelsUsedCount = Number(studyMeta?.modelsUsedCount || 0);
  const synthesized = Boolean(studyMeta?.synthesized);

  if (!sources.length && !modelsUsedCount && !showPdfButton) return null;

  return (
    <div className="aura-study-sources-strip">
      <div className="aura-study-sources-top">
        {modelsUsedCount >= 2 ? (
          <span className="aura-study-verified-pill">
            <CheckCircle2 size={11} strokeWidth={2.3} />
            <span>{synthesized ? `${modelsUsedCount}-Model Researched Answer` : `${modelsUsedCount}-Model Checked`}</span>
          </span>
        ) : (
          <span className="aura-study-verified-pill is-single">
            <Globe size={11} strokeWidth={2.1} />
            <span>Study Research Verified</span>
          </span>
        )}

        {showPdfButton && typeof onDownloadPdf === "function" && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDownloadPdf();
            }}
            className="aura-study-msg-pdf-btn"
            title="Download / Save this answer as PDF"
          >
            <FileDown size={11} strokeWidth={2.2} />
            <span>Save PDF</span>
          </button>
        )}
      </div>

      {sources.length > 0 && (
        <div className="aura-study-sources-list">
          {sources.slice(0, 5).map((src, i) => (
            <a
              key={`${src.url}-${i}`}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="aura-study-source-pill"
              title={src.snippet || src.title}
            >
              <span>{src.title}</span>
              <ExternalLink size={10} strokeWidth={2.2} />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

export function StudyPdfPreviewModal({ pdfPreview, onClose }) {
  const [printing, setPrinting] = useState(false);
  if (!pdfPreview || !pdfPreview.html) return null;

  const handlePrint = () => {
    setPrinting(true);
    printStudyHtmlInIframe(pdfPreview.html);
    setTimeout(() => setPrinting(false), 1200);
  };

  return (
    <div
      className="aura-study-pdf-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Study PDF Preview"
      onClick={onClose}
    >
      <div className="aura-study-pdf-modal" onClick={(e) => e.stopPropagation()}>
        <div className="aura-study-pdf-modal-head">
          <div className="min-w-0">
            <h3>📄 Study PDF Ready</h3>
            <p className="truncate">{pdfPreview.title || "Study with Aura Notes"} — Hindi, English & Diagrams crisp A4 format</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              disabled={printing}
              className="aura-study-pdf-print-btn"
            >
              <Printer size={13} strokeWidth={2.2} />
              <span>{printing ? "Opening..." : "Save / Print PDF"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="aura-study-pdf-close-btn"
              aria-label="Close PDF Preview"
            >
              <X size={15} strokeWidth={2.2} />
            </button>
          </div>
        </div>
        <div className="aura-study-pdf-frame-wrap">
          <iframe
            title="Study with Aura PDF Preview"
            srcDoc={pdfPreview.html}
            sandbox=""
            className="aura-study-pdf-iframe"
          />
        </div>
      </div>
    </div>
  );
}
