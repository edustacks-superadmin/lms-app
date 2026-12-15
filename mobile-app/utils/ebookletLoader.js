import { supabase } from '../lib/supabase';
import { getApiUrl } from '../config/organization';

let cachedSubjectsList = null;

export function parseEBookletConfig(content) {
    let folderIds = [];
    let subjectId = null;
    let topic = null;

    const rawConfig = String(content?.url || content?.description || '').trim();
    try {
        if (rawConfig.startsWith('{')) {
            const cfg = JSON.parse(rawConfig);
            if (Array.isArray(cfg.folder_ids)) folderIds = cfg.folder_ids.map(Number).filter((n) => !isNaN(n));
            else if (cfg.folder_id) folderIds = [parseInt(cfg.folder_id, 10)].filter((n) => !isNaN(n));
            if (cfg.subject_id) subjectId = parseInt(cfg.subject_id, 10);
            if (cfg.topic) topic = cfg.topic;
        } else if (rawConfig.includes('folders=') || rawConfig.includes('subject=')) {
            const qs = rawConfig.replace(/^[a-zA-Z0-9]+:\/\//, '').replace(/^[^?]*\?/, '');
            const params = new URLSearchParams(qs);
            const fStr = params.get('folders') || params.get('folder_ids');
            if (fStr) folderIds = fStr.split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => !isNaN(n));
            const sStr = params.get('subject') || params.get('subject_id');
            if (sStr) subjectId = parseInt(sStr, 10);
            topic = params.get('topic');
        } else {
            const match = rawConfig.match(/\d+/);
            if (match) folderIds = [parseInt(match[0], 10)];
        }
    } catch {
        // Ignore parse error
    }

    return { folderIds, subjectId, topic };
}

async function fetchBatchQuestions({
    folderIds,
    offset,
    limit,
    folderNameMap,
    subjectMap,
    bookmarkedSet,
}) {
    const { data: items, error } = await supabase
        .from('question_folder_items')
        .select(`
            folder_id,
            question_id,
            position,
            questions!inner (
                id,
                question_text,
                explanation,
                difficulty_level,
                subject_id,
                question_options (
                    id,
                    option_label,
                    option_text,
                    is_correct,
                    option_order
                )
            )
        `)
        .in('folder_id', folderIds)
        .order('folder_id', { ascending: true })
        .order('position', { ascending: true })
        .range(offset, offset + limit - 1);

    if (error) throw error;
    if (!items || items.length === 0) return [];

    return items.map((item) => {
        const q = item.questions;
        const subj = q.subject_id ? subjectMap.get(q.subject_id) : null;
        const parentSubj = subj?.parent_id ? subjectMap.get(subj.parent_id) : null;
        const sortedOpts = (q.question_options || [])
            .slice()
            .sort((a, b) => (a.option_order ?? 0) - (b.option_order ?? 0))
            .map((o) => ({
                id: o.id,
                label: o.option_label,
                text: o.option_text,
                is_correct: o.is_correct,
            }));

        return {
            id: q.id,
            original_folder_id: item.folder_id,
            folder_name: folderNameMap.get(item.folder_id) || `Folder ${item.folder_id}`,
            original_position: item.position,
            question_text: q.question_text,
            explanation: q.explanation || '',
            difficulty: q.difficulty_level || 'medium',
            subject: subj?.name || 'General',
            subject_id: subj?.id || null,
            parent_subject: parentSubj?.name || null,
            parent_subject_id: subj?.parent_id || null,
            is_bookmarked: bookmarkedSet.has(q.id),
            options: sortedOpts,
        };
    });
}

function deduplicateAndNumber(rawList, folderIds, subjectFilterIds, topicFilter) {
    const folderIndexMap = new Map(folderIds.map((id, idx) => [id, idx]));
    const sorted = rawList.slice().sort((a, b) => {
        const fA = folderIndexMap.get(a.original_folder_id) ?? 9999;
        const fB = folderIndexMap.get(b.original_folder_id) ?? 9999;
        if (fA !== fB) return fA - fB;
        return (a.original_position ?? 0) - (b.original_position ?? 0);
    });

    const seen = new Set();
    const out = [];
    const topicLower = topicFilter ? topicFilter.trim().toLowerCase() : '';

    for (const q of sorted) {
        if (seen.has(q.id)) continue;
        seen.add(q.id);

        if (subjectFilterIds && subjectFilterIds.size > 0) {
            if (!subjectFilterIds.has(q.subject_id) && !subjectFilterIds.has(q.parent_subject_id)) {
                continue;
            }
        }
        if (topicLower) {
            const hay = `${q.question_text || ''} ${q.explanation || ''}`.toLowerCase();
            if (!hay.includes(topicLower)) continue;
        }

        out.push({
            ...q,
            position: out.length + 1,
        });
    }
    return out;
}

