import { jsPDF } from 'jspdf';
import DOMPurify from 'dompurify';
import { PDF_FONT_FAMILY, applyPdfFonts, loadPdfFonts } from './pdfFonts';

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 18;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const TOP = MARGIN + 21;
const BOTTOM = PAGE_HEIGHT - MARGIN - 8;
const PT_TO_MM = 0.3528;
const HTML_START = /^<(p|h[1-6]|ul|ol|blockquote)\b/i;

const COLORS = {
  ink: [36, 31, 26],
  body: [68, 64, 60],
  muted: [125, 116, 106],
  line: [231, 225, 216],
  quoteBar: [215, 197, 179],
  logoInk: [250, 248, 244],
};

const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="#241F1A"/><g transform="translate(6 6) scale(0.5)" fill="none" stroke="#FAF8F4" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"/></g></svg>`;

let logoPromise;

const getLogoDataUrl = () => {
  if (logoPromise !== undefined) return logoPromise;
  logoPromise = new Promise((resolve) => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const context = canvas.getContext('2d');
      if (!context) {
        resolve(null);
        return;
      }
      const image = new Image();
      image.onload = () => {
        context.drawImage(image, 0, 0, 256, 256);
        resolve(canvas.toDataURL('image/png'));
      };
      image.onerror = () => resolve(null);
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(LOGO_SVG)}`;
    } catch {
      resolve(null);
    }
  });
  return logoPromise;
};

const formatDate = (value) => {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  const datePart = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart}, ${timePart}`;
};

const createRun = (text, style) => ({
  text,
  bold: Boolean(style.bold),
  italic: Boolean(style.italic),
  underline: Boolean(style.underline),
  strike: Boolean(style.strike),
});

const collectRuns = (node, style, runs) => {
  node.childNodes.forEach((child) => {
    if (child.nodeType === 3) {
      const text = child.textContent.replace(/\s+/g, ' ');
      if (text) runs.push(createRun(text, style));
      return;
    }
    if (child.nodeType !== 1) return;
    const tag = child.tagName.toLowerCase();
    if (tag === 'br') {
      runs.push({ ...createRun('', style), lineBreak: true });
      return;
    }
    if (tag === 'ul' || tag === 'ol') return;
    collectRuns(
      child,
      {
        bold: style.bold || tag === 'strong' || tag === 'b',
        italic: style.italic || tag === 'em' || tag === 'i',
        underline: style.underline || tag === 'u' || tag === 'a',
        strike: style.strike || tag === 's' || tag === 'strike' || tag === 'del',
      },
      runs
    );
  });
};

const hasText = (runs) => runs.some((run) => !run.lineBreak && run.text.trim());

const pushListItems = (listNode, depth, blocks, options = {}) => {
  const ordered = listNode.tagName.toLowerCase() === 'ol';
  const quoted = Boolean(options.quote);
  const runStyle = quoted ? { italic: true } : {};
  let index = 0;
  Array.from(listNode.children).forEach((item) => {
    if (item.tagName.toLowerCase() !== 'li') return;
    index += 1;
    const runs = [];
    collectRuns(item, runStyle, runs);
    if (hasText(runs)) {
      blocks.push({ type: 'listItem', ordered, index, depth, runs, quote: quoted });
    }
    Array.from(item.children).forEach((child) => {
      const childTag = child.tagName.toLowerCase();
      if (childTag === 'ul' || childTag === 'ol') {
        pushListItems(child, depth + 1, blocks, options);
      }
    });
  });
};

const parseContainer = (container, blocks, options = {}) => {
  const quoted = Boolean(options.quote);
  let inlineRuns = [];

  const flushInline = () => {
    if (!inlineRuns.length) return;
    if (hasText(inlineRuns)) {
      blocks.push({ type: quoted ? 'quote' : 'paragraph', runs: inlineRuns });
    }
    inlineRuns = [];
  };

  Array.from(container.childNodes).forEach((node) => {
    if (node.nodeType === 3) {
      const text = node.textContent.replace(/\s+/g, ' ');
      if (!text.trim()) return;
      inlineRuns.push(createRun(text, { italic: quoted }));
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'ul' || tag === 'ol') {
      flushInline();
      pushListItems(node, 0, blocks, { quote: quoted });
      return;
    }
    if (tag === 'blockquote') {
      flushInline();
      parseContainer(node, blocks, { quote: true });
      return;
    }
    if (quoted && ['div', 'section', 'article'].includes(tag)) {
      flushInline();
      parseContainer(node, blocks, { quote: true });
      return;
    }
    const isHeading = /^h[1-6]$/.test(tag);
    if (tag === 'p' || isHeading) {
      flushInline();
      const runs = [];
      collectRuns(node, { bold: isHeading, italic: quoted }, runs);
      if (!hasText(runs)) return;
      if (quoted) {
        blocks.push({ type: 'quote', runs });
      } else if (isHeading) {
        blocks.push({ type: 'heading', level: Number(tag[1]), runs });
      } else {
        blocks.push({ type: 'paragraph', runs });
      }
      return;
    }
    if (!quoted && ['div', 'section', 'article'].includes(tag)) {
      flushInline();
      parseContainer(node, blocks, { quote: false });
      return;
    }
    if (tag === 'br') {
      inlineRuns.push({ ...createRun('', { italic: quoted }), lineBreak: true });
      return;
    }
    collectRuns(
      node,
      {
        bold: tag === 'strong' || tag === 'b',
        italic: quoted || tag === 'em' || tag === 'i',
        underline: tag === 'u' || tag === 'a',
        strike: tag === 's' || tag === 'strike' || tag === 'del',
      },
      inlineRuns
    );
  });
  flushInline();
};

