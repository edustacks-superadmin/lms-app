'use server';

import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';

/**
 * Fetch all active courses along with their tagged status for a specific tag.
 */
export async function getCoursesForTagAction(tagId) {
    try {
        const parsedTagId = parseInt(tagId);
        if (isNaN(parsedTagId)) {
            return { success: false, error: 'Invalid tag ID' };
        }

        const [tag, courses] = await Promise.all([
            prisma.tags.findUnique({
                where: { id: parsedTagId },
                select: { id: true, name: true, color: true }
            }),
            prisma.$queryRawUnsafe(`
                SELECT id, title, image, tags
                FROM courses
                WHERE is_archived IS NOT TRUE
                ORDER BY title ASC
            `)
        ]);

        if (!tag) {
            return { success: false, error: 'Tag not found' };
        }

        const mappedCourses = (courses || []).map(course => {
            const tagList = Array.isArray(course.tags) ? course.tags.map(Number) : [];
            return {
                id: Number(course.id),
                title: course.title,
                image: course.image || null,
                isTagged: tagList.includes(parsedTagId)
            };
        });

        return {
            success: true,
            tag: {
                id: Number(tag.id),
                name: tag.name,
                color: tag.color || '#2196f3'
            },
            courses: mappedCourses
        };
    } catch (error) {
        console.error('Error fetching courses for tag:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Assign or unassign courses to/from a specific tag.
 * @param {number} tagId - The ID of the tag
 * @param {number[]} selectedCourseIds - Complete array of course IDs that should have this tag
 */
export async function updateCoursesForTagAction(tagId, selectedCourseIds) {
    try {
        const parsedTagId = parseInt(tagId);
        if (isNaN(parsedTagId)) {
            return { success: false, error: 'Invalid tag ID' };
        }

        const validCourseIds = (selectedCourseIds || []).map(Number).filter(id => !isNaN(id) && id > 0);

        // 1. Add tag to all selected courses if not already present
        if (validCourseIds.length > 0) {
            const courseIdsList = validCourseIds.join(',');
            await prisma.$queryRawUnsafe(`
                UPDATE courses 
                SET tags = CASE 
                    WHEN tags IS NULL THEN ARRAY[${parsedTagId}::bigint]
                    WHEN NOT (${parsedTagId}::bigint = ANY(tags)) THEN array_append(tags, ${parsedTagId}::bigint)
                    ELSE tags
                END
                WHERE id IN (${courseIdsList})
            `);
        }

        // 2. Remove tag from any courses NOT in selectedCourseIds that currently have this tag
        if (validCourseIds.length > 0) {
            const courseIdsList = validCourseIds.join(',');
            await prisma.$queryRawUnsafe(`
                UPDATE courses 
                SET tags = array_remove(tags, ${parsedTagId}::bigint)
                WHERE ${parsedTagId}::bigint = ANY(tags)
                  AND id NOT IN (${courseIdsList})
            `);
        } else {
            // No courses selected -> remove tag from all courses that have it
            await prisma.$queryRawUnsafe(`
                UPDATE courses 
                SET tags = array_remove(tags, ${parsedTagId}::bigint)
                WHERE ${parsedTagId}::bigint = ANY(tags)
            `);
        }

        revalidatePath('/settings/tags');
        revalidatePath('/courses');

        return { success: true, count: validCourseIds.length };
    } catch (error) {
        console.error('Error updating courses for tag:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Get map of course count per tag: { [tagId]: number }
 */
export async function getTagCourseCountsAction() {
    try {
        const rows = await prisma.$queryRawUnsafe(`
            SELECT unnest(tags) AS tag_id, count(*)::int AS count
            FROM courses
            WHERE is_archived IS NOT TRUE AND tags IS NOT NULL
            GROUP BY unnest(tags)
        `);

        const counts = {};
        for (const row of rows || []) {
            if (row.tag_id !== null && row.tag_id !== undefined) {
                counts[Number(row.tag_id)] = Number(row.count);
            }
        }

        return { success: true, data: counts };
    } catch (error) {
        console.error('Error getting tag course counts:', error);
        return { success: false, error: error.message, data: {} };
    }
}
