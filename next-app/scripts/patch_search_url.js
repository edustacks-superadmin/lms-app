const fs = require('fs');

// 1. Update next-app/components/ExamList.jsx
function patchNextExamList() {
  const p = 'next-app/components/ExamList.jsx';
  let code = fs.readFileSync(p, 'utf8');

  // Replace searchQuery state declaration
  code = code.replace(
    "const [searchQuery, setSearchQuery] = useState('');\r\n    const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');",
    `const initialSearch = searchParams.get('search') || searchParams.get('q') || '';\r\n    const [searchQuery, setSearchQuery] = useState(initialSearch);\r\n    const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(initialSearch);`
  );
  // Also try LF
  code = code.replace(
    "const [searchQuery, setSearchQuery] = useState('');\n    const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');",
    `const initialSearch = searchParams.get('search') || searchParams.get('q') || '';\n    const [searchQuery, setSearchQuery] = useState(initialSearch);\n    const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(initialSearch);`
  );

  // Replace Debounce Search effect to sync with URL
  const oldDebounce = `    // Debounce Search
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearchQuery(searchQuery);
        }, 500);

        return () => clearTimeout(timer);
    }, [searchQuery]);`;

  const newDebounce = `    // Sync state when URL search parameter changes externally
    useEffect(() => {
        const urlSearch = searchParams.get('search') || searchParams.get('q') || '';
        if (urlSearch !== searchQuery) {
            setSearchQuery(urlSearch);
            setDebouncedSearchQuery(urlSearch);
        }
    }, [searchParams]);

    // Debounce Search & sync to URL
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearchQuery(searchQuery);

            const currentUrlSearch = searchParams.get('search') || searchParams.get('q') || '';
            const trimmed = searchQuery.trim();
            if (trimmed !== currentUrlSearch) {
                const params = new URLSearchParams(searchParams.toString());
                if (trimmed) {
                    params.set('search', trimmed);
                    params.delete('q');
                } else {
                    params.delete('search');
                    params.delete('q');
                }
                params.set('page', '1');
                setCurrentPage(1);
                router.replace(\`\${pathname}?\${params.toString()}\`, { scroll: false });
            }
        }, 400);

        return () => clearTimeout(timer);
    }, [searchQuery]);`;

  if (code.includes('// Debounce Search')) {
    // Normalise line endings for replace
    code = code.replace(/\r\n/g, '\n');
    code = code.replace(oldDebounce.replace(/\r\n/g, '\n'), newDebounce.replace(/\r\n/g, '\n'));
    fs.writeFileSync(p, code, 'utf8');
    console.log('Successfully patched', p);
  } else {
    console.log('Debounce block not found in', p);
  }
}

// 2. Update next-app/app/api/exams/route.js
function patchApiExams() {
  const p = 'next-app/app/api/exams/route.js';
  let code = fs.readFileSync(p, 'utf8');
  code = code.replace(
    "const search = searchParams.get('search') || '';",
    "const search = searchParams.get('search') || searchParams.get('q') || '';"
  );
  fs.writeFileSync(p, code, 'utf8');
  console.log('Successfully patched', p);
}

// 3. Update src/components/ExamList.jsx
function patchSrcExamList() {
  const p = 'src/components/ExamList.jsx';
  if (!fs.existsSync(p)) return;
  let code = fs.readFileSync(p, 'utf8');
  code = code.replace(/\r\n/g, '\n');

  code = code.replace(
    "const [searchQuery, setSearchQuery] = useState('');",
    `const initialSearch = searchParams.get('search') || searchParams.get('q') || '';\n    const [searchQuery, setSearchQuery] = useState(initialSearch);`
  );

  const syncHook = `
    // Sync state when URL search parameter changes externally
    useEffect(() => {
        const urlSearch = searchParams.get('search') || searchParams.get('q') || '';
        if (urlSearch !== searchQuery) {
            setSearchQuery(urlSearch);
        }
    }, [searchParams]);

    // Sync debounced search to URL
    useEffect(() => {
        const timer = setTimeout(() => {
            const currentSearch = searchParams.get('search') || searchParams.get('q') || '';
            const trimmed = searchQuery.trim();
            if (trimmed !== currentSearch) {
                const nextParams = new URLSearchParams(searchParams);
                if (trimmed) {
                    nextParams.set('search', trimmed);
                    nextParams.delete('q');
                } else {
                    nextParams.delete('search');
                    nextParams.delete('q');
                }
                nextParams.set('page', '1');
                setSearchParams(nextParams, { replace: true });
            }
        }, 400);
        return () => clearTimeout(timer);
    }, [searchQuery]);
`;

  if (!code.includes('Sync debounced search to URL')) {
    code = code.replace(
      "const itemsPerPage = isNaN(perPageFromUrl) || perPageFromUrl < 1 ? 20 : perPageFromUrl;",
      "const itemsPerPage = isNaN(perPageFromUrl) || perPageFromUrl < 1 ? 20 : perPageFromUrl;\n" + syncHook
    );
    fs.writeFileSync(p, code, 'utf8');
    console.log('Successfully patched', p);
  }
}

patchNextExamList();
patchApiExams();
patchSrcExamList();
