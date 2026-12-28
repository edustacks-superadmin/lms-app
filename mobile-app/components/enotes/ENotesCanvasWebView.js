import React, { useMemo, useRef, useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { WebView } from 'react-native-webview';
import { ENOTES_THEMES, FONT_SIZE_PX, FONT_FAMILY_CSS } from './eNotesThemes';
import { renderMarkdownNotes } from '../../utils/eNotesParser';
import { KATEX_CSS, KATEX_JS, KATEX_AUTO_RENDER_JS } from '../../utils/katexBundle';

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function buildTopicHtml(topic, { isQrc, theme, index, totalHeadings, isBookmarked, isCompleted }) {
    if (topic.isDividerOnly) {
        const bannerSub = topic.summary || (topic.isPartBanner ? topic.strippedBody : '');
        return `
        <section id="enotes-topic-${index}" class="enotes-divider-band">
            <div class="enotes-divider-meta">
                <span class="enotes-badge-red">${topic.isPartBanner ? 'Module / Section' : `Section ${index + 1} of ${totalHeadings}`}</span>
                ${topic.tag ? `<span class="enotes-badge-blue">${escapeHtml(topic.tag)}</span>` : ''}
            </div>
            <h2 class="enotes-divider-title">${escapeHtml(topic.heading)}</h2>
            ${bannerSub ? `<p class="enotes-divider-sub">${escapeHtml(bannerSub)}</p>` : ''}
        </section>`;
    }

    const prefixLabel = topic.tocTitle?.prefix
        ? `Topic ${topic.tocTitle.prefix.replace('.', '')}`
        : `Section ${index + 1}`;

    const takeawaysHtml = topic.hasTakeaways
        ? `
        <div class="enotes-takeaways ${isQrc ? 'is-qrc' : ''}" data-collapsed="false">
            <button type="button" class="enotes-takeaways-toggle" onclick="toggleTakeaways(this)">
                <span class="enotes-takeaways-head">
                    <span class="enotes-takeaways-icon">${isQrc ? '⚡' : '✦'}</span>
                    <span class="enotes-takeaways-label">
                        ${isQrc ? 'Rapid Formula & Fact Matrix' : 'High-Yield Exam Takeaways'}
                    </span>
                    <span class="enotes-takeaways-count">${topic.keyTakeaways.length}</span>
                </span>
                <span class="enotes-takeaways-chevron">▾</span>
            </button>
            <ul class="enotes-takeaways-list">
                ${topic.keyTakeaways
                    .map(
                        (item) => `
                    <li>
                        <span class="enotes-takeaway-dot"></span>
                        <div class="enotes-takeaway-text">${renderMarkdownNotes(item)}</div>
                    </li>`
                    )
                    .join('')}
            </ul>
        </div>`
        : '';

    const pyqHtml =
        Array.isArray(topic.testedConcepts) && topic.testedConcepts.length > 0
            ? `
        <div class="enotes-pyq-box">
            <span class="enotes-pyq-label">Asked in PYQs:</span>
            <span>${escapeHtml(topic.testedConcepts.join(' • '))}</span>
        </div>`
            : '';

    const bodyHtml = topic.hasBodyContent
        ? `<div class="enotes-prose">${topic.html}</div>`
        : '';

    return `
    <section id="enotes-topic-${index}" class="enotes-card ${isQrc ? 'is-qrc' : topic.isMajorNumbered ? 'is-major' : ''}">
        <div class="enotes-card-top">
            <div class="enotes-badges">
                <span class="enotes-sec-label">${escapeHtml(prefixLabel)}</span>
                ${topic.tag ? `<span class="enotes-tag ${isQrc ? 'is-qrc' : ''}">${isQrc ? '⚡ ' : ''}${escapeHtml(topic.tag)}</span>` : ''}
                ${topic.pyqCount > 0 ? `<span class="enotes-pyq-pill">${topic.pyqCount} PYQ${topic.pyqCount > 1 ? 's' : ''}</span>` : ''}
            </div>
            <div class="enotes-card-actions">
                <button type="button" class="enotes-mini-btn ${isCompleted ? 'is-done' : ''}" onclick="postAction('toggleComplete', '${escapeHtml(topic.topicKey)}')" aria-label="Mark read">
                    ${isCompleted ? '✓ Read' : '○ Read'}
                </button>
                <button type="button" class="enotes-mini-btn ${isBookmarked ? 'is-saved' : ''}" onclick="postAction('toggleBookmark', '${escapeHtml(topic.topicKey)}')" aria-label="Bookmark">
                    ${isBookmarked ? '★' : '☆'}
                </button>
            </div>
        </div>
        <h2 class="enotes-topic-title ${topic.isMajorNumbered ? 'is-major' : 'is-sub'}">${escapeHtml(topic.heading)}</h2>
        ${topic.summary ? `<p class="enotes-topic-summary">${escapeHtml(topic.summary)}</p>` : ''}
        ${takeawaysHtml}
        ${pyqHtml}
        ${bodyHtml}
    </section>`;
}

export default function ENotesCanvasWebView({
    headings = [],
    activeIndex = 0,
    viewMode = 'paged',
    isQrc = false,
    themeId = 'light',
    fontSize = 'base',
    fontFamily = 'sans',
    bookmarkedSet,
    completedSet,
    pendingAnchor,
    onClearPendingAnchor,
    onAction,
    onScrollProgress,
}) {
    const webViewRef = useRef(null);
    const theme = ENOTES_THEMES[themeId] || ENOTES_THEMES.light;
    const basePx = FONT_SIZE_PX[fontSize] || 16;
    const fontCss = FONT_FAMILY_CSS[fontFamily] || FONT_FAMILY_CSS.sans;

    const itemsToRender = useMemo(() => {
        if (!Array.isArray(headings) || headings.length === 0) return [];
        if (viewMode === 'scroll') {
            return headings.map((h, idx) => ({ h, idx }));
        }
        const safeIdx = Math.max(0, Math.min(activeIndex, headings.length - 1));
        return [{ h: headings[safeIdx], idx: safeIdx }];
    }, [headings, activeIndex, viewMode]);

    // Build self-contained HTML document
    const htmlDocument = useMemo(() => {
        const cardsHtml = itemsToRender
            .map(({ h, idx }) =>
                buildTopicHtml(h, {
                    isQrc,
                    theme,
                    index: idx,
                    totalHeadings: headings.length,
                    isBookmarked: bookmarkedSet?.has(h.topicKey),
                    isCompleted: completedSet?.has(h.topicKey),
                })
            )
            .join('\n');

        return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<style>${KATEX_CSS}</style>
<script>${KATEX_JS}</script>
<script>${KATEX_AUTO_RENDER_JS}</script>
<style>
  :root {
    --bg: ${theme.bg};
    --surface: ${theme.surface};
    --surface-muted: ${theme.surfaceMuted};
    --border: ${theme.border};
    --text: ${theme.text};
    --text-sec: ${theme.textSecondary};
    --text-muted: ${theme.textMuted};
    --h-major: ${theme.headingMajor};
    --h-sub: ${theme.headingSub};
    --accent: ${theme.accent};
    --accent-soft: ${theme.accentSoft};
    --takeaway-bg: ${theme.takeawayBg};
    --takeaway-border: ${theme.takeawayBorder};
    --takeaway-accent: ${theme.takeawayAccent};
    --qrc-bg: ${theme.qrcBg};
    --qrc-border: ${theme.qrcBorder};
    --qrc-accent: ${theme.qrcAccent};
    --table-head: ${theme.tableHeadBg};
    --code-bg: ${theme.codeBg};
    --code-text: ${theme.codeText};
    --code-border: ${theme.codeBorder};
  }
  * {
    box-sizing: border-box;
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
  }
  html, body {
    margin: 0;
    padding: 0;
    background: var(--bg);
    color: var(--text);
    font-family: ${fontCss};
    font-size: ${basePx}px;
    line-height: 1.65;
    overflow-x: hidden;
    -webkit-font-smoothing: antialiased;
  }
  .enotes-container {
    padding: 0 0 28px 0;
    display: flex;
    flex-direction: column;
    gap: 0;
  }
  .enotes-card {
    background: var(--surface);
    border: none;
    border-bottom: 1px solid var(--border);
    border-radius: 0;
    padding: 12px 11px 14px 11px;
    box-shadow: none;
  }
  .enotes-divider-band {
    background: var(--takeaway-bg);
    border: none;
    border-bottom: 1px solid var(--border);
    border-radius: 0;
    padding: 10px 11px;
  }
  .enotes-divider-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 6px;
  }
  .enotes-divider-title {
    margin: 0;
    font-size: 1.12em;
    font-weight: 800;
    color: var(--h-major);
    line-height: 1.3;
  }
  .enotes-divider-sub {
    margin: 4px 0 0 0;
    font-size: 0.85em;
    color: var(--text-muted);
  }
  .enotes-card-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
  }
  .enotes-badges {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px;
    min-width: 0;
  }
  .enotes-sec-label {
    font-size: 10px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--text-muted);
  }
  .enotes-tag, .enotes-badge-blue {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    padding: 2px 6px;
    border-radius: 6px;
    color: var(--accent);
    background: var(--accent-soft);
  }
  .enotes-tag.is-qrc {
    color: var(--qrc-accent);
    background: var(--qrc-bg);
    border: 1px solid var(--qrc-border);
  }
  .enotes-badge-red {
    font-size: 10px;
    font-weight: 800;
    text-transform: uppercase;
    color: var(--takeaway-accent);
  }
  .enotes-pyq-pill {
    font-size: 10px;
    font-weight: 700;
    padding: 2px 6px;
    border-radius: 6px;
    color: #b45309;
    background: #fef3c7;
  }
  .enotes-readtime {
    font-size: 11px;
    color: var(--text-muted);
  }
  .enotes-card-actions {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
  }
  .enotes-mini-btn {
    border: 1px solid var(--border);
    background: var(--surface-muted);
    color: var(--text-sec);
    border-radius: 8px;
    padding: 4px 8px;
    font-size: 11px;
    font-weight: 700;
    cursor: pointer;
  }
  .enotes-mini-btn.is-done {
    background: rgba(16, 185, 129, 0.14);
    border-color: rgba(16, 185, 129, 0.45);
    color: #059669;
  }
  .enotes-mini-btn.is-saved {
    background: rgba(239, 68, 68, 0.14);
    border-color: rgba(239, 68, 68, 0.45);
    color: #dc2626;
  }
  .enotes-topic-title {
    margin: 0;
    font-size: 1.18em;
    font-weight: 800;
    line-height: 1.32;
    letter-spacing: -0.01em;
  }
  .enotes-topic-title.is-major { color: var(--h-major); }
  .enotes-topic-title.is-sub { color: var(--h-sub); }
  .enotes-topic-summary {
    margin: 6px 0 0 0;
    font-size: 0.88em;
    color: var(--text-muted);
    line-height: 1.5;
  }

  /* Collapsible High-Yield Exam Takeaways */
  .enotes-takeaways {
    margin-top: 12px;
    border-radius: 12px;
    border: 1px solid var(--takeaway-border);
    border-left: 4px solid var(--takeaway-accent);
    background: var(--takeaway-bg);
    overflow: hidden;
  }
  .enotes-takeaways.is-qrc {
    border-color: var(--qrc-border);
    border-left-color: var(--qrc-accent);
    background: var(--qrc-bg);
  }
  .enotes-takeaways-toggle {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 9px 10px;
    background: transparent;
    border: none;
    cursor: pointer;
    text-align: left;
  }
  .enotes-takeaways-head {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  .enotes-takeaways-icon {
    width: 20px;
    height: 20px;
    border-radius: 6px;
    background: var(--takeaway-accent);
    color: #ffffff;
    font-size: 11px;
    font-weight: 800;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .enotes-takeaways.is-qrc .enotes-takeaways-icon {
    background: var(--qrc-accent);
  }
  .enotes-takeaways-label {
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--takeaway-accent);
  }
  .enotes-takeaways.is-qrc .enotes-takeaways-label {
    color: var(--qrc-accent);
  }
  .enotes-takeaways-count {
    font-size: 10px;
    font-weight: 800;
    padding: 1px 6px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.07);
    color: var(--text-sec);
  }
  .enotes-takeaways-chevron {
    font-size: 14px;
    color: var(--text-muted);
    transition: transform 0.2s ease;
  }
  .enotes-takeaways[data-collapsed="true"] .enotes-takeaways-chevron {
    transform: rotate(-90deg);
  }
  .enotes-takeaways[data-collapsed="true"] .enotes-takeaways-list {
    display: none;
  }
  .enotes-takeaways-list {
    list-style: none;
    margin: 0;
    padding: 0 10px 10px 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .enotes-takeaways-list li {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    font-size: 0.9em;
    line-height: 1.55;
    color: var(--text);
  }
  .enotes-takeaway-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--accent);
    margin-top: 8px;
    flex-shrink: 0;
  }
  .enotes-takeaway-text {
    flex: 1;
    min-width: 0;
  }
  .enotes-takeaway-text p { margin: 0; }

  .enotes-pyq-box {
    margin-top: 10px;
    padding: 9px 11px;
    border-radius: 10px;
    background: var(--qrc-bg);
    border: 1px solid var(--qrc-border);
    font-size: 12px;
    color: var(--text);
  }
  .enotes-pyq-label {
    font-weight: 800;
    text-transform: uppercase;
    font-size: 10px;
    letter-spacing: 0.04em;
    margin-right: 6px;
    color: var(--qrc-accent);
  }

  /* Prose */
  .enotes-prose {
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid var(--border);
    color: var(--text);
    overflow-wrap: break-word;
    word-wrap: break-word;
  }
  .enotes-prose p { margin: 0.5em 0; }
  .enotes-prose h3, .enotes-prose h4 {
    color: var(--h-sub);
    margin: 1em 0 0.4em 0;
    padding-left: 8px;
    border-left: 3px solid var(--accent);
    line-height: 1.35;
  }
  .enotes-prose h3 { font-size: 1.06em; font-weight: 800; }
  .enotes-prose h4 { font-size: 0.98em; font-weight: 700; border-left-color: var(--text-muted); }
  .enotes-prose ul {
    list-style-type: disc;
    margin: 0.4em 0;
    padding-left: 0.95em;
  }
  .enotes-prose ol {
    list-style-type: decimal;
    margin: 0.4em 0;
    padding-left: 1.05em;
  }
  .enotes-prose ul ul, .enotes-prose ol ul {
    margin: 0.25em 0;
    padding-left: 1em;
  }
  .enotes-prose li { margin: 0.32em 0; }
  .enotes-prose ul > li::marker { color: var(--accent); font-weight: 700; }
  .enotes-prose ul ul > li::marker, .enotes-prose ol > li::marker { color: var(--takeaway-accent); font-weight: 700; }
  .enotes-prose strong, .enotes-prose b { font-weight: 700; color: var(--text); }
  .enotes-prose blockquote {
    margin: 0.85em 0;
    padding: 0.65em 0.9em;
    border-left: 4px solid var(--takeaway-accent);
    background: var(--takeaway-bg);
    border-radius: 0 8px 8px 0;
  }
  .enotes-prose code {
    background: var(--code-bg);
    color: var(--code-text);
    border: 1px solid var(--code-border);
    padding: 0.1em 0.35em;
    border-radius: 5px;
    font-size: 0.88em;
  }
  .enotes-prose pre {
    background: #0f172a;
    color: #e2e8f0;
    padding: 12px;
    border-radius: 10px;
    overflow-x: auto;
    font-size: 0.82em;
    line-height: 1.5;
  }
  .enotes-prose pre code { background: transparent; border: none; color: inherit; padding: 0; }
  .enotes-prose img {
    display: block;
    max-width: 100%;
    height: auto;
    margin: 0.9em auto;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: #ffffff;
    padding: 4px;
    cursor: pointer;
  }
  .enotes-prose figure {
    margin: 0.85em 0 !important;
    padding: 0 !important;
    max-width: 100%;
    background: transparent !important;
    border: none !important;
  }
  .enotes-prose figcaption {
    margin-top: 6px !important;
    font-size: 0.82em !important;
    color: var(--text-muted) !important;
    text-align: center;
    line-height: 1.4;
  }
  .enotes-svg-wrap {
    width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    margin: 0.85em auto;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: #ffffff;
    padding: 6px;
  }
  .enotes-prose figure .enotes-svg-wrap {
    margin: 0 auto;
  }
  .enotes-prose svg:not(.katex svg),
  .enotes-takeaways svg:not(.katex svg) {
    display: block;
    box-sizing: content-box;
    width: 100% !important;
    max-width: 100% !important;
    height: auto !important;
    margin: 0 auto;
    border: none !important;
    border-radius: 6px;
    background: #ffffff;
    padding: 0 !important;
    cursor: pointer;
  }
  .enotes-table-wrap {
    width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    margin: 0.85em 0;
    border-radius: 10px;
    border: 1px solid var(--border);
  }
  .enotes-prose table {
    width: max-content;
    min-width: 100%;
    border-collapse: collapse;
    font-size: 0.84em;
    background: var(--surface);
  }
  .enotes-prose th {
    background: var(--table-head);
    color: var(--text);
    font-weight: 700;
    text-align: left;
    padding: 8px 10px;
    border-bottom: 2px solid var(--border);
    border-right: 1px solid var(--border);
    min-width: 82px;
    white-space: normal;
    word-break: normal;
    line-height: 1.4;
  }
  .enotes-prose td {
    padding: 8px 10px;
    border-bottom: 1px solid var(--border);
    border-right: 1px solid var(--border);
    color: var(--text-sec);
    vertical-align: top;
    min-width: 82px;
    white-space: normal;
    word-break: normal;
    overflow-wrap: break-word;
    line-height: 1.45;
  }
  .enotes-prose th:last-child, .enotes-prose td:last-child {
    border-right: none;
  }

  /* Callouts */
  .enotes-callout {
    margin: 0.9em 0;
    border-radius: 10px;
    border: 1px solid var(--border);
    border-left: 4px solid var(--accent);
    background: var(--accent-soft);
    padding: 10px 12px;
  }
  .enotes-callout-header {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 4px;
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .enotes-callout-body p { margin: 0.25em 0; }

  /* KaTeX responsiveness */
  .katex { font-size: 1.04em; max-width: 100%; }
  .katex-display {
    display: block !important;
    max-width: 100% !important;
    overflow-x: auto !important;
    overflow-y: hidden !important;
    -webkit-overflow-scrolling: touch !important;
    padding: 4px 0 !important;
    margin: 0.55em 0 !important;
    text-align: left !important;
  }
</style>
</head>
<body>
  <div class="enotes-container">
    ${cardsHtml}
  </div>
  <script>
    function postAction(type, payload) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: type, payload: payload }));
      }
    }
    function toggleTakeaways(btn) {
      var box = btn.closest('.enotes-takeaways');
      if (!box) return;
      var collapsed = box.getAttribute('data-collapsed') === 'true';
      box.setAttribute('data-collapsed', collapsed ? 'false' : 'true');
    }
    document.addEventListener('DOMContentLoaded', function() {
      document.querySelectorAll('.enotes-prose svg, .enotes-takeaways svg').forEach(function(svg) {
        if (svg.closest && svg.closest('.katex')) return;
        if (!svg.getAttribute('viewBox')) {
          var wAttr = svg.getAttribute('width') || '';
          var hAttr = svg.getAttribute('height') || '';
          var w = !/%/.test(wAttr) ? parseFloat(wAttr) : 0;
          var h = !/%/.test(hAttr) ? parseFloat(hAttr) : 0;
          if (w > 0 && h > 0) {
            svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
          } else {
            var rect = svg.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
              svg.setAttribute('viewBox', '0 0 ' + Math.round(rect.width) + ' ' + Math.round(rect.height));
            }
          }
        }
        if (!svg.getAttribute('preserveAspectRatio')) {
          svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
        }
        svg.removeAttribute('width');
        svg.removeAttribute('height');
        svg.style.boxSizing = 'content-box';
        svg.style.width = '100%';
        svg.style.maxWidth = '100%';
        svg.style.height = 'auto';
        if (svg.parentNode && (!svg.parentNode.classList || !svg.parentNode.classList.contains('enotes-svg-wrap'))) {
          var wrap = document.createElement('div');
          wrap.className = 'enotes-svg-wrap';
          svg.parentNode.insertBefore(wrap, svg);
          wrap.appendChild(svg);
        }
      });
      if (typeof renderMathInElement === 'function') {
        try {
          renderMathInElement(document.body, {
            delimiters: [
              { left: '$$', right: '$$', display: true },
              { left: '\\\\[', right: '\\\\]', display: true },
              { left: '\\\\(', right: '\\\\)', display: false },
              { left: '$', right: '$', display: false }
            ],
            ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option', 'svg'],
            throwOnError: false,
            strict: false
          });
        } catch (e) {}
      }
    });
    var scrollTimer = null;
    var lastVisibleIdx = -1;
    window.addEventListener('scroll', function() {
      if (scrollTimer) return;
      scrollTimer = setTimeout(function() {
        scrollTimer = null;
        var docH = document.documentElement.scrollHeight - window.innerHeight;
        var pct = docH > 0 ? Math.min(100, Math.max(0, Math.round((window.scrollY / docH) * 100))) : 100;
        postAction('scrollProgress', pct);
        var sections = document.querySelectorAll('section[id^="enotes-topic-"]');
        if (sections.length > 1) {
          var currentIdx = 0;
          for (var i = 0; i < sections.length; i++) {
            var rect = sections[i].getBoundingClientRect();
            if (rect.top <= 140) {
              var parsed = parseInt(sections[i].id.replace('enotes-topic-', ''), 10);
              if (!isNaN(parsed)) currentIdx = parsed;
            } else {
              break;
            }
          }
          if (currentIdx !== lastVisibleIdx) {
            lastVisibleIdx = currentIdx;
            postAction('visibleTopic', currentIdx);
          }
        }
      }, 150);
    }, { passive: true });
    ['contextmenu', 'copy', 'cut', 'selectstart'].forEach(function(evt) {
      document.addEventListener(evt, function(e) { e.preventDefault(); }, true);
    });
    document.addEventListener('click', function(e) {
      var img = e.target && e.target.closest ? e.target.closest('img') : null;
      if (img && img.src) {
        var rect = img.getBoundingClientRect();
        if (rect.width >= 28 && rect.height >= 28) {
          e.preventDefault();
          postAction('openImage', { src: img.src, alt: img.alt || '' });
          return;
        }
      }
      var svg = e.target && e.target.closest ? e.target.closest('svg') : null;
      if (svg && !(svg.closest && svg.closest('.katex'))) {
        var sRect = svg.getBoundingClientRect();
        if (sRect.width >= 40 && sRect.height >= 40) {
          e.preventDefault();
          postAction('openImage', { svgHtml: svg.outerHTML, alt: 'Diagram' });
        }
      }
    });
  </script>
