const fs = require('fs');

function formatPersonNameCode() {
  return `function formatPersonName(name) {
    if (!name || typeof name !== 'string') return name;
    if (name.includes('@')) return name; // Don't format email addresses
    const trimmed = name.trim();
    if (!trimmed) return name;

    return trimmed
        .split(/\\s+/)
        .map(word => {
            if (word.includes('.')) {
                return word
                    .split('.')
                    .map(part => {
                        if (!part) return '';
                        if (part.length === 1) return part.toUpperCase();
                        return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
                    })
                    .join('.');
            }
            if (word.length === 1) {
                return word.toUpperCase();
            }
            if (/^(II|III|IV|VI|VII|VIII)$/i.test(word)) {
                return word.toUpperCase();
            }
            return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
        })
        .join(' ');
}
`;
}

// 1. Update next-app/app/api/members/route.js
const apiPath = 'next-app/app/api/members/route.js';
let apiCode = fs.readFileSync(apiPath, 'utf8');
if (!apiCode.includes('function formatPersonName')) {
  apiCode = formatPersonNameCode() + '\n' + apiCode;
  apiCode = apiCode.replace(
    "displayName: member.display_name || member.email || 'No Name',",
    "displayName: formatPersonName(member.display_name) || member.email || 'No Name',"
  );
  fs.writeFileSync(apiPath, apiCode, 'utf8');
  console.log('Successfully updated', apiPath);
}

// 2. Update next-app/components/MembersManagement.jsx
const compPath = 'next-app/components/MembersManagement.jsx';
let compCode = fs.readFileSync(compPath, 'utf8');
if (!compCode.includes('function formatPersonName')) {
  compCode = formatPersonNameCode() + '\n' + compCode;
  compCode = compCode.replace(
    "{member.displayName || 'Unknown Name'}",
    "{formatPersonName(member.displayName) || 'Unknown Name'}"
  );
  fs.writeFileSync(compPath, compCode, 'utf8');
  console.log('Successfully updated', compPath);
}
