import { cache } from 'react';
import katex from 'katex';
import { supabase, supabaseAdmin } from './supabase';
import prisma from './prisma';
import { formatQuestionHtml } from './formatQuestionHtml';
import { normalizeStructuredExplanationHtml } from './explanationFormatter';
import { compareSubjectNames } from './subjectHierarchy';

function getDb() {
    return supabaseAdmin || supabase;
}

const HTML_ENTITY_MAP = {
    '&nbsp;': ' ',
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&apos;': "'",
    '&ndash;': '–',
    '&mdash;': '—',
    '&deg;': '°',
    '&times;': '×',
    '&divide;': '÷',
    '&plusmn;': '±',
};

export function decodeHtmlEntitiesBasic(str) {
    if (!str || typeof str !== 'string') return '';
    return str
        .replace(/&(nbsp|amp|lt|gt|quot|#39|apos|ndash|mdash|deg|times|divide|plusmn);/gi, (m) => HTML_ENTITY_MAP[m.toLowerCase()] || m)
        .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(parseInt(num, 10)))
        .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

export function stripHtmlAndLatex(raw) {
    if (!raw || typeof raw !== 'string') return '';
    let text = raw
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<\/?(p|div|li|tr|td|th|h[1-6]|blockquote)[^>]*>/gi, ' ')
        .replace(/<[^>]+>/g, ' ');
    text = decodeHtmlEntitiesBasic(text);
    return text
        .replace(/\$\$/g, ' ')
        .replace(/\$/g, '')
        .replace(/\\[\(\)\[\],;:!]/g, ' ')
        .replace(/\\(?:text|mathrm|mathbf|textbf|textit|operatorname)\{([^}]*)\}/g, '$1')
        .replace(/\\times/g, '×')
        .replace(/\\div/g, '/')
        .replace(/\\pm/g, '±')
        .replace(/\\circ/g, '°')
        .replace(/\\[a-zA-Z]+/g, ' ')
        .replace(/[{}^_]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function slugifyText(text, maxLength = 65) {
    const clean = stripHtmlAndLatex(text)
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, ' ')
        .trim()
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');

    if (!clean) return '';
    if (clean.length <= maxLength) return clean.replace(/^-+|-+$/g, '');

    const sliced = clean.slice(0, maxLength);
    const lastDash = sliced.lastIndexOf('-');
    const trimmed = lastDash > 20 ? sliced.slice(0, lastDash) : sliced;
    return trimmed.replace(/^-+|-+$/g, '');
}

export function buildQuestionSlug(questionText, id) {
    const base = slugifyText(questionText, 65) || 'question';
    return `${base}--${id}`;
}

export function buildEntitySlug(name, id, fallback = 'topic') {
    const base = slugifyText(name, 60) || fallback;
    return `${base}--${id}`;
}

export function extractIdFromSlug(slugParam) {
    if (!slugParam) return null;
    const str = String(slugParam).trim();
    if (/^\d+$/.test(str)) return parseInt(str, 10);
    const idx = str.lastIndexOf('--');
    if (idx === -1) return null;
    const idPart = str.slice(idx + 2);
    if (!/^\d+$/.test(idPart)) return null;
    return parseInt(idPart, 10);
}

/**
 * Renders HTML + LaTeX ($...$, $$...$$, \(...\), \[...\]) on the server using KaTeX.
 */
export function renderRichQuestionHtml(rawHtml, { isExplanation = false } = {}) {
    if (!rawHtml || typeof rawHtml !== 'string') return '';

    let html = isExplanation
        ? normalizeStructuredExplanationHtml(rawHtml)
        : formatQuestionHtml(rawHtml);

    // Replace display math \[...\] and $$...$$ first
    html = html.replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => {
        try {
            return `<div class="my-2 overflow-x-auto">${katex.renderToString(decodeHtmlEntitiesBasic(tex).trim(), {
                displayMode: true,
                throwOnError: false,
                strict: false,
            })}</div>`;
        } catch {
            return _;
        }
    });

    html = html.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => {
        try {
            return `<div class="my-2 overflow-x-auto">${katex.renderToString(decodeHtmlEntitiesBasic(tex).trim(), {
                displayMode: true,
                throwOnError: false,
                strict: false,
            })}</div>`;
        } catch {
            return _;
        }
    });

    // Replace inline math \(...\) and $...$
    html = html.replace(/\\\(([\s\S]+?)\\\)/g, (_, tex) => {
        try {
            return katex.renderToString(decodeHtmlEntitiesBasic(tex).trim(), {
                displayMode: false,
                throwOnError: false,
                strict: false,
            });
        } catch {
            return _;
        }
    });

    html = html.replace(/\$([^\n$<>]{1,400}?)\$/g, (match, tex) => {
        // Avoid accidental currency like $100
        if (/^\d[\d,.\s]*$/.test(tex.trim())) return match;
        try {
            return katex.renderToString(decodeHtmlEntitiesBasic(tex).trim(), {
                displayMode: false,
                throwOnError: false,
                strict: false,
            });
        } catch {
            return match;
        }
    });

    return html;
}