</body>
</html>`;
    }, [itemsToRender, isQrc, theme, basePx, fontCss, headings.length, bookmarkedSet, completedSet]);

    const pendingAnchorRef = useRef(null);

    const scrollToAnchor = (anchorId) => {
        if (!anchorId || !webViewRef.current) return;
        webViewRef.current.injectJavaScript(`
            (function() {
                function doScroll() {
                    var el = document.getElementById(${JSON.stringify(anchorId)});
                    if (!el) return false;
                    var y = el.getBoundingClientRect().top + window.pageYOffset - 8;
                    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
                    return true;
                }
                if (!doScroll()) {
                    setTimeout(doScroll, 150);
                }
            })();
            true;
        `);
    };

    useEffect(() => {
        if (pendingAnchor) {
            pendingAnchorRef.current = pendingAnchor;
            scrollToAnchor(pendingAnchor);
            const t = setTimeout(() => {
                onClearPendingAnchor?.();
            }, 80);
            return () => clearTimeout(t);
        }
    }, [pendingAnchor, onClearPendingAnchor]);

    return (
        <View style={{ flex: 1, backgroundColor: theme.bg }}>
            <WebView
                ref={webViewRef}
                originWhitelist={['*']}
                source={{ html: htmlDocument }}
                style={{ flex: 1, backgroundColor: theme.bg }}
                javaScriptEnabled={true}
                domStorageEnabled={true}
                startInLoadingState={true}
                renderLoading={() => (
                    <View
                        style={{
                            position: 'absolute',
                            inset: 0,
                            backgroundColor: theme.bg,
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                    >
                        <ActivityIndicator size="large" color={theme.accent} />
                    </View>
                )}
                onLoadEnd={() => {
                    if (pendingAnchorRef.current) {
                        const target = pendingAnchorRef.current;
                        pendingAnchorRef.current = null;
                        setTimeout(() => scrollToAnchor(target), 120);
                    }
                }}
                onMessage={(event) => {
                    try {
                        const msg = JSON.parse(event.nativeEvent.data);
                        if (msg.type === 'scrollProgress') {
                            onScrollProgress?.(msg.payload);
                        } else if (msg.type === 'clearAnchor') {
                            onClearPendingAnchor?.();
                        } else {
                            onAction?.(msg.type, msg.payload);
                        }
                    } catch {
                        // Ignore malformed messages
                    }
                }}
                showsVerticalScrollIndicator={true}
                bounces={true}
            />
        </View>
    );
}
