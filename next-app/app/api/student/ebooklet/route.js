import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

const EBOOKLET_CACHE_TTL_MS = 5 * 60 * 1000;
const ebookletCache = new Map();

function getCachedBooklet(key) {
  const entry = ebookletCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > EBOOKLET_CACHE_TTL_MS) {
    ebookletCache.delete(key);
    return null;
  }
  return entry.payload;
}

function setCachedBooklet(key, payload) {
  if (ebookletCache.size >= 30) {
    const oldestKey = ebookletCache.keys().next().value;
    if (oldestKey) ebookletCache.delete(oldestKey);
  }
  ebookletCache.set(key, { ts: Date.now(), payload });
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const contentIdParam = searchParams.get('contentId');
    const memberIdParam = searchParams.get('memberId');
    const memberId = memberIdParam ? parseInt(memberIdParam, 10) : null;
    const limitParam = parseInt(searchParams.get('limit') || '', 10);
    const offsetParam = Math.max(0, parseInt(searchParams.get('offset') || '0', 10) || 0);
    const hasPagination = !isNaN(limitParam) && limitParam > 0;

    let folderIds = [];
    let subjectId = null;
    let topic = null;
    let title = 'Topicwise PYQ E-Booklet';
    let chapterName = null;
    let courseName = null;

    // 1. If contentId is passed, extract config from chapter_contents
    if (contentIdParam) {
      const contentId = parseInt(contentIdParam, 10);
      const content = await prisma.chapter_contents.findUnique({
        where: { id: contentId },
        include: {
          chapters: {
            select: {
              name: true,
              courses: { select: { title: true } }
            }
          }
        }
      });

      if (!content) {
        return NextResponse.json({ error: 'Chapter content not found' }, { status: 404 });
      }

      title = content.title || title;
      chapterName = content.chapters?.name;
      courseName = content.chapters?.courses?.title;

      // Parse configuration from content.url or content.description
      const rawConfig = content.url || content.description || '';
      try {
        if (rawConfig.trim().startsWith('{')) {
          const cfg = JSON.parse(rawConfig);
          if (Array.isArray(cfg.folder_ids)) folderIds = cfg.folder_ids;
          else if (cfg.folder_id) folderIds = [parseInt(cfg.folder_id, 10)];
          if (cfg.subject_id) subjectId = parseInt(cfg.subject_id, 10);
          if (cfg.topic) topic = cfg.topic;
        } else if (rawConfig.includes('folders=') || rawConfig.includes('subject=')) {
          const params = new URLSearchParams(rawConfig.replace(/^[a-zA-Z0-9]+:\/\//, ''));
          const fStr = params.get('folders') || params.get('folder_ids');
          if (fStr) folderIds = fStr.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
          const sStr = params.get('subject') || params.get('subject_id');
          if (sStr) subjectId = parseInt(sStr, 10);
          topic = params.get('topic');
        } else {
          const match = rawConfig.match(/\d+/);
          if (match) folderIds = [parseInt(match[0], 10)];
        }
      } catch (e) {
        console.warn('Config parse fallback:', e);
      }
    }

    // 2. Override with direct query parameters if provided
    const qFolders = searchParams.get('folders') || searchParams.get('folderIds');
    if (qFolders) {
      folderIds = qFolders.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
    }
    const qSubject = searchParams.get('subjectId') || searchParams.get('subject');
    if (qSubject) {
      subjectId = parseInt(qSubject, 10);
    }
    const qTopic = searchParams.get('topic');
    if (qTopic) {
      topic = qTopic;
    }

    if (folderIds.length === 0) {
      return NextResponse.json({ error: 'No question folders specified' }, { status: 400 });
    }

    const cacheKey = `${contentIdParam || ''}|${folderIds.join(',')}|${subjectId || ''}|${(topic || '').trim()}`;
    let staticPayload = getCachedBooklet(cacheKey);

    if (!staticPayload) {
      // 3. Fetch folder info + build question filter
      const hasQuestionFilter = Boolean((subjectId && !isNaN(subjectId)) || (topic && topic.trim()));
      const questionWhere = {};
      if (subjectId && !isNaN(subjectId)) {
        const childSubjects = await prisma.subjects.findMany({
          where: { parent_id: subjectId },
          select: { id: true }
        });
        const allTargetSubjectIds = [subjectId, ...childSubjects.map(c => c.id)];
        questionWhere.subject_id = { in: allTargetSubjectIds };
      }

      if (topic && topic.trim()) {
        questionWhere.OR = [
          { question_text: { contains: topic.trim(), mode: 'insensitive' } },
          { explanation: { contains: topic.trim(), mode: 'insensitive' } },
          { question_tags: { some: { tag_name: { contains: topic.trim(), mode: 'insensitive' } } } }
        ];
      }

      const [folders, folderItems, filteredSubjectRow] = await Promise.all([
        prisma.question_folders.findMany({
          where: { id: { in: folderIds } },
          select: { id: true, name: true }
        }),
        prisma.question_folder_items.findMany({
          where: {
            folder_id: { in: folderIds },
            questions: hasQuestionFilter ? questionWhere : undefined
          },
          orderBy: [
            { folder_id: 'asc' },
            { position: 'asc' }
          ],
          include: {
            question_folders: { select: { id: true, name: true } },
            questions: {
              include: {
                subjects: {
                  select: {
                    id: true,
                    name: true,
                    parent_id: true,
                    subjects: { select: { id: true, name: true } }
                  }
                },
                question_tags: { select: { tag_name: true } },
                question_options: {
                  orderBy: { option_order: 'asc' },
                  select: {
                    id: true,
                    option_label: true,
                    option_text: true,
                    is_correct: true
                  }
                }
              }
            }
          }
        }),
        subjectId && !isNaN(subjectId)
          ? prisma.subjects.findUnique({ where: { id: subjectId }, select: { name: true } })
          : Promise.resolve(null),
      ]);

      // Extract distinct subjects (only run extra query when question filter is active)
      let subjectSourceItems = folderItems;
      if (hasQuestionFilter) {
        subjectSourceItems = await prisma.question_folder_items.findMany({
          where: { folder_id: { in: folderIds } },
          select: {
            questions: {
              select: {
                subject_id: true,
                subjects: {
                  select: {
                    id: true,
                    name: true,
                    parent_id: true,
                    subjects: { select: { id: true, name: true } }
                  }
                }
              }
            }
          }
        });
      }

      const subjectMap = new Map();
      for (const item of subjectSourceItems) {
        const s = item.questions?.subjects;
        if (s && s.id) {
          if (!subjectMap.has(s.id)) {
            subjectMap.set(s.id, {
              id: s.id,
              name: s.name,
              parent_id: s.parent_id,
              parent_name: s.subjects?.name || null,
              count: 0
            });
          }
          subjectMap.get(s.id).count++;
        }
      }
      const subjects = Array.from(subjectMap.values()).sort((a, b) => b.count - a.count);

      // Deduplicate and order questions according to the user's selected folder order
      const folderIndexMap = new Map(folderIds.map((id, idx) => [id, idx]));
      folderItems.sort((a, b) => {
        const fA = folderIndexMap.get(a.folder_id) ?? 9999;
        const fB = folderIndexMap.get(b.folder_id) ?? 9999;
        if (fA !== fB) return fA - fB;
        return (a.position ?? 0) - (b.position ?? 0);
      });

      const seenQuestionIds = new Set();
      const uniqueItems = [];
      for (const item of folderItems) {
        if (!seenQuestionIds.has(item.question_id)) {
          seenQuestionIds.add(item.question_id);
          uniqueItems.push(item);
        }
      }

      const baseQuestions = uniqueItems.map((item, index) => {
        const q = item.questions;
        return {
          id: q.id,
          position: index + 1,
          original_folder_id: item.folder_id,
          folder_name: item.question_folders?.name || `Folder ${item.folder_id}`,
          original_position: item.position,
          question_text: q.question_text,
          explanation: q.explanation || '',
          difficulty: q.difficulty_level || 'medium',
          subject: q.subjects?.name || 'General',
          subject_id: q.subjects?.id || null,
          parent_subject: q.subjects?.subjects?.name || null,
          parent_subject_id: q.subjects?.parent_id || null,
          tags: (q.question_tags || []).map(t => t.tag_name),
          options: q.question_options.map(o => ({
            id: o.id,
            label: o.option_label,
            text: o.option_text,
            is_correct: o.is_correct
          }))
        };
      });

      staticPayload = {
        title,
        chapter_name: chapterName,
        course_name: courseName,
        source_folders: folders,
        total: baseQuestions.length,
        totalQuestions: subjectSourceItems.length,
        subjects,
        filteredSubjectName: filteredSubjectRow?.name || null,
        baseQuestions
      };
      setCachedBooklet(cacheKey, staticPayload);
    }

    // Fetch bookmarks by member_id alone (avoids huge IN (...) list)
    let bookmarkedQuestionIds = new Set();
    if (memberId && !isNaN(memberId)) {
      const bookmarks = await prisma.bookmarks.findMany({
        where: { member_id: memberId },
        select: { question_id: true }
      });
      bookmarkedQuestionIds = new Set(bookmarks.map(b => b.question_id));
    }

    const slicedBase = hasPagination
      ? staticPayload.baseQuestions.slice(offsetParam, offsetParam + limitParam)
      : staticPayload.baseQuestions;

    const questions = slicedBase.map(q => ({
      ...q,
      is_bookmarked: bookmarkedQuestionIds.has(q.id)
    }));

    return NextResponse.json({
      title: staticPayload.title,
      chapter_name: staticPayload.chapter_name,
      course_name: staticPayload.course_name,
      source_folders: staticPayload.source_folders,
      total: staticPayload.total,
      totalQuestions: staticPayload.totalQuestions,
      count: questions.length,
      hasMore: hasPagination ? offsetParam + slicedBase.length < staticPayload.total : false,
      subjects: staticPayload.subjects,
      filters_applied: {
        subject_id: subjectId,
        subject_name: staticPayload.filteredSubjectName,
        topic: topic || null
      },
      questions
    });

  } catch (error) {
    console.error('Error fetching ebooklet:', error);
    return NextResponse.json({
      error: 'Failed to generate ebooklet',
      details: error.message
    }, { status: 500 });
  }
}