export const getPublicQuestionById = cache(async function getPublicQuestionById(questionId, instituteId = 10) {
    const db = getDb();
    if (!db || !questionId) return null;

    let qQuery = db
        .from('questions')
        .select('id, question_text, explanation, subject_id, difficulty_level, question_type, created_at, updated_at, institute_id, seo_indexable')
        .eq('id', questionId);

    if (instituteId) {
        qQuery = qQuery.eq('institute_id', instituteId);
    }

    const { data: question, error } = await qQuery.maybeSingle();
    if (error || !question) return null;

    // Fetch options, subject, folder attribution, and related questions in parallel
    const [optionsRes, subjectRes, folderItemRes, relatedRes, productsRes] = await Promise.all([
        db
            .from('question_options')
            .select('id, option_label, option_text, is_correct, option_order')
            .eq('question_id', question.id)
            .order('option_order', { ascending: true }),
        question.subject_id
            ? db.from('subjects').select('id, name, parent_id').eq('id', question.subject_id).maybeSingle()
            : Promise.resolve({ data: null }),
        db
            .from('question_folder_items')
            .select('folder_id, position, question_folders(id, name, description)')
            .eq('question_id', question.id)
            .limit(3),
        question.subject_id
            ? db
                .from('questions')
                .select('id, question_text')
                .eq('subject_id', question.subject_id)
                .eq('seo_indexable', true)
                .neq('id', question.id)
                .order('id', { ascending: false })
                .limit(8)
            : Promise.resolve({ data: [] }),
        db
            .from('products')
            .select('id, title, slug, price, offer_price, thumbnail_url, category')
            .eq('institute_id', question.institute_id || instituteId || 10)
            .eq('is_active', true)
            .order('id', { ascending: false })
            .limit(12),
    ]);

    const subject = subjectRes?.data || null;
    let parentSubject = null;
    if (subject?.parent_id) {
        const { data: parent } = await db
            .from('subjects')
            .select('id, name')
            .eq('id', subject.parent_id)
            .maybeSingle();
        parentSubject = parent || null;
    }

    const sortedOptions = (optionsRes?.data || []).slice().sort((a, b) => {
        const orderDiff = (a.option_order || 0) - (b.option_order || 0);
        if (orderDiff !== 0) return orderDiff;
        return (a.option_label || '').localeCompare(b.option_label || '');
    });

    const folders = (folderItemRes?.data || [])
        .map((item) => item.question_folders)
        .filter(Boolean);

    // Prioritize products matching subject keywords if possible
    const allProducts = productsRes?.data || [];
    const subjectKeywords = `${parentSubject?.name || ''} ${subject?.name || ''}`
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 3);

    const scoredProducts = allProducts
        .map((p) => {
            const hay = `${p.title || ''} ${p.category || ''}`.toLowerCase();
            const hits = subjectKeywords.reduce((acc, kw) => acc + (hay.includes(kw) ? 1 : 0), 0);
            return { ...p, _score: hits };
        })
        .sort((a, b) => b._score - a._score)
        .slice(0, 3);

    return {
        ...question,
        options: sortedOptions,
        subject,
        parentSubject,
        folders,
        relatedQuestions: relatedRes?.data || [],
        suggestedProducts: scoredProducts,
    };
});

export const getPublicSubjectsDirectory = cache(async function getPublicSubjectsDirectory(instituteId = 10) {
    const db = getDb();
    if (!db) return [];

    let query = db
        .from('subjects')
        .select('id, name, parent_id, description')
        .order('name', { ascending: true });

    if (instituteId) {
        query = query.eq('institute_id', instituteId);
    }

    const { data: subjects } = await query;
    const list = subjects || [];

    // Attach question counts per subject in a single SQL GROUP BY
    let countMap = new Map();
    try {
        const whereClause = instituteId
            ? { institute_id: Number(instituteId), subject_id: { not: null } }
            : { subject_id: { not: null } };
        const grouped = await prisma.questions.groupBy({
            by: ['subject_id'],
            where: whereClause,
            _count: { id: true },
        });
        grouped.forEach((g) => {
            if (g.subject_id != null) {
                countMap.set(Number(g.subject_id), Number(g._count?.id || 0));
            }
        });
    } catch (err) {
        console.error('Error counting questions per subject:', err);
    }

    return list.map((s) => ({
        ...s,
        questionCount: countMap.get(Number(s.id)) || 0,
    }));
});

