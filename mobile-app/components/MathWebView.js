import React, { useState, useMemo, useEffect, useRef } from 'react';
import { WebView } from 'react-native-webview';
import { View, Text, TouchableOpacity, Platform, useWindowDimensions } from 'react-native';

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
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/p>\s*<p[^>]*>/gi, '\n')
        .replace(/<\/div>\s*<div[^>]*>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\r\n/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim();
};

const MathWebView = ({ content, style, onScrollStatusChange, onOptionPress, fontSize, isQuestion = false, isOption = false, align = 'left', fontWeight, color, pointerEvents = 'none' }) => {
    const { width: winWidth, height: winHeight } = useWindowDimensions();
    const isTablet = Math.min(winWidth, winHeight) >= 600 || winWidth >= 768;
    const defaultFontSize = isTablet ? 20 : 16;
    const effectiveFontSize = fontSize || defaultFontSize;
    const effectiveWeight = isQuestion || fontWeight ? (fontWeight || 600) : 400;

    const needsWebView = useMemo(() => requiresWebView(content), [content]);
    const plainText = useMemo(() => {
        if (needsWebView) return '';
        return stripSimpleHtml(content);
    }, [content, needsWebView]);

    const minHeight = style?.minHeight || (isTablet ? 26 : 20);
    const [height, setHeight] = useState(minHeight);
    const [hasHorizontalOverflow, setHasHorizontalOverflow] = useState(false);

    useEffect(() => {
        setHasHorizontalOverflow(false);
    }, [content]);

    const onMessage = (event) => {
        try {
            const data = JSON.parse(event.nativeEvent.data);
            if (data.type === 'height' && typeof data.height === 'number') {
                setHeight(Math.max(data.height, minHeight));
            } else if (data.type === 'overflow' && typeof data.hasOverflow === 'boolean') {
                setHasHorizontalOverflow(data.hasOverflow);
            } else if (data.type === 'mathScroll' && typeof data.active === 'boolean') {
                if (onScrollStatusChange) {
                    onScrollStatusChange(data.active);
                }
            } else if (data.type === 'tap') {
                if (onOptionPress) {
                    onOptionPress();
                }
            }
        } catch (e) { }
    };

    const katexHtml = useMemo(() => {
        let safeContent = content || '';

        // If content has plain newlines without HTML block tags, convert them to <br/>
        if (!/<(p|br|div|table|ul|ol|li)/i.test(safeContent)) {
            safeContent = safeContent.replace(/\r\n|\r|\n/g, '<br/>');
        }

        // Always enable KaTeX when WebView is rendered for rich math equations
        const hasMath = true;

        // Promote standalone paragraph formulas (<p>\( ... \)</p> or <div>\( ... \)</div>)
        // to display equations (\[ ... \]) so they get proper block display and dedicated horizontal scrolling.
        safeContent = safeContent.replace(/<p(\s*[^>]*)>\s*(?:<span[^>]*class=["']math-tex["'][^>]*>)?\s*\\\(([\s\S]*?)\\\)\s*(?:<\/span>)?\s*<\/p>/gi, (match, attrs, formula) => {
            return `<p${attrs}>\\[ ${formula.trim()} \\]</p>`;
        });
        safeContent = safeContent.replace(/<div(\s*[^>]*)>\s*(?:<span[^>]*class=["']math-tex["'][^>]*>)?\s*\\\(([\s\S]*?)\\\)\s*(?:<\/span>)?\s*<\/div>/gi, (match, attrs, formula) => {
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
          <!-- KaTeX CSS -->
          <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" crossorigin="anonymous">
          
          <!-- KaTeX JS & Auto-render extension -->
          <script src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js" crossorigin="anonymous"></script>
          <script src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js" crossorigin="anonymous"></script>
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
                  trust: true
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
                  if (itemKatex.scrollWidth > cWidth + 2) {
                    var scrollWrap = document.createElement('span');
                    scrollWrap.className = 'katex-scroll-wrapper';
                    itemKatex.parentNode.insertBefore(scrollWrap, itemKatex);
                    scrollWrap.appendChild(itemKatex);
                  }
                }
              } catch (e) {}

              checkHorizontalOverflow();
              postHeight();
            }

            var lastReportedOverflow = null;
            function checkHorizontalOverflow() {
              try {
                var overflowFound = false;
                var candidates = document.querySelectorAll('.katex-display, .katex-scroll-wrapper, table');
                for (var idx = 0; idx < candidates.length; idx++) {
                  if (candidates[idx].scrollWidth > candidates[idx].clientWidth + 2) {
                    overflowFound = true;
                    break;
                  }
                }
                if (!overflowFound) {
                  var c = document.getElementById('content');
                  if (c && c.scrollWidth > c.clientWidth + 2) {
                    overflowFound = true;
                  }
                }
                if (overflowFound !== lastReportedOverflow && window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                  lastReportedOverflow = overflowFound;
                  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'overflow', hasOverflow: overflowFound }));
                }
              } catch (e) {}
            }

            function postHeight() {
              checkHorizontalOverflow();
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

            window.addEventListener('load', function() {
              renderKaTeX();
              postHeight();
            });

            if (window.ResizeObserver) {
              var ro = new ResizeObserver(function() {
                postHeight();
              });
              ro.observe(document.body);
            }

            setTimeout(postHeight, 100);
            setTimeout(postHeight, 300);
            setTimeout(postHeight, 800);
            setTimeout(postHeight, 1500);

            // Handle touch detection for scrollable equations to prevent parent FlatList paging
            function findScrollableParent(target) {
              while (target && target !== document.body && target !== document.documentElement) {
                if (target.nodeType === 1 && target.scrollWidth > target.clientWidth + 2) {
                  var isMathBox = target.classList && (
                    target.classList.contains('katex-display') ||
                    target.classList.contains('katex-scroll-wrapper')
                  );
                  if (isMathBox || target.tagName === 'TABLE') {
                    return target;
                  }
                  var ox = window.getComputedStyle(target).overflowX;
                  if (ox === 'auto' || ox === 'scroll') {
                    return target;
                  }
                }
                target = target.parentNode;
              }
              return null;
            }

            var activeScrollElement = null;
            var touchStartX = 0;
            var touchStartY = 0;
            var touchStartTime = 0;
            var isTouchMoved = false;

            document.addEventListener('touchstart', function(e) {
              if (e.touches && e.touches.length === 1) {
                touchStartX = e.touches[0].clientX;
                touchStartY = e.touches[0].clientY;
                touchStartTime = Date.now();
                isTouchMoved = false;
              }
              activeScrollElement = findScrollableParent(e.target);
              if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                if (activeScrollElement) {
                  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'mathScroll', active: true }));
                } else if (lastReportedOverflow) {
                  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'mathScroll', active: false }));
                }
              }
            }, { passive: true });

            document.addEventListener('touchmove', function(e) {
              if (e.touches && e.touches.length === 1) {
                var dx = Math.abs(e.touches[0].clientX - touchStartX);
                var dy = Math.abs(e.touches[0].clientY - touchStartY);
                if (dx > 8 || dy > 8) {
                  isTouchMoved = true;
                }
              }
            }, { passive: true });

            document.addEventListener('touchend', function(e) {
              var duration = Date.now() - touchStartTime;
              // If user tapped without dragging, notify React Native to handle selection/double-tap
              if (!isTouchMoved && duration < 350) {
                if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'tap' }));
                }
              }
              if (activeScrollElement) {
                activeScrollElement = null;
                if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'mathScroll', active: false }));
                }
              }
            }, { passive: true });

            document.addEventListener('touchcancel', function() {
              isTouchMoved = false;
              if (activeScrollElement) {
                activeScrollElement = null;
                if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'mathScroll', active: false }));
                }
              }
            }, { passive: true });
          </script>
        </body>
      </html>
    `;
    }, [content, effectiveFontSize, isQuestion, isOption, align, effectiveWeight, color]);

    // Fast-path: When there is no math, tables, images, or complex tags, render lightning-fast native Text
    // This avoids spawning costly Chromium WebView instances for simple text options and questions.
    if (!needsWebView && plainText && plainText.length > 0) {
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

    const effectivePointerEvents = hasHorizontalOverflow ? 'auto' : pointerEvents;

    return (
        <View
            pointerEvents={effectivePointerEvents}
            style={{ width: '100%', overflow: 'hidden' }}
            onTouchStart={() => {
                if (hasHorizontalOverflow && onScrollStatusChange) {
                    onScrollStatusChange(true);
                }
            }}
            onTouchEnd={() => {
                if (hasHorizontalOverflow && onScrollStatusChange) {
                    onScrollStatusChange(false);
                }
            }}
        >
            <WebView
                source={{ html: katexHtml }}
                onMessage={onMessage}
                style={[{ width: '100%', height, backgroundColor: 'transparent' }, style]}
                scrollEnabled={false}
                nestedScrollEnabled={hasHorizontalOverflow}
                overScrollMode="never"
                showsVerticalScrollIndicator={false}
                showsHorizontalScrollIndicator={false}
                originWhitelist={['*']}
                javaScriptEnabled={true}
                domStorageEnabled={true}
                cacheEnabled={true}
                cacheMode={Platform.OS === 'android' ? 'LOAD_CACHE_ELSE_NETWORK' : undefined}
                androidLayerType={Platform.OS === 'android' ? 'software' : 'hardware'}
            />
        </View>
    );
};

export default MathWebView;
