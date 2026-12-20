import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

function containsNonLatinScript(text = "") {
  return /[\u0900-\u097F\u0980-\u09FF\u0A00-\u0A7F\u0B80-\u0BFF\u0C00-\u0C7F\u0600-\u06FF]/.test(String(text || ""));
}

function escapeHtml(raw = "") {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeHttpsHref(raw = "") {
  try {
    const u = new URL(String(raw || "").trim());
    return u.protocol === "https:" ? u.toString() : "";
  } catch (_) {
    return "";
  }
}

export function cleanStudyPdfFilename(title = "Study-with-Aura-Notes") {
  const clean = String(title || "Study-with-Aura-Notes")
    .replace(/[^\p{L}\p{N}\s-]+/gu, " ")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60);
  return `${clean || "Study-with-Aura-Notes"}.pdf`;
}

function stripInlineMarkdown(str = "") {
  return String(str || "")
    .replace(/!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)/gi, "$1")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi, "$1 ($2)")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

function renderInlineSafeHtml(text = "") {
  let out = escapeHtml(text);
  // Markdown images (strictly https://)
  out = out.replace(/!\[([^\]]*)\]\((https:\/\/[^\s)&"]+)\)/gi, (_, alt, url) => {
    const safeUrl = safeHttpsHref(url.replace(/&amp;/g, "&"));
    if (!safeUrl) return "";
    return `<figure class="study-img"><img src="${escapeHtml(safeUrl)}" alt="${alt}" /><figcaption>${alt}</figcaption></figure>`;
  });
  // Markdown links (strictly https://; strip unsafe protocols like javascript:)
  out = out.replace(/\[([^\]]+)\]\((https:\/\/[^\s)&"]+)\)/gi, (_, label, url) => {
    const safeUrl = safeHttpsHref(url.replace(/&amp;/g, "&"));
    if (!safeUrl) return label;
    return `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });
  out = out.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  // Bold & inline code
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  return out;
}

/**
 * Converts safe Markdown notes into clean printable HTML (ZERO raw HTML passthrough, strictly escaped).
 */
export function buildPrintableStudyHtml({ title = "Study with Aura Notes", sections = [], sources = [] } = {}) {
  const dateStr = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

  const renderMarkdownBlock = (mdText = "") => {
    const lines = String(mdText || "").split(/\r?\n/);
    const htmlParts = [];
    let listBuffer = [];
    let tableBuffer = [];
    let codeBuffer = [];
    let inCode = false;

    const flushList = () => {
      if (!listBuffer.length) return;
      htmlParts.push(`<ul>${listBuffer.map((item) => `<li>${renderInlineSafeHtml(item)}</li>`).join("")}</ul>`);
      listBuffer = [];
    };

    const flushTable = () => {
      if (tableBuffer.length < 2) {
        tableBuffer.forEach((l) => htmlParts.push(`<p>${renderInlineSafeHtml(l)}</p>`));
        tableBuffer = [];
        return;
      }
      const rows = tableBuffer
        .filter((l) => !/^\|?[\s:-]+\|[\s|:-]+\|?$/.test(l))
        .map((l) => l.replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
      if (rows.length > 0) {
        const head = rows[0].map((c) => `<th>${renderInlineSafeHtml(c)}</th>`).join("");
        const body = rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${renderInlineSafeHtml(c)}</td>`).join("")}</tr>`).join("");
        htmlParts.push(`<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`);
      }
      tableBuffer = [];
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (line.startsWith("```")) {
        flushList();
        flushTable();
        if (inCode) {
          htmlParts.push(`<pre><code>${escapeHtml(codeBuffer.join("\n"))}</code></pre>`);
          codeBuffer = [];
          inCode = false;
        } else {
          inCode = true;
        }
        continue;
      }
      if (inCode) {
        codeBuffer.push(rawLine);
        continue;
      }
      if (!line) {
        flushList();
        flushTable();
        continue;
      }
      if (line.includes("|") && line.split("|").length >= 3) {
        flushList();
        tableBuffer.push(line);
        continue;
      } else {
        flushTable();
      }
      if (/^#{1,3}\s+/.test(line)) {
        flushList();
        const level = Math.min(3, Math.max(1, (line.match(/^#+/)?.[0].length || 2)));
        htmlParts.push(`<h${level + 1}>${renderInlineSafeHtml(line.replace(/^#{1,3}\s+/, ""))}</h${level + 1}>`);
        continue;
      }
      if (/^[-*•+]\s+|^\d+[.)]\s+/.test(line)) {
        listBuffer.push(line.replace(/^[-*•+\d.)]\s+/, ""));
        continue;
      }
      flushList();
      if (/^---+$/.test(line)) {
        htmlParts.push(`<hr />`);
      } else {
        htmlParts.push(`<p>${renderInlineSafeHtml(line)}</p>`);
      }
    }
    flushList();
    flushTable();
    if (inCode && codeBuffer.length) {
      htmlParts.push(`<pre><code>${escapeHtml(codeBuffer.join("\n"))}</code></pre>`);
    }
    return htmlParts.join("\n");
  };

  const sectionsHtml = (Array.isArray(sections) ? sections : [])
    .filter((s) => s && (s.question || s.answer))
    .map((sec) => `
      <section class="study-section">
        ${sec.question ? `<div class="study-q"><strong>Question:</strong> ${escapeHtml(sec.question)}</div>` : ""}
        <div class="study-a">${renderMarkdownBlock(sec.answer || "")}</div>
      </section>
    `).join("\n");

  const sourcesHtml = Array.isArray(sources) && sources.length > 0
    ? `
      <section class="study-sources">
        <h3>Verified Research Sources</h3>
        <ul>
          ${sources
            .map((src) => {
              const safeUrl = safeHttpsHref(src?.url || "");
              if (!safeUrl) return "";
              return `<li><a href="${escapeHtml(safeUrl)}">${escapeHtml(src.title || safeUrl)}</a></li>`;
            })
            .filter(Boolean)
            .join("")}
        </ul>
      </section>
    `
    : "";

  return `<!DOCTYPE html>
<html lang="hi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4; margin: 16mm 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Noto Sans Devanagari", "Nirmala UI", "Mangal", "Segoe UI", system-ui, sans-serif;
      color: #2b170d;
      background: #ffffff;
      margin: 0;
      padding: 18px 22px;
      line-height: 1.62;
      font-size: 13px;
    }
    .study-header {
      border-bottom: 2px solid #c99a45;
      padding-bottom: 10px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
    }
    .study-brand { font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: #a54d2b; font-weight: 700; }
    .study-header h1 { margin: 2px 0 0; font-size: 20px; color: #2b170d; line-height: 1.25; }
    .study-date { font-size: 11px; color: #6f5243; white-space: nowrap; }
    .study-section { margin-bottom: 18px; page-break-inside: auto; }
    .study-q {
      background: #fff8f0;
      border-left: 4px solid #a54d2b;
      padding: 8px 12px;
      border-radius: 6px;
      margin-bottom: 10px;
      font-size: 13px;
    }
    h2, h3, h4 { color: #6e2008; margin: 12px 0 6px; page-break-after: avoid; }
    p { margin: 0 0 8px; }
    ul { margin: 4px 0 10px 18px; padding: 0; }
    li { margin-bottom: 4px; }
    pre {
      background: #f8f3ec;
      border: 1px solid #e7d5be;
      border-radius: 6px;
      padding: 10px;
      overflow-x: auto;
      font-size: 11.5px;
      page-break-inside: avoid;
    }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 12px; page-break-inside: avoid; }
    th, td { border: 1px solid #d9c2a6; padding: 6px 8px; text-align: left; }
    th { background: #faefe0; color: #5c1c0a; }
    .study-img { margin: 10px 0; text-align: center; page-break-inside: avoid; }
    .study-img img { max-width: 85%; max-height: 280px; border-radius: 8px; border: 1px solid #e7d5be; }
    .study-img figcaption { font-size: 11px; color: #6f5243; margin-top: 4px; }
    .study-sources {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px solid #e7d5be;
      font-size: 11.5px;
    }
    a { color: #8c2b10; text-decoration: none; }
    .study-footer {
      margin-top: 18px;
      padding-top: 8px;
      border-top: 1px dashed #d9c2a6;
      font-size: 10.5px;
      color: #6f5243;
      text-align: center;
    }
    @media print {
      body { padding: 0; }
      a { color: #2b170d; }
    }
  </style>
</head>
<body>
  <header class="study-header">
    <div>
      <div class="study-brand">Study with Aura · Research Notes</div>
      <h1>${escapeHtml(title)}</h1>
    </div>
    <div class="study-date">${escapeHtml(dateStr)}</div>
  </header>
  <main>
    ${sectionsHtml}
    ${sourcesHtml}
  </main>
  <footer class="study-footer">
    Generated by Study with Aura · Free Research & Revision PDF
  </footer>
</body>
</html>`;
}

