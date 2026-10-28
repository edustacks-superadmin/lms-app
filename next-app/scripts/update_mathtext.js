const fs = require('fs');

function updateMathText(filePath) {
  if (!fs.existsSync(filePath)) return;
  let code = fs.readFileSync(filePath, 'utf8');

  // Add stripTrailingEmptyHTML before const MathText
  if (!code.includes('stripTrailingEmptyHTML')) {
    const helper = `function stripTrailingEmptyHTML(html) {
    if (!html) return html;
    let s = html.trim();
    let prev;
    const trailingEmptyRegex = /(?:<p[^>]*>((?:(?!<p[\\s>])[\\s\\S])*?)<\\/p>|<div[^>]*>((?:(?!<div[\\s>])[\\s\\S])*?)<\\/div>|<br\\s*\\/?>)\\s*$/i;
    do {
        prev = s;
        const match = s.match(trailingEmptyRegex);
        if (match) {
            const inner = match[1] || match[2] || '';
            const textOnly = inner.replace(/<[^>]+>/g, '').replace(/&nbsp;|&#160;|\\u00A0|\\s/g, '');
            const hasImg = /<img\\b/i.test(inner);
            if (textOnly.length === 0 && !hasImg) {
                s = s.slice(0, match.index).trim();
            }
        }
    } while (s !== prev);
    return s;
}

`;
    code = code.replace(/const MathText = \(\{ children \}\) => \{/, helper + 'const MathText = ({ children }) => {');
    code = code.replace(/const text = String\(children \|\| ''\);/, 'const rawText = String(children || "");\n    const text = stripTrailingEmptyHTML(rawText);');
    
    // In processHTMLWithLatex: remove empty paragraph / div blocks
    const blockCleanup = `    const sanitized = sanitizeLatexInHTML(html);
    const temp = document.createElement('div');
    temp.innerHTML = sanitized;

    // Remove any empty paragraphs or divs (containing only whitespace/nbsp)
    const blocks = temp.querySelectorAll('p, div');
    blocks.forEach(el => {
        if (!el.querySelector('img, input, svg')) {
            const clean = el.textContent.replace(/[\\s\\u00A0]/g, '');
            if (clean.length === 0) {
                el.remove();
            }
        }
    });`;

    code = code.replace(/const sanitized = sanitizeLatexInHTML\(html\);[\r\n\s]+const temp = document\.createElement\('div'\);[\r\n\s]+temp\.innerHTML = sanitized;/, blockCleanup);

    fs.writeFileSync(filePath, code, 'utf8');
    console.log(`Updated ${filePath} successfully.`);
  } else {
    console.log(`${filePath} already has stripTrailingEmptyHTML.`);
  }
}

updateMathText('next-app/components/MathText.jsx');
updateMathText('src/components/MathText.jsx');
