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

/**
 * Fetch all active products along with their tagged status for a specific tag.
 */
export async function getProductsForTagAction(tagId) {
    try {
        const parsedTagId = parseInt(tagId);
        if (isNaN(parsedTagId)) {
            return { success: false, error: 'Invalid tag ID' };
        }

        const [tag, products] = await Promise.all([
            prisma.tags.findUnique({
                where: { id: parsedTagId },
                select: { id: true, name: true, color: true }
            }),
            prisma.$queryRawUnsafe(`
                SELECT id, title, image, price, tags
                FROM products
                WHERE is_active IS NOT FALSE
                ORDER BY title ASC
            `)
        ]);

        if (!tag) {
            return { success: false, error: 'Tag not found' };
        }

        const mappedProducts = (products || []).map(product => {
            const tagList = Array.isArray(product.tags) ? product.tags.map(Number) : [];
            return {
                id: Number(product.id),
                title: product.title,
                image: product.image || null,
                price: product.price ? Number(product.price) : 0,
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
            products: mappedProducts
        };
    } catch (error) {
        console.error('Error fetching products for tag:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Assign or unassign products to/from a specific tag.
 * @param {number} tagId - The ID of the tag
 * @param {number[]} selectedProductIds - Complete array of product IDs that should have this tag
 */
export async function updateProductsForTagAction(tagId, selectedProductIds) {
    try {
        const parsedTagId = parseInt(tagId);
        if (isNaN(parsedTagId)) {
            return { success: false, error: 'Invalid tag ID' };
        }

        const validProductIds = (selectedProductIds || []).map(Number).filter(id => !isNaN(id) && id > 0);

        // 1. Add tag to all selected products if not already present
        if (validProductIds.length > 0) {
            const productIdsList = validProductIds.join(',');
            await prisma.$queryRawUnsafe(`
                UPDATE products 
                SET tags = CASE 
                    WHEN tags IS NULL THEN ARRAY[${parsedTagId}::bigint]
                    WHEN NOT (${parsedTagId}::bigint = ANY(tags)) THEN array_append(tags, ${parsedTagId}::bigint)
                    ELSE tags
                END
                WHERE id IN (${productIdsList})
            `);
        }

        // 2. Remove tag from any products NOT in selectedProductIds that currently have this tag
        if (validProductIds.length > 0) {
            const productIdsList = validProductIds.join(',');
            await prisma.$queryRawUnsafe(`
                UPDATE products 
                SET tags = array_remove(tags, ${parsedTagId}::bigint)
                WHERE ${parsedTagId}::bigint = ANY(tags)
                  AND id NOT IN (${productIdsList})
            `);
        } else {
            // No products selected -> remove tag from all products that have it
            await prisma.$queryRawUnsafe(`
                UPDATE products 
                SET tags = array_remove(tags, ${parsedTagId}::bigint)
                WHERE ${parsedTagId}::bigint = ANY(tags)
            `);
        }

        revalidatePath('/settings/tags');
        revalidatePath('/store');
        revalidatePath('/admin/store');

        return { success: true, count: validProductIds.length };
    } catch (error) {
        console.error('Error updating products for tag:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Get map of product count per tag: { [tagId]: number }
 */
export async function getTagProductCountsAction() {
    try {
        const rows = await prisma.$queryRawUnsafe(`
            SELECT unnest(tags) AS tag_id, count(*)::int AS count
            FROM products
            WHERE is_active IS NOT FALSE AND tags IS NOT NULL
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
        console.error('Error getting tag product counts:', error);
        return { success: false, error: error.message, data: {} };
    }
}