/**
 * Direct binary PDF export via jsPDF for pure English / ASCII text notes (zero popup needed).
 */
export function downloadEnglishStudyPdf({ title = "Study with Aura Notes", sections = [], sources = [] } = {}) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const maxWidth = pageWidth - margin * 2;
  let y = 18;

  const ensureSpace = (needed = 10) => {
    if (y + needed > pageHeight - 16) {
      doc.addPage();
      y = 18;
    }
  };

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(165, 77, 43);
  doc.text("STUDY WITH AURA  |  RESEARCH NOTES", margin, y);
  y += 6;

  doc.setFontSize(16);
  doc.setTextColor(43, 23, 13);
  const titleLines = doc.splitTextToSize(stripInlineMarkdown(title), maxWidth);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 7 + 2;

  doc.setDrawColor(201, 154, 69);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageWidth - margin, y);
  y += 7;

  for (const sec of sections) {
    if (sec?.question) {
      ensureSpace(14);
      doc.setFillColor(255, 248, 240);
      const qLines = doc.splitTextToSize(`Q: ${stripInlineMarkdown(sec.question)}`, maxWidth - 6);
      const boxH = qLines.length * 5 + 5;
      doc.rect(margin, y - 3.5, maxWidth, boxH, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(110, 32, 8);
      doc.text(qLines, margin + 3, y + 0.5);
      y += boxH + 3;
    }

    const lines = String(sec?.answer || "").split(/\r?\n/);
    let tableRows = [];
    const flushTable = () => {
      if (tableRows.length >= 2) {
        const cleanRows = tableRows
          .filter((l) => !/^\|?[\s:-]+\|[\s|:-]+\|?$/.test(l))
          .map((l) => l.replace(/^\||\|$/g, "").split("|").map((c) => stripInlineMarkdown(c)));
        if (cleanRows.length > 0) {
          ensureSpace(20);
          autoTable(doc, {
            startY: y,
            margin: { left: margin, right: margin },
            head: [cleanRows[0]],
            body: cleanRows.slice(1),
            styles: { fontSize: 9, cellPadding: 2.5, textColor: [43, 23, 13] },
            headStyles: { fillColor: [165, 77, 43], textColor: 255 }
          });
          y = (doc.lastAutoTable?.finalY || y + 10) + 6;
        }
      }
      tableRows = [];
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (line.includes("|") && line.split("|").length >= 3) {
        tableRows.push(line);
        continue;
      } else {
        flushTable();
      }
      if (!line) {
        y += 2.5;
        continue;
      }
      if (/^#{1,3}\s+/.test(line)) {
        ensureSpace(10);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        doc.setTextColor(140, 43, 16);
        const hLines = doc.splitTextToSize(stripInlineMarkdown(line.replace(/^#{1,3}\s+/, "")), maxWidth);
        doc.text(hLines, margin, y);
        y += hLines.length * 5.8 + 2;
        continue;
      }
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(43, 23, 13);
      const isBullet = /^[-*•+]\s+|^\d+[.)]\s+/.test(line);
      const textVal = isBullet ? `• ${stripInlineMarkdown(line.replace(/^[-*•+\d.)]\s+/, ""))}` : stripInlineMarkdown(line);
      const wrapped = doc.splitTextToSize(textVal, maxWidth - (isBullet ? 3 : 0));
      ensureSpace(wrapped.length * 4.8 + 2);
      doc.text(wrapped, margin + (isBullet ? 3 : 0), y);
      y += wrapped.length * 4.8 + 1.2;
    }
    flushTable();
    y += 4;
  }

  if (Array.isArray(sources) && sources.length > 0) {
    ensureSpace(16);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(140, 43, 16);
    doc.text("Verified Research Sources", margin, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(90, 62, 48);
    sources.forEach((src) => {
      const url = safeHttpsHref(src?.url || "");
      if (!url) return;
      const lines = doc.splitTextToSize(`• ${src.title || url} — ${url}`, maxWidth);
      ensureSpace(lines.length * 4 + 1);
      doc.text(lines, margin, y);
      y += lines.length * 4 + 0.5;
    });
  }

  doc.save(cleanStudyPdfFilename(title));
}

/**
 * Smart PDF exporter:
 * - Pure English/ASCII without embedded images -> instant direct `.pdf` download via jsPDF
 * - Hindi/Devanagari/non-Latin OR embedded images -> returns `{ mode: "print_modal", html, title }`
 *   so the UI opens an in-page crystal-clear A4 preview with Print / Save as PDF (zero broken fonts, zero popup block!)
 */
export function exportStudyNotesToPdf({ title = "Study with Aura Notes", sections = [], sources = [] } = {}) {
  const combinedText = sections.map((s) => `${s?.question || ""}\n${s?.answer || ""}`).join("\n");
  const hasImages = /!\[[^\]]*\]\(https:\/\//i.test(combinedText);
  const needsUnicodePrint = containsNonLatinScript(title) || containsNonLatinScript(combinedText) || hasImages;

  if (!needsUnicodePrint) {
    downloadEnglishStudyPdf({ title, sections, sources });
    return { mode: "downloaded", filename: cleanStudyPdfFilename(title) };
  }

  const html = buildPrintableStudyHtml({ title, sections, sources });
  return { mode: "print_modal", html, title, filename: cleanStudyPdfFilename(title) };
}

export function printStudyHtmlInIframe(html = "") {
  if (typeof document === "undefined" || !html) return false;
  const existing = document.getElementById("aura-study-pdf-print-frame");
  if (existing) existing.remove();

  const iframe = document.createElement("iframe");
  iframe.id = "aura-study-pdf-print-frame";
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.visibility = "hidden";
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) return false;
  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (_) {}
    setTimeout(() => iframe.remove(), 4000);
  }, 450);
  return true;
}