const parseBlocks = (content) => {
  const value = typeof content === 'string' ? content.trim() : '';
  if (!value) return [];
  if (!HTML_START.test(value)) {
    return value
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => ({ type: 'paragraph', runs: [createRun(line, {})] }));
  }
  const clean = DOMPurify.sanitize(value);
  const root = new DOMParser().parseFromString(clean, 'text/html').body;
  const blocks = [];
  parseContainer(root, blocks);
  return blocks;
};

const getFontStyle = (run) => {
  if (run.bold && run.italic) return 'bolditalic';
  if (run.bold) return 'bold';
  if (run.italic) return 'italic';
  return 'normal';
};

const setRunFont = (doc, run) => {
  doc.setFont(PDF_FONT_FAMILY, getFontStyle(run));
  doc.setFontSize(run.size);
};

const buildTokens = (runs) => {
  const tokens = [];
  runs.forEach((run) => {
    if (run.lineBreak) {
      tokens.push({ ...run, text: '', lineBreak: true });
      return;
    }
    run.text.split(/(\s+)/).forEach((part) => {
      if (!part) return;
      if (/^\s+$/.test(part)) {
        tokens.push({ ...run, text: ' ', space: true });
      } else {
        tokens.push({ ...run, text: part });
      }
    });
  });
  return tokens;
};

const breakToken = (doc, token, maxWidth) => {
  setRunFont(doc, token);
  if (doc.getTextWidth(token.text) <= maxWidth) return [token];
  const pieces = [];
  let chunk = '';
  token.text.split('').forEach((char) => {
    if (chunk && doc.getTextWidth(chunk + char) > maxWidth) {
      pieces.push({ ...token, text: chunk });
      chunk = char;
    } else {
      chunk += char;
    }
  });
  if (chunk) pieces.push({ ...token, text: chunk });
  return pieces;
};

const appendToken = (line, token) => {
  const last = line[line.length - 1];
  if (
    last &&
    !token.space &&
    !last.space &&
    last.bold === token.bold &&
    last.italic === token.italic &&
    last.underline === token.underline &&
    last.strike === token.strike &&
    last.size === token.size
  ) {
    last.text += token.text;
    last.width += token.width;
    return;
  }
  line.push(token);
};

const wrapRuns = (doc, runs, size, maxWidth) => {
  const tokens = buildTokens(runs).map((token) => ({ ...token, size }));
  const lines = [[]];
  let lineWidth = 0;
  tokens.forEach((token) => {
    if (token.lineBreak) {
      if (lines[lines.length - 1].length) lines.push([]);
      lineWidth = 0;
      return;
    }
    const currentLine = lines[lines.length - 1];
    if (token.space) {
      if (!currentLine.length) return;
      if (currentLine[currentLine.length - 1].space) return;
      setRunFont(doc, token);
      const width = doc.getTextWidth(' ');
      appendToken(currentLine, { ...token, width });
      lineWidth += width;
      return;
    }
    breakToken(doc, token, maxWidth).forEach((piece) => {
      setRunFont(doc, piece);
      const width = doc.getTextWidth(piece.text);
      let line = lines[lines.length - 1];
      if (line.length && lineWidth + width > maxWidth) {
        lines.push([]);
        line = lines[lines.length - 1];
        lineWidth = 0;
      }
      appendToken(line, { ...piece, width });
      lineWidth += width;
    });
  });
  return lines
    .map((line) => {
      const trimmed = [...line];
      while (trimmed.length && trimmed[trimmed.length - 1].space) trimmed.pop();
      return trimmed;
    })
    .filter((line) => line.length);
};

