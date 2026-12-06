import { decodeHtmlEntities } from '@/lib/eNotesFormat';

/**
 * Strips HTML tags and normalizes common LaTeX tokens into plain search text.
 */
export function cleanToSearchText(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let text = raw
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/?(p|div|li|tr|td|th|h[1-6]|blockquote)[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  text = decodeHtmlEntities(text);
  return text
    .replace(/\$\$/g, ' ')
    .replace(/\$/g, '')
    .replace(/\\(?:text|mathrm|mathbf|textbf|textit)\{([^}]*)\}/g, '$1')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '/')
    .replace(/\\pm/g, '±')
    .replace(/\\circ/g, '°')
    .replace(/\\le/g, '<=')
    .replace(/\\ge/g, '>=')
    .replace(/\\neq/g, '!=')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/[{}^_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Converts question HTML/LaTeX and options into a clean Google search query string.
 * Supports both `{ label, text }` (PYQEbookletViewer) and `{ option_label, option_text }` (QuestionList/FolderQuestions).
 */
export function buildGoogleQuestionQuery(rawQuestion, options = []) {
  const stem = cleanToSearchText(rawQuestion);
  const optParts = (Array.isArray(options) ? options : [])
    .map((o) => {
      const optText = cleanToSearchText(o?.text || o?.option_text || '');
      if (!optText) return '';
      const rawLabel = o?.label ?? o?.option_label;
      const lbl = rawLabel ? `(${String(rawLabel).toUpperCase()}) ` : '';
      return `${lbl}${optText}`;
    })
    .filter(Boolean);

  return [stem, ...optParts].filter(Boolean).join(' ').trim();
}

/**
 * Returns a Google search URL for a question and its options, or null if empty.
 */
export function buildGoogleQuestionSearchUrl(rawQuestion, options = []) {
  const query = buildGoogleQuestionQuery(rawQuestion, options);
  if (!query) return null;
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}
