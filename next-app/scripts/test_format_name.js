function formatPersonName(name) {
    if (!name || typeof name !== 'string') return name;
    const trimmed = name.trim();
    if (!trimmed) return name;

    return trimmed
        .split(/\s+/)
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

const testCases = [
  'MONISHA M',
  'loganathan chinnadurai',
  'Peketi SANYASIRAO',
  'PARTHIBAN S',
  'Thaiyalnayagi K',
  'Praveen Kumar',
  'ramachandran s',
  'santhagnanaprakasam',
  'K. RAMESH',
  'm.karthik'
];

testCases.forEach(tc => {
  console.log(`${tc.padEnd(25)} -> ${formatPersonName(tc)}`);
});
