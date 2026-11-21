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

    // Natural alphanumeric sorting
    const naturalSort = (a, b) => (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' });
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