const drawLogoFallback = (doc, x, y, size) => {
  doc.setFillColor(...COLORS.ink);
  doc.roundedRect(x, y, size, size, size * 0.25, size * 0.25, 'F');
  doc.setDrawColor(...COLORS.logoInk);
  doc.setLineWidth(size * 0.05);
  doc.setLineCap('round');
  const bx = x + size * 0.31;
  const by = y + size * 0.25;
  const bw = size * 0.38;
  const bh = size * 0.5;
  doc.roundedRect(bx, by, bw, bh, size * 0.07, size * 0.07, 'S');
  [0.15, 0.38, 0.61, 0.84].forEach((factor) => {
    doc.line(x + size * 0.25, by + bh * factor, x + size * 0.33, by + bh * factor);
  });
  doc.line(x + size * 0.62, y + size * 0.5, x + size * 0.78, y + size * 0.34);
};

const drawHeader = (doc, logo) => {
  if (logo) {
    doc.addImage(logo, 'PNG', MARGIN, MARGIN, 10, 10);
  } else {
    drawLogoFallback(doc, MARGIN, MARGIN, 10);
  }
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...COLORS.ink);
  doc.text('Notes App', MARGIN + 13, MARGIN + 6.8);
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.muted);
  doc.text(formatDate(), PAGE_WIDTH - MARGIN, MARGIN + 6.4, { align: 'right' });
  doc.setDrawColor(...COLORS.line);
  doc.setLineWidth(0.4);
  doc.line(MARGIN, MARGIN + 14, PAGE_WIDTH - MARGIN, MARGIN + 14);
};

const addFooters = (doc) => {
  const total = doc.getNumberOfPages();
  for (let page = 1; page <= total; page += 1) {
    doc.setPage(page);
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.muted);
    doc.text('Notes App', MARGIN, PAGE_HEIGHT - 10);
    doc.text(`Page ${page} of ${total}`, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 10, {
      align: 'right',
    });
  }
};

const getBlockStyle = (block) => {
  if (block.type === 'heading') {
    const sizes = { 1: 17, 2: 14.5, 3: 13, 4: 12, 5: 11.5, 6: 11 };
    return {
      size: sizes[block.level] || 12,
      lineFactor: 1.35,
      spaceBefore: 3.5,
      spaceAfter: 2.5,
      color: COLORS.ink,
      indent: 0,
    };
  }
  if (block.type === 'quote') {
    return {
      size: 10.5,
      lineFactor: 1.5,
      spaceBefore: 1.5,
      spaceAfter: 3,
      color: COLORS.muted,
      indent: 7,
      quote: true,
    };
  }
  if (block.type === 'listItem') {
    return {
      size: 11,
      lineFactor: 1.5,
      spaceBefore: 0.5,
      spaceAfter: 1.2,
      color: block.quote ? COLORS.muted : COLORS.body,
      indent: 7 + (block.depth || 0) * 5.5,
      quote: Boolean(block.quote),
    };
  }
  return {
    size: 11,
    lineFactor: 1.5,
    spaceBefore: 0.5,
    spaceAfter: 3,
    color: COLORS.body,
    indent: 0,
  };
};

const newPage = (doc, state) => {
  doc.addPage();
  drawHeader(doc, state.logo);
  state.y = TOP;
};

const ensureSpace = (doc, state, height) => {
  if (state.y + height <= BOTTOM) return;
  newPage(doc, state);
};

const drawLine = (doc, line, x, baseline, color) => {
  let cursor = x;
  line.forEach((token) => {
    setRunFont(doc, token);
    doc.setTextColor(color[0], color[1], color[2]);
    doc.text(token.text, cursor, baseline);
    if ((token.underline || token.strike) && !token.space) {
      doc.setDrawColor(color[0], color[1], color[2]);
      doc.setLineWidth(0.18);
      if (token.underline) doc.line(cursor, baseline + 0.8, cursor + token.width, baseline + 0.8);
      if (token.strike) {
        const offset = token.size * PT_TO_MM * 0.3;
        doc.line(cursor, baseline - offset, cursor + token.width, baseline - offset);
      }
    }
    cursor += token.width;
  });
};

