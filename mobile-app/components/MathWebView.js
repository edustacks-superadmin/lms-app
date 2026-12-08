import React, { useState, useMemo, useEffect, useRef } from 'react';
import { WebView } from 'react-native-webview';
import { View, Text, TouchableOpacity, Platform, useWindowDimensions, ScrollView } from 'react-native';
import { formatQuestionHtml } from '../utils/formatQuestionHtml';
import { KATEX_CSS, KATEX_JS, KATEX_AUTO_RENDER_JS } from '../utils/katexBundle';

// Fast check to see if content requires KaTeX or rich WebView rendering
const requiresWebView = (str) => {
    if (!str || typeof str !== 'string') return false;

    // 1. Math formulas & LaTeX commands/delimiters
    if (/\\\(|\\\[|\$\$|\\frac|\\dfrac|\\cfrac|\\sqrt|\\sum|\\int|\\begin|\\partial|\\Delta|\\nabla|\\times|\\div|\\pm|\\mp|\\cdot|\\leq|\\geq|\\neq|\\approx|\\infty|\\alpha|\\beta|\\gamma|\\theta|\\pi|\\sigma|\\tau|\\mu|\\rho|\\lambda|\\omega|\\degree|°|<math|<span[^>]*class=["'][^"']*math-tex/i.test(str)) {
        return true;
    }

    // 2. Single dollar inline math: $...$ (ensure not standalone currency like $50)
    if (/\$(?!\d+(?:\.\d+)?(?:\s|$))[^\$]+\$/i.test(str)) {
        return true;
    }

    // 3. Any backslash LaTeX command followed by letters (e.g. \dfrac, \over, \text, \vec, \bar, \sin, \cos)
    if (/\\[a-zA-Z]+/i.test(str)) {
        return true;
    }

    // 4. Complex HTML structures (tables, images, media, code)
    if (/<(table|thead|tbody|tr|th|td|img|svg|canvas|iframe|video|audio|code|pre|blockquote|ul|ol|li)/i.test(str)) {
        return true;
    }

    // 5. Superscript/subscript tags
    if (/<(sup|sub)/i.test(str)) {
        return true;
    }

    return false;
};

// Strips basic HTML formatting tags to extract clean text for native Text component
const stripSimpleHtml = (html) => {
    if (!html || typeof html !== 'string') return '';
    return html
        // Preserve intentional breaks and paragraph separations with a placeholder
        .replace(/<br\s*\/?>/gi, '___LINEBREAK___')
        .replace(/<\/(?:p|div|li)>\s*<(?:p|div|li)[^>]*>/gi, '___LINEBREAK___')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        // Strip remaining HTML tags
        .replace(/<[^>]+>/g, ' ')
        // Any raw newline (\r\n or \n) inside HTML was source-code wrapping (e.g. from Word margin wraps, PDF copies, or indentation)
        // In standard HTML, whitespace & newlines inside text are collapsed into a single space
        .replace(/[\r\n\t]+/g, ' ')
        .replace(/[ ]{2,}/g, ' ')
        // Restore intentional linebreaks
        .replace(/___LINEBREAK___/g, '\n')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n[ \t]+/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
};

const MathWebView = ({ content, style, onScrollStatusChange, onOptionPress, onImagePress, fontSize, isQuestion = false, isOption = false, align = 'left', fontWeight, color, pointerEvents = 'none', deferWebView = false }) => {
    const { width: winWidth, height: winHeight } = useWindowDimensions();
    const isTablet = Math.min(winWidth, winHeight) >= 600 || winWidth >= 768;
    const defaultFontSize = isTablet ? 20 : 16;
    const effectiveFontSize = fontSize || defaultFontSize;
    const effectiveWeight = isQuestion || fontWeight ? (fontWeight || 600) : 400;

    const processedContent = useMemo(
        () => (isQuestion && content ? formatQuestionHtml(content) : content),
        [content, isQuestion]
    );
    const needsWebView = useMemo(() => requiresWebView(processedContent), [processedContent]);
    const hasInteractiveMedia = useMemo(
        () => Boolean(onImagePress) && /<(img|svg)\b/i.test(processedContent || ''),
        [onImagePress, processedContent]
    );
    const plainText = useMemo(() => {
        if (needsWebView) return '';
        return stripSimpleHtml(processedContent);
    }, [processedContent, needsWebView]);

    const minHeight = style?.minHeight || (isTablet ? 26 : 20);
    const [height, setHeight] = useState(minHeight);
    const [renderKey, setRenderKey] = useState(0);
    const [scrollRects, setScrollRects] = useState([]);
    const [scrolledRects, setScrolledRects] = useState({});
    const webViewRef = useRef(null);
    const lastScrollXRef = useRef({});
    const scrolledMaskRef = useRef({});

    useEffect(() => {
        setHeight(minHeight);
        setScrollRects([]);
        setScrolledRects({});
        lastScrollXRef.current = {};
        scrolledMaskRef.current = {};
    }, [content, effectiveFontSize, minHeight]);

    const onMessage = (event) => {
        try {
            const data = JSON.parse(event.nativeEvent.data);
            if (data.type === 'height' && typeof data.height === 'number') {
                const nextH = Math.max(data.height, minHeight);
                setHeight((prev) => (Math.abs(nextH - prev) > 2 ? nextH : prev));
            } else if (data.type === 'scrollRects' && Array.isArray(data.rects)) {
                setScrollRects(data.rects);
            } else if (data.type === 'mathScroll' && typeof data.active === 'boolean') {
                if (onScrollStatusChange) {
                    onScrollStatusChange(data.active);
                }
            } else if (data.type === 'tap') {
                if (onOptionPress) {
                    onOptionPress();
                }
            } else if (data.type === 'openImage' && data.payload) {
                if (onImagePress) {
                    onImagePress(data.payload);
                }
            }
        } catch (e) { }
    };

    const katexHtml = useMemo(() => {
        let safeContent = processedContent || '';

        // If content has plain newlines without HTML block tags, convert them to <br/>
        // In options, loose \r\n or \n are accidental line wraps, so collapse to single space
        if (!/<(p|br|div|table|ul|ol|li)/i.test(safeContent)) {
            if (isOption) {
                safeContent = safeContent.replace(/[\r\n]+/g, ' ');
            } else {
                safeContent = safeContent.replace(/\r\n|\r|\n/g, '<br/>');
            }
        }

        // Always enable KaTeX when WebView is rendered for rich math equations
        const hasMath = true;

        // Repair mismatched LaTeX delimiters (e.g. "\[ ... )", "\( ... \]") without crossing valid \] or \)
        safeContent = safeContent
            .replace(/\\\[((?:(?!\\\]|\n|<).)*?)\\\)/g, '\\($1\\)')
            .replace(/\\\[([^\n<\]]{1,160}?)\)(?=\s*[,.;:<]|\s*$)/g, '\\($1\\)')
            .replace(/\\\(((?:(?!\\\)|\n|<).){1,200}?)\\\]/g, '\\($1\\)');

        // Promote standalone paragraph formulas (<p>\( ... \)</p> or <div>\( ... \)</div>)
        // to display equations (\[ ... \]) ONLY when the paragraph contains a single formula (no nested \( or \)).
        safeContent = safeContent.replace(/<p(\s*[^>]*)>\s*(?:<span[^>]*class=["']math-tex["'][^>]*>)?\s*\\\(([\s\S]*?)\\\)\s*(?:<\/span>)?\s*<\/p>/gi, (match, attrs, formula) => {
            if (/\\\(|\\\)/.test(formula)) return match;
            return `<p${attrs}>\\[ ${formula.trim()} \\]</p>`;
        });
        safeContent = safeContent.replace(/<div(\s*[^>]*)>\s*(?:<span[^>]*class=["']math-tex["'][^>]*>)?\s*\\\(([\s\S]*?)\\\)\s*(?:<\/span>)?\s*<\/div>/gi, (match, attrs, formula) => {
            if (/\\\(|\\\)/.test(formula)) return match;
            return `<div${attrs}>\\[ ${formula.trim()} \\]</div>`;
        });

        return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
          <meta name="color-scheme" content="light">
          
          ${hasMath ? `
          <!-- Bundled KaTeX CSS & JS (Zero CDN Wait) -->
          <style>${KATEX_CSS}</style>
          <script>${KATEX_JS}</script>
          <script>${KATEX_AUTO_RENDER_JS}</script>
          ` : ''}

          <style>
            :root {
              color-scheme: light;
            }
            *, *::before, *::after {
              box-sizing: border-box;
            }
            html, body {
              margin: 0;
              padding: 0;
              background-color: transparent;
              color: ${color || (isQuestion ? '#0f172a' : '#1e293b')} !important;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
              font-size: ${effectiveFontSize}px !important;
              font-weight: ${effectiveWeight};
              line-height: ${isQuestion ? 1.55 : 1.5};
              letter-spacing: -0.01em;
              word-wrap: break-word;
              overflow-wrap: break-word;
              overflow-x: hidden;
              overflow-y: hidden !important;
              height: auto !important;
              touch-action: pan-y !important;
              -webkit-font-smoothing: antialiased;
              text-align: ${align === 'center' ? 'center' : 'left'} !important;
            }
            #content {
              width: 100%;
              max-width: 100%;
              text-align: ${align === 'center' ? 'center' : 'left'} !important;
            }
            #content, #content p, #content div {
              text-align: ${align === 'center' ? 'center' : 'left'} !important;
            }
            ${isOption ? `
            #content, #content p, #content div, center {
              text-align: left !important;
              margin: 0 !important;
            }
            ` : ''}
            ${isQuestion ? `
            #content, #content p, #content div, #content b, #content strong {
              font-weight: 600 !important;
              color: #0f172a !important;
            }
            ` : `
            #content, #content p, #content div {
              color: #1e293b !important;
            }
            `}
            img {
              max-width: 100% !important;
              height: auto !important;
            }
            #content svg:not(.katex svg) {
              display: block;
              max-width: 100% !important;
              height: auto !important;
              margin: 6px auto;
            }
            p {
              margin: 0 0 6px 0;
              max-width: 100%;
            }
            p:last-child {
              margin-bottom: 0 !important;
            }
            p:empty {
              display: none !important;
            }

            /* Structured Question Formatting (Tables, Assertion-Reason, Statements) */
            table, table.q-match-table {
              width: 100% !important;
              border-collapse: collapse !important;
              margin: 8px 0 10px 0 !important;
              font-size: 0.92em !important;
              background-color: #ffffff !important;
              border: 1px solid #cbd5e1 !important;
            }
            table th, table.q-match-table th {
              background-color: #f1f5f9 !important;
              border: 1px solid #cbd5e1 !important;
              padding: 7px 9px !important;
              text-align: left !important;
              font-weight: 700 !important;
              color: #0f172a !important;
            }
            table td, table.q-match-table td {
              border: 1px solid #e2e8f0 !important;
              padding: 7px 9px !important;
              text-align: left !important;
              vertical-align: top !important;
              color: #1e293b !important;
              font-weight: 500 !important;
              line-height: 1.45 !important;
            }
            .q-match-key, .q-stmt-marker {
              font-weight: 700 !important;
              color: #3730a3 !important;
            }
            .q-ar-item {
              margin: 0 0 6px 0 !important;
              padding: 6px 9px !important;
              border-left: 3px solid #6366f1 !important;
              background-color: #f8fafc !important;
              border-radius: 4px !important;
              font-weight: 500 !important;
            }
            .q-ar-item.q-ar-reason {
              border-left-color: #0ea5e9 !important;
              background-color: #f0f9ff !important;
            }
            .q-stmt-item {
              margin: 0 0 5px 0 !important;
              padding: 2px 0 2px 7px !important;
              border-left: 2px solid #cbd5e1 !important;
              font-weight: 500 !important;
            }
            .q-trailing-prompt {
              margin-top: 8px !important;
              font-weight: 700 !important;
            }

            /* === KaTeX Equations & Automatic Line-Wrapping === */
            .katex {
              font-size: 1.05em;
              text-rendering: auto;
              white-space: normal !important;
              max-width: 100% !important;
            }

            .katex-html {
              white-space: normal !important;
              display: inline !important;
              max-width: 100% !important;
            }

            /* Allow mathematical parts/bases (terms between =, +, -) to wrap gracefully */
            .katex-html > .base, .katex .base {
              white-space: nowrap !important;
              display: inline-block !important;
              max-width: 100% !important;
              box-sizing: border-box !important;
              margin-top: 1.5px;
              margin-bottom: 1.5px;
            }

            /* Display equations (block formulas): smooth horizontal scroll with visible indicator */
            .katex-display {
              display: block !important;
              margin: ${isOption ? '0.15em 0' : '0.5em 0'} !important;
              text-align: ${align === 'center' ? 'center' : 'left'} !important;
              margin-left: 0 !important;
              margin-right: auto !important;
              max-width: 100% !important;
              overflow-x: auto !important;
              overflow-y: hidden !important;
              -webkit-overflow-scrolling: touch !important;
              padding: ${isOption ? '1px 0' : '3px 0'} !important;
              touch-action: pan-x pan-y !important;
              scrollbar-width: thin;
              scrollbar-color: rgba(37, 99, 235, 0.45) transparent;
            }

            .katex-display > .katex {
              display: inline-block !important;
              text-align: ${align === 'center' ? 'center' : 'left'} !important;
              margin-left: 0 !important;
              white-space: nowrap !important;
            }

            .katex-display > .katex > .katex-html {
              display: inline-block !important;
              white-space: nowrap !important;
              text-align: ${align === 'center' ? 'center' : 'left'} !important;
              margin-left: 0 !important;
            }

            /* Scrollable wrapper for equations/formulas when they exceed container width */
            .katex-scroll-wrapper {
              display: inline-block !important;
              max-width: 100% !important;
              overflow-x: auto !important;
              overflow-y: hidden !important;
              -webkit-overflow-scrolling: touch !important;
              vertical-align: middle !important;
              touch-action: pan-x pan-y !important;
              scrollbar-width: thin;
              scrollbar-color: rgba(37, 99, 235, 0.45) transparent;
              padding: 2px 2px !important;
              box-sizing: border-box !important;
              text-align: ${align === 'center' ? 'center' : 'left'} !important;
            }

            .katex-scroll-wrapper > .katex {
              display: inline-block !important;
              white-space: normal !important;
              text-align: ${align === 'center' ? 'center' : 'left'} !important;
            }

            /* Clean, visible horizontal scrollbars when equations overflow */
            .katex-display::-webkit-scrollbar,
            .katex-scroll-wrapper::-webkit-scrollbar {
              height: 3px !important;
            }
            .katex-display::-webkit-scrollbar-track,
            .katex-scroll-wrapper::-webkit-scrollbar-track {
              background: rgba(0, 0, 0, 0.04) !important;
              border-radius: 3px !important;
            }
            .katex-display::-webkit-scrollbar-thumb,
            .katex-scroll-wrapper::-webkit-scrollbar-thumb {
              background-color: rgba(37, 99, 235, 0.45) !important;
              border-radius: 3px !important;
            }
          </style>
        </head>
        <body>
          <div id="content">${safeContent}</div>
          <script>
            function preprocessLatex(latex) {
              if (!latex) return '';
              try {
                latex = latex.replace(/\\cdotp([a-zA-Z]+)/g, function(match, unit) {
                  return '\\cdot\\text{' + unit + '}';
                });
                latex = latex.replace(/\\cdotp\b/g, '\\cdot');
                return latex.replace(/(?<!\\[a-zA-Z]*)\\b([a-zA-Z]{2,}\\s+[a-zA-Z]{2,}(?:\\s+[a-zA-Z]{2,})*)\\b/g, function(match, words, offset, fullStr) {
                  var preceding = fullStr.slice(0, offset);
                  if (/\\\\text\\s*\\{[^}]*$/.test(preceding)) {
                    return match;
                  }
                  return '\\\\text{' + match + '}';
                });
              } catch (e) {
                return latex;
              }
            }

            function renderKaTeX() {
              if (typeof renderMathInElement !== 'function') {
                setTimeout(renderKaTeX, 30);
                return;
              }

              // Ensure .math-tex spans with raw formulas have delimiters
              try {
                var spans = document.querySelectorAll('.math-tex');
                for (var i = 0; i < spans.length; i++) {
                  var s = spans[i];
                  var t = (s.textContent || '').trim();
                  if (t && t.indexOf('\\(') === -1 && t.indexOf('\\[') === -1 && t.indexOf('$') === -1) {
                    s.textContent = '\\(' + t + '\\)';
                  }
                }
              } catch (e) {}

              try {
                renderMathInElement(document.getElementById('content'), {
                  delimiters: [
                    { left: '$$', right: '$$', display: true },
                    { left: '\\\\[', right: '\\\\]', display: true },
                    { left: '\\\\(', right: '\\\\)', display: false },
                    { left: '$', right: '$', display: false },
                    { left: '\\\\begin{equation}', right: '\\\\end{equation}', display: true },
                    { left: '\\\\begin{align}', right: '\\\\end{align}', display: true },
                    { left: '\\\\begin{alignat}', right: '\\\\end{alignat}', display: true },
                    { left: '\\\\begin{gather}', right: '\\\\end{gather}', display: true },
                    { left: '\\\\begin{CD}', right: '\\\\end{CD}', display: true }
                  ],
                  preProcess: preprocessLatex,
                  throwOnError: false,
                  strict: false,
                  trust: true,
                  macros: {
                    "\\rupee": "₹",
                    "\\degree": "^{\\circ}",
                    "\\cdotpm": "\\cdot\\text{m}",
                    "\\cdotp": "\\cdot"
                  }
                });
              } catch (err) {}

              // Prevent orphan punctuation (. , : ; ! ?) from dropping onto a separate line alone after any math
              try {
                var katexSpans = document.querySelectorAll('.katex');
                for (var j = 0; j < katexSpans.length; j++) {
                  var k = katexSpans[j];
                  if (k.nextSibling && k.nextSibling.nodeType === 3) {
                    var m = k.nextSibling.nodeValue.match(/^([.,;:!?])(\s*)/);
                    if (m) {
                      var wrapper = document.createElement('span');
                      wrapper.style.whiteSpace = 'nowrap';
                      wrapper.style.display = 'inline-block';
                      k.parentNode.insertBefore(wrapper, k);
                      wrapper.appendChild(k);
                      var punctNode = document.createTextNode(m[1]);
                      wrapper.appendChild(punctNode);
                      k.nextSibling.nodeValue = k.nextSibling.nodeValue.substring(m[0].length);
                    }
                  }
                }
              } catch (e) {}

              // Wrap only formulas that actually overflow container width in a scrollable wrapper
              try {
                var contentEl = document.getElementById('content');
                var cWidth = contentEl ? contentEl.clientWidth : 300;
                var allKatex = document.querySelectorAll('.katex');
                for (var kIdx = 0; kIdx < allKatex.length; kIdx++) {
                  var itemKatex = allKatex[kIdx];
                  if (itemKatex.closest && itemKatex.closest('.katex-display')) continue;
                  if (itemKatex.closest && itemKatex.closest('.katex-scroll-wrapper')) continue;

                  // If formula still exceeds container width, allow horizontal scrolling
                  var parentWidth = (itemKatex.parentElement && itemKatex.parentElement.clientWidth) ? itemKatex.parentElement.clientWidth : cWidth;
                  var maxAllowed = Math.min(cWidth, parentWidth);
                  if (itemKatex.scrollWidth > maxAllowed + 2) {
                    var scrollWrap = document.createElement('span');
                    scrollWrap.className = 'katex-scroll-wrapper';
                    itemKatex.parentNode.insertBefore(scrollWrap, itemKatex);
                    scrollWrap.appendChild(itemKatex);
                  }
                }
              } catch (e) {}

              collectScrollRects();
              postHeight();
            }

            window.__mathScrollEls = [];
            window.__setMathScroll = function(idx, x) {
              var el = window.__mathScrollEls && window.__mathScrollEls[idx];
              if (el) {
                el.scrollLeft = x;
              }
            };

            var lastRectsKey = '';
            function collectScrollRects() {
              try {
                var contentEl = document.getElementById('content');
                if (!contentEl) return;
                var contentRect = contentEl.getBoundingClientRect();
                var candidates = document.querySelectorAll('.katex-display, .katex-scroll-wrapper, table');
                var matched = [];
                var rects = [];

                for (var idx = 0; idx < candidates.length; idx++) {
                  var el = candidates[idx];
                  if (el.scrollWidth <= el.clientWidth + 2) continue;

                  var isNested = false;
                  for (var pIdx = 0; pIdx < matched.length; pIdx++) {
                    if (matched[pIdx].contains(el)) {
                      isNested = true;
                      break;
                    }
                  }
                  if (isNested) continue;

                  var r = el.getBoundingClientRect();
                  if (r.width <= 0 || r.height <= 0) continue;

                  matched.push(el);
                  rects.push({
                    top: Math.max(0, Math.floor(r.top - 4)),
                    left: Math.max(0, Math.floor(r.left)),
                    width: Math.ceil(r.width),
                    height: Math.ceil(r.height) + 8,
                    scrollWidth: Math.ceil(el.scrollWidth)
                  });
                }

                window.__mathScrollEls = matched;
                var key = JSON.stringify(rects);
                if (key !== lastRectsKey && window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                  lastRectsKey = key;
                  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'scrollRects', rects: rects }));
                }
              } catch (e) {}
            }

            function postHeight() {
              collectScrollRects();
              var content = document.getElementById('content');
              var h = 0;
              if (content) {
                var rect = content.getBoundingClientRect();
                h = Math.ceil(rect.height);
              }
              if (!h) {
                h = Math.max(
                  document.body.scrollHeight || 0,
                  document.documentElement.scrollHeight || 0
                );
              }
              if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'height', height: h + 6 }));
              }
            }

            var katexStarted = false;
            function startKaTeX() {
              if (katexStarted) return;
              katexStarted = true;
              renderKaTeX();
            }

            function normalizeSvgs() {
              document.querySelectorAll('#content svg').forEach(function(svg) {
                if (svg.closest && svg.closest('.katex')) return;
                if (!svg.getAttribute('viewBox')) {
                  var w = parseFloat(svg.getAttribute('width'));
                  var h = parseFloat(svg.getAttribute('height'));
                  if (w > 0 && h > 0) {
                    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
                  }
                }
                svg.removeAttribute('width');
                svg.removeAttribute('height');
                svg.style.width = '100%';
                svg.style.maxWidth = '100%';
                svg.style.height = 'auto';
              });
            }

            if (document.readyState === 'interactive' || document.readyState === 'complete') {
              normalizeSvgs();
              startKaTeX();
            } else {
              document.addEventListener('DOMContentLoaded', function() {
                normalizeSvgs();
                startKaTeX();
              });
            }

            window.addEventListener('load', function() {
              startKaTeX();
              postHeight();
            });

            if (window.ResizeObserver) {
              var ro = new ResizeObserver(function() {
                postHeight();
              });
              ro.observe(document.body);
            }

            setTimeout(function() {
              startKaTeX();
              postHeight();
            }, 100);

            document.addEventListener('click', function(e) {
              var img = e.target && e.target.closest ? e.target.closest('img') : null;
              if (img && img.src) {
                var r = img.getBoundingClientRect();
                if (r.width >= 24 && r.height >= 24 && window.ReactNativeWebView) {
                  e.preventDefault();
                  window.ReactNativeWebView.postMessage(JSON.stringify({
                    type: 'openImage',
                    payload: { src: img.src, alt: img.alt || '' }
                  }));
                  return;
                }
              }
              var svg = e.target && e.target.closest ? e.target.closest('svg') : null;
              if (svg && (!svg.closest || !svg.closest('.katex'))) {
                var sr = svg.getBoundingClientRect();
                if (sr.width >= 36 && sr.height >= 36 && window.ReactNativeWebView) {
                  e.preventDefault();
                  window.ReactNativeWebView.postMessage(JSON.stringify({
                    type: 'openImage',
                    payload: { svgHtml: svg.outerHTML, alt: 'Diagram' }
                  }));
                }
              }
            });
            setTimeout(postHeight, 300);
            setTimeout(postHeight, 800);
            setTimeout(postHeight, 1500);
          </script>
        </body>
      </html>
    `;
    }, [processedContent, effectiveFontSize, isQuestion, isOption, align, effectiveWeight, color]);

    // Fast-path: When there is no math, tables, images, or complex tags, render lightning-fast native Text
    // This avoids spawning costly Chromium WebView instances for simple text options and questions.
    if (!needsWebView) {
        if (!plainText || plainText.length === 0) {
            return null;
        }
        const textContent = (
            <Text
                style={{
                    color: color || (isQuestion ? '#0f172a' : '#1e293b'),
                    fontSize: effectiveFontSize,
                    fontWeight: String(effectiveWeight),
                    lineHeight: Math.round(effectiveFontSize * (isQuestion ? 1.55 : 1.45)),
                    textAlign: align === 'center' ? 'center' : 'left'
                }}
            >
                {plainText}
            </Text>
        );

        if (onOptionPress) {
            return (
                <TouchableOpacity onPress={onOptionPress} activeOpacity={0.7} style={[{ width: '100%', justifyContent: 'center' }, style]}>
                    {textContent}
                </TouchableOpacity>
            );
        }

        return (
            <View pointerEvents={pointerEvents} style={[{ width: '100%', justifyContent: 'center' }, style]}>
                {textContent}
            </View>
        );
    }

    // Defer heavy Chromium WebView mounting for far off-screen FlatList slides to avoid exceeding Android/iOS WebView pool limits
    if (deferWebView) {
        const preview = stripSimpleHtml(content);
        return (
            <View pointerEvents={pointerEvents} style={[{ width: '100%', minHeight, justifyContent: 'center' }, style]}>
                <Text
                    style={{
                        color: color || (isQuestion ? '#0f172a' : '#1e293b'),
                        fontSize: effectiveFontSize,
                        fontWeight: String(effectiveWeight),
                        lineHeight: Math.round(effectiveFontSize * (isQuestion ? 1.55 : 1.45)),
                        opacity: 0.75
                    }}
                    numberOfLines={4}
                >
                    {preview || ' '}
                </Text>
            </View>
        );
    }

    return (
        <View
            pointerEvents="box-none"
            style={{ width: '100%', overflow: 'hidden', position: 'relative' }}
        >
            <View pointerEvents={hasInteractiveMedia ? 'auto' : 'none'} style={{ width: '100%' }}>
                <WebView
                    key={`wv-${renderKey}`}
                    ref={webViewRef}
                    source={{ html: katexHtml }}
                    onMessage={onMessage}
                    onRenderProcessGone={() => setRenderKey(k => k + 1)}
                    onContentProcessDidTerminate={() => setRenderKey(k => k + 1)}
                    style={[{ width: '100%', height, backgroundColor: 'transparent' }, style]}
                    scrollEnabled={false}
                    nestedScrollEnabled={false}
                    overScrollMode="never"
                    showsVerticalScrollIndicator={false}
                    showsHorizontalScrollIndicator={false}
                    originWhitelist={['*']}
                    javaScriptEnabled={true}
                    domStorageEnabled={true}
                    cacheEnabled={true}
                    cacheMode={Platform.OS === 'android' ? 'LOAD_CACHE_ELSE_NETWORK' : undefined}
                    androidLayerType={Platform.OS === 'android' ? 'none' : 'hardware'}
                />
            </View>

            {/* Native horizontal scrollers overlaid ONLY on overflowing equations/tables so surrounding text keeps vertical + MCQ swipe gestures */}
            {scrollRects.map((rect, idx) => {
                const maxScrollWidth = Math.max(rect.scrollWidth, rect.width + 1);
                const showSwipeCue = !scrolledRects[idx];
                return (
                    <React.Fragment key={`math-scroll-${idx}-${rect.top}-${rect.width}`}>
                        <ScrollView
                            horizontal
                            nestedScrollEnabled={true}
                            showsHorizontalScrollIndicator={false}
                            overScrollMode="never"
                            bounces={false}
                            scrollEventThrottle={16}
                            style={{
                                position: 'absolute',
                                top: rect.top,
                                left: rect.left,
                                width: rect.width,
                                height: rect.height,
                                zIndex: 20,
                            }}
                            contentContainerStyle={{
                                width: maxScrollWidth,
                                height: rect.height,
                            }}
                            onTouchStart={() => {
                                if (onScrollStatusChange) onScrollStatusChange(true);
                            }}
                            onTouchEnd={() => {
                                if (onScrollStatusChange) onScrollStatusChange(false);
                            }}
                            onTouchCancel={() => {
                                if (onScrollStatusChange) onScrollStatusChange(false);
                            }}
                            onScrollBeginDrag={() => {
                                if (onScrollStatusChange) onScrollStatusChange(true);
                            }}
                            onScrollEndDrag={() => {
                                if (onScrollStatusChange) onScrollStatusChange(false);
                            }}
                            onMomentumScrollEnd={() => {
                                if (onScrollStatusChange) onScrollStatusChange(false);
                            }}
                            onScroll={(e) => {
                                const x = Math.round(e.nativeEvent.contentOffset.x);
                                if (x > 8 && !scrolledMaskRef.current[idx]) {
                                    scrolledMaskRef.current[idx] = true;
                                    setScrolledRects(prev => (prev[idx] ? prev : { ...prev, [idx]: true }));
                                }
                                if (lastScrollXRef.current[idx] === x) return;
                                lastScrollXRef.current[idx] = x;
                                webViewRef.current?.injectJavaScript(
                                    `window.__setMathScroll&&window.__setMathScroll(${idx},${x});true;`
                                );
                            }}
                        >
                            <View style={{ width: maxScrollWidth, height: rect.height, backgroundColor: 'transparent' }} />
                        </ScrollView>

                        {showSwipeCue && (
                            <View
                                pointerEvents="none"
                                style={{
                                    position: 'absolute',
                                    top: rect.top,
                                    left: rect.left,
                                    width: rect.width,
                                    height: rect.height,
                                    zIndex: 25,
                                    justifyContent: 'center',
                                    alignItems: 'flex-end',
                                }}
                            >
                                <View
                                    style={{
                                        position: 'absolute',
                                        top: 0,
                                        bottom: 0,
                                        right: 0,
                                        width: 34,
                                        backgroundColor: 'rgba(248, 250, 252, 0.42)',
                                    }}
                                />
                                <View
                                    style={{
                                        position: 'absolute',
                                        top: 0,
                                        bottom: 0,
                                        right: 0,
                                        width: 14,
                                        backgroundColor: 'rgba(248, 250, 252, 0.82)',
                                        borderRightWidth: 2,
                                        borderRightColor: 'rgba(59, 130, 246, 0.35)',
                                    }}
                                />
                                <View
                                    style={{
                                        backgroundColor: 'rgba(239, 246, 255, 0.94)',
                                        borderColor: '#bfdbfe',
                                        borderWidth: 1,
                                        borderRadius: 999,
                                        paddingHorizontal: 6,
                                        paddingVertical: 1.5,
                                        marginRight: 4,
                                        shadowColor: '#000',
                                        shadowOpacity: 0.06,
                                        shadowRadius: 2,
                                        elevation: 1,
                                    }}
                                >
                                    <Text style={{ fontSize: 10, fontWeight: '700', color: '#1d4ed8', letterSpacing: 0.2 }}>
                                        ⇄ Swipe
                                    </Text>
                                </View>
                            </View>
                        )}
                    </React.Fragment>
                );
            })}
        </View>
    );
};

export default MathWebView;