export const getPublicSubjectQuestions = cache(async function getPublicSubjectQuestions(subjectId, instituteId = 10, page = 1, pageSize = 25) {
    const db = getDb();
    if (!db || !subjectId) return { subject: null, parentSubject: null, questions: [], total: 0 };

    const { data: subject } = await db
        .from('subjects')
        .select('id, name, parent_id, description')
        .eq('id', subjectId)
        .maybeSingle();

    if (!subject) return { subject: null, parentSubject: null, questions: [], total: 0 };

    let parentSubject = null;
    if (subject.parent_id) {
        const { data: p } = await db
            .from('subjects')
            .select('id, name')
            .eq('id', subject.parent_id)
            .maybeSingle();
        parentSubject = p || null;
    }

    // Include all descendant subjects recursively (sections -> sub-topics, etc.)
    let allSubjectsQuery = db.from('subjects').select('id, name, parent_id');
    if (instituteId) {
        allSubjectsQuery = allSubjectsQuery.eq('institute_id', instituteId);
    }
    const { data: allSubjects } = await allSubjectsQuery;

    const childrenMap = new Map();
    (allSubjects || []).forEach((s) => {
        if (s.parent_id != null) {
            if (!childrenMap.has(s.parent_id)) childrenMap.set(s.parent_id, []);
            childrenMap.get(s.parent_id).push(s);
        }
    });

    const childSubjects = (childrenMap.get(subject.id) || [])
        .map((c) => ({ id: c.id, name: c.name }))
        .sort((a, b) => compareSubjectNames(a.name, b.name));

    const subjectIds = [];
    const seenIds = new Set();
    const queue = [subject.id];
    while (queue.length > 0) {
        const cur = queue.shift();
        if (seenIds.has(cur)) continue;
        seenIds.add(cur);
        subjectIds.push(cur);
        for (const child of childrenMap.get(cur) || []) {
            if (!seenIds.has(child.id)) queue.push(child.id);
        }
    }

    const from = Math.max(0, (page - 1) * pageSize);
    const to = from + pageSize - 1;

    let qQuery = db
        .from('questions')
        .select('id, question_text, difficulty_level, created_at', { count: 'exact' })
        .in('subject_id', subjectIds)
        .order('id', { ascending: false })
        .range(from, to);

    if (instituteId) {
        qQuery = qQuery.eq('institute_id', instituteId);
    }

    const { data: questions, count } = await qQuery;

    return {
        subject,
        parentSubject,
        childSubjects: childSubjects || [],
        questions: questions || [],
        total: count || 0,
    };
});

export async function getPublicFoldersList(instituteId = 10, limit = 100) {
    const db = getDb();
    if (!db) return [];

    let query = db
        .from('question_folders')
        .select('id, name, description, created_at')
        .order('id', { ascending: false })
        .limit(limit);

    if (instituteId) {
        query = query.eq('institute_id', instituteId);
    }

    const { data } = await query;
    return data || [];
}

export async function getPublicFolderQuestions(folderId, instituteId = 10, page = 1, pageSize = 25) {
    const db = getDb();
    if (!db || !folderId) return { folder: null, questions: [], total: 0 };

    const { data: folder } = await db
        .from('question_folders')
        .select('id, name, description')
        .eq('id', folderId)
        .maybeSingle();

    if (!folder) return { folder: null, questions: [], total: 0 };

    const from = Math.max(0, (page - 1) * pageSize);
    const to = from + pageSize - 1;

    const { data: items, count } = await db
        .from('question_folder_items')
        .select('position, questions(id, question_text, difficulty_level)', { count: 'exact' })
        .eq('folder_id', folder.id)
        .order('position', { ascending: true })
        .range(from, to);

    const questions = (items || [])
        .map((item) => item.questions ? { ...item.questions, position: item.position } : null)
        .filter(Boolean);

    return {
        folder,
        questions,
        total: count || 0,
    };
}
