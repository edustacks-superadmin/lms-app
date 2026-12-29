import React, { useState, useMemo } from 'react';
import { View, Platform, Linking, useWindowDimensions } from 'react-native';
import { WebView } from 'react-native-webview';
import { useRouter } from 'expo-router';

/**
 * PostHtmlView
 * Renders rich HTML articles/posts (tables, gradients, grid cards, images, KaTeX)
 * with auto-calculated height and smooth responsive table scrolling on mobile.
 */
const PostHtmlView = ({ content, style, onLinkPress, onImagePress }) => {
    const { width: winWidth } = useWindowDimensions();
    const [height, setHeight] = useState(300);
    const router = useRouter();

    const handleUrl = (url) => {
        if (!url) return;
        const u = String(url).trim();
        const checkoutMatch = u.match(/\/(?:student\/)?checkout\?[^#]*productId=(\d+)/i);
        if (checkoutMatch) {
            router.push(`/checkout?productId=${checkoutMatch[1]}`);
            return;
        }
        const prodMatch = u.match(/\/(?:student\/)?store\/product\/(\d+)/i);
        if (prodMatch) {
            router.push(`/product/${prodMatch[1]}`);
            return;
        }
        const storeMatch = u.match(/maheshiesacademy\.edustacks\.co\.in\/(?:student\/)?store(\?[^#]*)?$/i);
        if (storeMatch) {
            router.push(`/store${storeMatch[1] || ''}`);
            return;
        }
        if (/maheshiesacademy\.edustacks\.co\.in\/questions-bank\/?$/i.test(u)) {
            router.push('/questions-bank');
            return;
        }
        if (/maheshiesacademy\.edustacks\.co\.in\/student\/exams\/?$/i.test(u)) {
            router.push('/(drawer)/home/exams');
            return;
        }
        const postMatch = u.match(/maheshiesacademy\.edustacks\.co\.in\/posts\/([^/?#]+)/i);
        if (postMatch) {
            router.push(`/posts/${postMatch[1]}`);
            return;
        }
        if (onLinkPress) {
            onLinkPress(u);
        } else {
            Linking.openURL(u).catch(() => {});
        }
    };

    const onMessage = (event) => {
        try {
            const data = JSON.parse(event.nativeEvent.data);
            if (data.type === 'height' && typeof data.height === 'number') {
                // Add a small safety padding to avoid clipping
                setHeight(Math.max(data.height + 15, 80));
            } else if (data.type === 'image' && data.src) {
                if (onImagePress) {
                    onImagePress(data.src);
                }
            } else if (data.type === 'link' && data.url) {
                handleUrl(data.url);
            }
        } catch (e) {}
    };

    const htmlDocument = useMemo(() => {
        const rawContent = (content || '')
            .replace(/\u00A0/g, ' ')
            .replace(/&nbsp;/g, ' ');

        return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <meta name="color-scheme" content="light">
  
  <!-- Inter Font -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  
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
      color: #334155;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 15.5px;
      line-height: 1.7;
      letter-spacing: -0.01em;
      word-wrap: break-word;
      overflow-wrap: break-word;
      overflow-x: hidden;
      overflow-y: hidden;
      -webkit-font-smoothing: antialiased;
    }

    #post-root {
      width: 100%;
      max-width: 100%;
      overflow-x: hidden;
    }

    /* Paragraphs and Headings */
    p {
      margin: 0 0 16px 0;
      line-height: 1.75;
      font-size: 15.5px;
      color: #334155;
    }
    h1 {
      font-size: 22px;
      font-weight: 800;
      margin: 18px 0 12px 0;
      line-height: 1.35;
      color: #0f172a;
    }
    h2 {
      font-size: 19px;
      font-weight: 700;
      margin: 16px 0 10px 0;
      line-height: 1.4;
      color: #1e293b;
    }
    h3 {
      font-size: 17.5px;
      font-weight: 700;
      margin: 15px 0 8px 0;
      line-height: 1.4;
      color: #1e293b;
    }
    h4 {
      font-size: 16px;
      font-weight: 700;
      margin: 12px 0 6px 0;
      color: #1e293b;
    }
    ul, ol {
      margin: 0 0 16px 0;
      padding-left: 24px;
      line-height: 1.75;
      color: #334155;
    }
    li {
      margin-bottom: 6px;
      padding-left: 4px;
    }

    /* Responsive Table Wrapper */
    .table-scroll-wrapper {
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      margin: 18px 0 24px 0;
      border: 1px solid #dee2e6;
      border-radius: 8px;
      box-shadow: 0 2px 6px rgba(0,0,0,0.04);
      background-color: #ffffff;
    }
    
    table {
      width: 100% !important;
      min-width: 480px; /* Ensures readable columns on narrow mobile screens */
      border-collapse: collapse !important;
      font-size: 14px !important;
      margin: 0 !important;
      background-color: #ffffff;
    }

    th, td {
      border: 1px solid #e2e8f0 !important;
      padding: 10px 12px !important;
      text-align: left;
      vertical-align: middle;
      font-size: 14px !important;
      line-height: 1.5 !important;
    }

    th {
      background-color: #f8fafc !important;
      font-weight: 700 !important;
      color: #1e293b !important;
    }

    /* Table Scrollbar */
    .table-scroll-wrapper::-webkit-scrollbar {
      height: 4px;
    }
    .table-scroll-wrapper::-webkit-scrollbar-thumb {
      background-color: #cbd5e1;
      border-radius: 4px;
    }

    /* Images */
    img {
      max-width: 100% !important;
      height: auto !important;
      border-radius: 8px;
      margin: 10px 0;
    }

    /* Links & Buttons */
    a {
      color: #2563eb;
      text-decoration: none;
    }

    /* Blockquotes */
    blockquote {
      border-left: 4px solid #3b82f6;
      padding-left: 14px;
      margin: 16px 0;
      color: #475569;
      font-style: italic;
    }

    /* Prevent grid clipping on mobile: single column stack if container is narrow */
    @media (max-width: 480px) {
      div[style*="display: grid"], div[style*="display:grid"] {
        display: flex !important;
        flex-direction: column !important;
      }
    }
  </style>
</head>
<body>
  <div id="post-root">${rawContent}</div>

  <script>
    // 1. Automatically wrap all <table> elements in scrollable wrappers
    try {
      var allTables = document.querySelectorAll('table');
      for (var i = 0; i < allTables.length; i++) {
        var tbl = allTables[i];
        if (!tbl.parentElement.classList.contains('table-scroll-wrapper')) {
          var wrap = document.createElement('div');
          wrap.className = 'table-scroll-wrapper';
          tbl.parentNode.insertBefore(wrap, tbl);
          wrap.appendChild(tbl);
        }
      }
    } catch (e) {}

    // 2. Intercept link & image clicks to send to React Native
    try {
      var links = document.querySelectorAll('a');
      for (var j = 0; j < links.length; j++) {
        links[j].addEventListener('click', function(e) {
          var href = this.getAttribute('href');
          if (href && !href.startsWith('#') && !href.startsWith('javascript:')) {
            e.preventDefault();
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'link', url: href }));
            }
          }
        });
      }
      var imgs = document.querySelectorAll('img');
      for (var k = 0; k < imgs.length; k++) {
        imgs[k].style.cursor = 'pointer';
        imgs[k].addEventListener('click', function(e) {
          if (this.closest && this.closest('a')) return;
          var src = this.getAttribute('src') || this.src;
          if (src && window.ReactNativeWebView) {
            e.preventDefault();
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'image', src: src }));
          }
        });
      }
    } catch (e) {}

    // 3. Dynamic height reporting
    function reportHeight() {
      var root = document.getElementById('post-root');
      var h = 0;
      if (root) {
        var rect = root.getBoundingClientRect();
        h = Math.ceil(rect.height);
      }
      if (!h) {
        h = Math.max(
          document.body.scrollHeight || 0,
          document.documentElement.scrollHeight || 0
        );
      }
      if (h > 0 && window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'height', height: h }));
      }
    }

    if (window.ResizeObserver) {
      new ResizeObserver(reportHeight).observe(document.body);
    }
    window.addEventListener('load', reportHeight);
    setTimeout(reportHeight, 50);
    setTimeout(reportHeight, 200);
    setTimeout(reportHeight, 600);
    setTimeout(reportHeight, 1500);
  </script>
</body>
</html>
`;
    }, [content]);

    return (
        <View style={[{ width: '100%', overflow: 'hidden' }, style]}>
            <WebView
                source={{ html: htmlDocument }}
                onMessage={onMessage}
                style={{ width: '100%', height, backgroundColor: '#ffffff' }}
                scrollEnabled={false}
                nestedScrollEnabled={false}
                overScrollMode="never"
                showsVerticalScrollIndicator={false}
                showsHorizontalScrollIndicator={false}
                originWhitelist={['*']}
                javaScriptEnabled={true}
                domStorageEnabled={true}
                androidLayerType="hardware"
                onShouldStartLoadWithRequest={(request) => {
                    if (request.url && request.url !== 'about:blank' && !request.url.startsWith('data:')) {
                        if (onLinkPress) {
                            onLinkPress(request.url);
                        } else {
                            Linking.openURL(request.url).catch(() => {});
                        }
                        return false;
                    }
                    return true;
                }}
            />
        </View>
    );
};

export default PostHtmlView;