const renderBlock = (doc, state, block) => {
  const style = getBlockStyle(block);
  const lineHeight = style.size * PT_TO_MM * style.lineFactor;
  const maxWidth = CONTENT_WIDTH - style.indent;
  const runs = block.runs.map((run) => ({ ...run, size: style.size }));
  const lines = wrapRuns(doc, runs, style.size, maxWidth);
  if (!lines.length) return;
  ensureSpace(doc, state, style.spaceBefore + lineHeight);
  state.y += style.spaceBefore;
  lines.forEach((line, lineIndex) => {
    if (state.y + lineHeight > BOTTOM) newPage(doc, state);
    const baseline = state.y + lineHeight * 0.7;
    const x = MARGIN + style.indent;
    if (style.quote) {
      doc.setFillColor(...COLORS.quoteBar);
      doc.rect(MARGIN + 1, state.y + 0.3, 0.9, lineHeight - 0.6, 'F');
    }
    if (block.type === 'listItem' && lineIndex === 0) {
      if (block.ordered) {
        doc.setFont(PDF_FONT_FAMILY, style.quote ? 'italic' : 'normal');
        doc.setFontSize(style.size);
        doc.setTextColor(style.color[0], style.color[1], style.color[2]);
        doc.text(`${block.index}.`, MARGIN + style.indent - 2, baseline, { align: 'right' });
      } else {
        doc.setFillColor(style.color[0], style.color[1], style.color[2]);
        doc.circle(
          MARGIN + style.indent - 3.8,
          baseline - style.size * PT_TO_MM * 0.3,
          0.55,
          'F'
        );
      }
    }
    drawLine(doc, line, x, baseline, style.color);
    state.y += lineHeight;
  });
  state.y += style.spaceAfter;
};

const renderNote = (doc, state, note, isFirstNote) => {
  const title = String(note.title || '').trim() || 'Untitled';
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(20);
  const titleLines = doc.splitTextToSize(title, CONTENT_WIDTH);
  const titleLineHeight = 20 * PT_TO_MM * 1.3;

  if (!isFirstNote) {
    const titleBlockHeight = titleLines.length * titleLineHeight + 30;
    if (state.y + titleBlockHeight > BOTTOM) {
      newPage(doc, state);
    } else {
      state.y += 7;
      doc.setDrawColor(...COLORS.line);
      doc.setLineWidth(0.3);
      doc.line(MARGIN, state.y, PAGE_WIDTH - MARGIN, state.y);
      state.y += 6;
    }
  }

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...COLORS.ink);
  titleLines.forEach((line) => {
    ensureSpace(doc, state, titleLineHeight);
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(20);
    doc.setTextColor(...COLORS.ink);
    doc.text(line, MARGIN, state.y + titleLineHeight * 0.75);
    state.y += titleLineHeight;
  });
  const dateText = formatDate(note.updatedAt || note.createdAt);
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.muted);
  ensureSpace(doc, state, 5);
  doc.text(`Last updated: ${dateText}`, MARGIN, state.y + 3.4);
  state.y += 4.5;
  doc.setDrawColor(...COLORS.line);
  doc.setLineWidth(0.3);
  doc.line(MARGIN, state.y, PAGE_WIDTH - MARGIN, state.y);
  state.y += 5.5;
  const blocks = parseBlocks(note.content);
  if (!blocks.length) {
    doc.setFont(PDF_FONT_FAMILY, 'italic');
    doc.setFontSize(11);
    doc.setTextColor(...COLORS.muted);
    ensureSpace(doc, state, 6);
    doc.text('No content', MARGIN, state.y + 4);
    state.y += 6;
    return;
  }
  blocks.forEach((block) => renderBlock(doc, state, block));
};

const safeFileName = (value) => {
  const cleaned = String(value || 'note')
    .trim()
    .replace(/[^\w-]+/g, '_');
  let start = 0;
  let end = cleaned.length;
  while (start < end && cleaned[start] === '_') start += 1;
  while (end > start && cleaned[end - 1] === '_') end -= 1;
  return cleaned.slice(start, end) || 'note';
};

export const exportNotePdf = async (note) => {
  const [logo, fonts] = await Promise.all([getLogoDataUrl(), loadPdfFonts()]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  applyPdfFonts(doc, fonts);
  drawHeader(doc, logo);
  const state = { y: TOP, logo };
  renderNote(doc, state, note, true);
  addFooters(doc);
  doc.save(`${safeFileName(note.title)}.pdf`);
};

export const exportNotesPdf = async (notes) => {
  const [logo, fonts] = await Promise.all([getLogoDataUrl(), loadPdfFonts()]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  applyPdfFonts(doc, fonts);
  drawHeader(doc, logo);
  const state = { y: TOP, logo };
  const list = Array.isArray(notes) ? notes : [];
  if (!list.length) {
    doc.setFont(PDF_FONT_FAMILY, 'italic');
    doc.setFontSize(11);
    doc.setTextColor(...COLORS.muted);
    doc.text('No notes available', MARGIN, state.y + 5);
  } else {
    list.forEach((note, index) => renderNote(doc, state, note, index === 0));
  }
  addFooters(doc);
  doc.save('notes-export.pdf');
};