/**
 * Progressively loads E-Booklet questions directly from Supabase:
 * - Renders the first 35 questions in ~300-500ms via onBatch
 * - Continues loading remaining batches of 250 in the background
 */
export async function loadEBookletProgressively({
    content,
    memberId,
    onBatch,
    onDone,
    isCancelled,
}) {
    const { folderIds, subjectId, topic } = parseEBookletConfig(content);
    if (folderIds.length === 0) {
        throw new Error('No question folders specified');
    }

    // Fast Path: 2-phase load via server-cached /api/student/ebooklet (instant Page 1 + 1 background sync)
    try {
        const params = new URLSearchParams();
        if (content?.id) params.append('contentId', String(content.id));
        params.append('folders', folderIds.join(','));
        if (subjectId) params.append('subjectId', String(subjectId));
        if (topic) params.append('topic', String(topic));
        if (memberId) params.append('memberId', String(memberId));

        const firstRes = await fetch(getApiUrl(`/api/student/ebooklet?${params.toString()}&limit=30&offset=0`));
        if (firstRes.ok) {
            const firstJson = await firstRes.json();
            if (isCancelled?.()) return;
            const firstQs = Array.isArray(firstJson?.questions) ? firstJson.questions : [];
            const hasMore = Boolean(firstJson?.hasMore);
            onBatch?.(firstQs, !hasMore);

            if (!hasMore) {
                onDone?.(firstQs);
                return;
            }

            const fullRes = await fetch(getApiUrl(`/api/student/ebooklet?${params.toString()}`));
            if (fullRes.ok) {
                const fullJson = await fullRes.json();
                if (isCancelled?.()) return;
                const allQs = Array.isArray(fullJson?.questions) ? fullJson.questions : firstQs;
                onBatch?.(allQs, true);
                onDone?.(allQs);
                return;
            }
        }
    } catch {
        // Fall back to direct Supabase progressive loader below
    }

    // Fallback: direct Supabase queries
    const [foldersRes, subjectsData, bookmarksRes] = await Promise.all([
        supabase.from('question_folders').select('id, name').in('id', folderIds),
        cachedSubjectsList
            ? Promise.resolve(cachedSubjectsList)
            : supabase.from('subjects').select('id, name, parent_id').then((r) => {
                if (r.data) cachedSubjectsList = r.data;
                return r.data || [];
            }),
        memberId
            ? supabase.from('bookmarks').select('question_id').eq('member_id', memberId)
            : Promise.resolve([]),
    ]);

    const folderNameMap = new Map((foldersRes.data || []).map((f) => [f.id, f.name]));
    const subjectMap = new Map((subjectsData || []).map((s) => [s.id, s]));
    const bookmarksArr = Array.isArray(bookmarksRes) ? bookmarksRes : (bookmarksRes?.data || []);
    const bookmarkedSet = new Set(bookmarksArr.map((b) => b.question_id));

    let subjectFilterIds = null;
    if (subjectId && !isNaN(subjectId)) {
        subjectFilterIds = new Set([subjectId]);
        for (const s of subjectsData || []) {
            if (s.parent_id === subjectId) subjectFilterIds.add(s.id);
        }
    }

    const accumulated = [];
    const FIRST_BATCH = 20;
    const NEXT_BATCH = 500;

    // 1. Fast first batch
    const firstRows = await fetchBatchQuestions({
        folderIds,
        offset: 0,
        limit: FIRST_BATCH,
        folderNameMap,
        subjectMap,
        bookmarkedSet,
    });
    if (isCancelled?.()) return;

    accumulated.push(...firstRows);
    let numbered = deduplicateAndNumber(accumulated, folderIds, subjectFilterIds, topic);
    onBatch?.(numbered, firstRows.length < FIRST_BATCH);

    if (firstRows.length < FIRST_BATCH) {
        onDone?.(numbered);
        return;
    }

    // 2. Background remaining batches (only re-render once all remaining are collected)
    let offset = FIRST_BATCH;
    while (!isCancelled?.()) {
        const rows = await fetchBatchQuestions({
            folderIds,
            offset,
            limit: NEXT_BATCH,
            folderNameMap,
            subjectMap,
            bookmarkedSet,
        });
        if (isCancelled?.()) return;

        if (rows.length === 0) break;
        accumulated.push(...rows);
        offset += rows.length;
        if (rows.length < NEXT_BATCH) break;
    }

    if (!isCancelled?.()) {
        numbered = deduplicateAndNumber(accumulated, folderIds, subjectFilterIds, topic);
        onBatch?.(numbered, true);
        onDone?.(numbered);
    }
}
