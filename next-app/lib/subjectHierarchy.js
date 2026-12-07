/**
 * Builds a flattened, hierarchically-ordered list of subjects for select dropdowns.
 * Ensures child units immediately follow their parents, with clear indentation and icons.
 *
 * @param {Array} subjects - List of all raw subjects [{ id, name, parent_id, ... }]
 * @param {Object} options
 * @param {number|null} [options.excludeId] - Subject ID to exclude (and its descendants, to avoid cycles)
 * @param {string} [options.search] - Search/filter query
 * @param {boolean} [options.parentsOnly] - Only return top-level / parent subjects
 * @returns {Array} Flattened subjects with depth, parentPath, displayLabel, isRoot, hasChildren
 */
const ROMAN_VALUES = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };

function romanToInt(roman) {
    const s = String(roman || '').toUpperCase().trim();
    if (!/^[IVXLCDM]+$/.test(s)) return null;
    let total = 0;
    for (let i = 0; i < s.length; i++) {
        const cur = ROMAN_VALUES[s[i]];
        const next = ROMAN_VALUES[s[i + 1]] || 0;
        total += cur < next ? -cur : cur;
    }
    return total > 0 ? total : null;
}

function extractSubjectSortKey(name) {
    const s = String(name || '').trim();

    // 1. "Unit I", "Unit - 3", "540 Unit IV", "393 Unit VI"
    const unitMatch = s.match(/^(?:\d+\s+)?Unit\s*[-–]?\s*([IVXLCDM]+|\d+)\b/i);
    if (unitMatch) {
        const raw = unitMatch[1];
        const num = /^\d+$/.test(raw) ? parseInt(raw, 10) : romanToInt(raw);
        if (num != null) return [1, num, 0, ''];
    }

    // 2. "... (Unit 1)" or "... (Unit 10(A))"
    const parenUnit = s.match(/\(Unit\s*(\d+)(?:\(([A-Za-z])\))?\s*\)?$/i);
    if (parenUnit) {
        return [1, parseInt(parenUnit[1], 10), 0, (parenUnit[2] || '').toUpperCase()];
    }

    // 3. "1.", "10.", "1.1", "1.10", "10(A).", "1A.", "Section 2:"
    const numMatch = s.match(/^(?:Section\s+)?(\d+)(?:\.(\d+))?(?:\(([A-Za-z])\)|([A-Za-z]))?(?:\s*[.):\-]|\s+)/i);
    if (numMatch) {
        return [
            2,
            parseInt(numMatch[1], 10),
            numMatch[2] ? parseInt(numMatch[2], 10) : 0,
            (numMatch[3] || numMatch[4] || '').toUpperCase(),
        ];
    }

    return null;
}

export function compareSubjectNames(aName, bName) {
    const a = String(aName || '');
    const b = String(bName || '');
    const ka = extractSubjectSortKey(a);
    const kb = extractSubjectSortKey(b);

    if (ka && kb) {
        for (let i = 1; i < 4; i++) {
            if (ka[i] !== kb[i]) {
                if (typeof ka[i] === 'number' && typeof kb[i] === 'number') {
                    return ka[i] - kb[i];
                }
                return String(ka[i]).localeCompare(String(kb[i]));
            }
        }
    }
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

export function buildSubjectTreeOptions(subjects = [], options = {}) {
    const { excludeId = null, search = '', parentsOnly = false } = options;

    if (!Array.isArray(subjects) || subjects.length === 0) return [];

    // Map all subjects
    const map = new Map();
    subjects.forEach(s => {
        map.set(s.id, { ...s, children: [] });
    });

    // Find all descendant IDs if excludeId is provided (to prevent circular nesting)
    const excludedIds = new Set();
    if (excludeId != null) {
        excludedIds.add(Number(excludeId));
        const findDescendants = (parentId) => {
            for (const s of subjects) {
                if (s.parent_id === parentId && !excludedIds.has(s.id)) {
                    excludedIds.add(s.id);
                    findDescendants(s.id);
                }
            }
        };
        findDescendants(Number(excludeId));
    }

    // Separate roots & link children
    const roots = [];
    subjects.forEach(s => {
        if (excludedIds.has(s.id)) return;
        const node = map.get(s.id);
        if (!node) return;

        if (s.parent_id && map.has(s.parent_id) && !excludedIds.has(s.parent_id)) {
            map.get(s.parent_id).children.push(node);
        } else {
            roots.push(node);
        }
    });

    // Natural + Roman-numeral sorting
    const naturalSort = (a, b) => compareSubjectNames(a.name, b.name);
    roots.sort(naturalSort);

    const sortChildren = (node) => {
        node.children.sort(naturalSort);
        node.children.forEach(sortChildren);
    };
    roots.forEach(sortChildren);

    // Flatten tree in DFS order (Parent immediately followed by its children)
    const flattened = [];
    const traverse = (node, depth, parentPath = '') => {
        const isRoot = depth === 0;
        const hasChildren = node.children.length > 0;
        const indent = isRoot ? '' : '\u00A0\u00A0\u00A0\u00A0'.repeat(depth) + '↳ ';
        const icon = isRoot ? (hasChildren ? '📁 ' : '📄 ') : '';

        flattened.push({
            id: node.id,
            name: node.name,
            parent_id: node.parent_id,
            description: node.description,
            parentPath,
            depth,
            isRoot,
            hasChildren,
            displayLabel: `${indent}${icon}${node.name}`
        });

        if (!parentsOnly) {
            const currentPath = parentPath ? `${parentPath} > ${node.name}` : node.name;
            node.children.forEach(child => traverse(child, depth + 1, currentPath));
        }
    };

    roots.forEach(root => traverse(root, 0, ''));

    // Filter by search query if provided
    if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        return flattened.filter(item => {
            return (item.name || '').toLowerCase().includes(q) ||
                   (item.parentPath || '').toLowerCase().includes(q);
        }).map(item => ({
            ...item,
            displayLabel: item.parentPath
                ? `${item.name} (${item.parentPath})`
                : (item.isRoot ? `📁 ${item.name}` : `↳ ${item.name}`)
        }));
    }

    return flattened;
}
