import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);

        const page = parseInt(searchParams.get('page')) || 1;
        const limit = parseInt(searchParams.get('limit')) || 10;
        const instituteId = searchParams.get('institute_id');
        const search = searchParams.get('search') || '';
        const status = searchParams.get('status') || ''; // 'published', 'draft', 'deleted'
        const accessControl = searchParams.get('access_control'); // 'Public', 'Private'
        const featured = searchParams.get('featured'); // 'true'
        const categoryId = searchParams.get('category_id');
        const tags = searchParams.get('tags'); // comma separated ids
        const sortBy = searchParams.get('sort_by') || 'newest';

        if (!instituteId) {
            return NextResponse.json({ error: 'Institute ID is required' }, { status: 400 });
        }

        const instId = Number(instituteId);
        const from = (page - 1) * limit;
        const to = from + limit - 1;

        // Optional tags filter: resolve matching post_ids once
        let tagFilteredPostIds = null;
        if (tags) {
            const tagIds = tags.split(',').map(Number).filter(Boolean);
            if (tagIds.length > 0) {
                const { data: ptRows } = await supabaseAdmin
                    .from('post_tags')
                    .select('post_id')
                    .in('tag_id', tagIds);
                tagFilteredPostIds = [...new Set((ptRows || []).map(r => r.post_id))];
                if (tagFilteredPostIds.length === 0) {
                    return NextResponse.json({
                        posts: [],
                        metadata: { total: 0, page, limit, totalPages: 0 },
                        stats: { published: 0, draft: 0, public: 0, private: 0, featured: 0, total: 0 }
                    });
                }
            }
        }

        const applyBaseFilters = (q) => {
            q = q.eq('institute_id', instId);
            if (search) {
                const esc = search.replace(/[%_,]/g, '');
                q = q.or(`title.ilike.%${esc}%,summary.ilike.%${esc}%,description.ilike.%${esc}%`);
            }
            if (categoryId) q = q.eq('category_id', Number(categoryId));
            if (tagFilteredPostIds) q = q.in('id', tagFilteredPostIds);
            return q;
        };

        let mainQ = applyBaseFilters(
            supabaseAdmin
                .from('posts')
                .select('*, post_tags(tags(*)), post_batches(*)', { count: 'exact' })
        );

        if (status === 'deleted') {
            mainQ = mainQ.eq('is_deleted', true);
        } else {
            mainQ = mainQ.eq('is_deleted', false);
            if (status) mainQ = mainQ.eq('status', status);
            if (accessControl) mainQ = mainQ.eq('access_control', accessControl);
            if (featured === 'true') mainQ = mainQ.eq('is_featured', true);
        }

        switch (sortBy) {
            case 'oldest':
                mainQ = mainQ.order('publication_date', { ascending: true });
                break;
            case 'title_asc':
                mainQ = mainQ.order('title', { ascending: true });
                break;
            case 'title_desc':
                mainQ = mainQ.order('title', { ascending: false });
                break;
            default:
                mainQ = mainQ.order('publication_date', { ascending: false });
        }

        mainQ = mainQ.range(from, to);

        const countBase = (extra = {}) => {
            let q = applyBaseFilters(
                supabaseAdmin.from('posts').select('id', { count: 'exact', head: true })
            ).eq('is_deleted', false);
            for (const [k, v] of Object.entries(extra)) q = q.eq(k, v);
            return q;
        };

        const [
            mainRes,
            publishedRes,
            draftRes,
            publicRes,
            privateRes,
            featuredRes,
            totalStatsRes
        ] = await Promise.all([
            mainQ,
            countBase({ status: 'published' }),
            countBase({ status: 'draft' }),
            countBase({ access_control: 'Public' }),
            countBase({ access_control: 'Private' }),
            countBase({ is_featured: true }),
            countBase()
        ]);

        if (mainRes.error) throw mainRes.error;

        const posts = mainRes.data || [];
        const total = mainRes.count || 0;

        const formattedPosts = posts.map(post => ({
            ...post,
            institute_id: post.institute_id?.toString(),
            id: post.id,
            title: post.title,
            batches: (post.post_batches || []).map(pb => pb.batch_id),
            post_tags: (post.post_tags || [])
                .filter(pt => pt?.tags)
                .map(pt => ({
                    ...pt.tags,
                    institute_id: pt.tags.institute_id?.toString()
                })),
            commentCount: 0,
            _count: undefined,
            post_batches: undefined
        }));

        return NextResponse.json({
            posts: formattedPosts,
            metadata: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit)
            },
            stats: {
                published: publishedRes.count || 0,
                draft: draftRes.count || 0,
                public: publicRes.count || 0,
                private: privateRes.count || 0,
                featured: featuredRes.count || 0,
                total: totalStatsRes.count || 0
            }
        });

    } catch (error) {
        console.error('API Admin Posts Error:', error);
        return NextResponse.json({ error: 'Internal Server Error', details: error.message }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const body = await request.json();
        const {
            title,
            content,
            summary,
            description,
            cover_image,
            status = 'draft',
            institute_id = 10,
            category_id,
            tags = [],
            slug,
            access_control = 'Public',
            allow_comments = true,
            is_featured = false,
            publication_date,
            batches = [],
            allowed_products = [],
            product_name
        } = body;

        if (!title) {
            return NextResponse.json({ error: 'Title is required' }, { status: 400 });
        }

        // Generate slug if not provided
        let finalSlug = slug;
        if (!finalSlug) {
            finalSlug = title
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/(^-|-$)+/g, '');
            const uniqueSuffix = Date.now().toString(36).slice(-4);
            finalSlug = `${finalSlug}-${uniqueSuffix}`;
        }

        // Helper to parse comma-separated or array inputs
        const parseIds = (input) => {
            if (!input) return [];
            if (Array.isArray(input)) return input.map(Number).filter(Boolean);
            if (typeof input === 'string') return input.split(',').map(s => parseInt(s.trim())).filter(Boolean);
            return [];
        };

        const tagIds = parseIds(tags);
        const batchIds = parseIds(batches);

        // Create post with all fields
        const newPost = await prisma.posts.create({
            data: {
                title,
                content,
                summary: summary || description,
                description: description || summary,
                cover_image,
                status,
                institute_id: BigInt(institute_id),
                category_id: category_id ? parseInt(category_id) : undefined,
                slug: finalSlug,
                publication_date: publication_date ? new Date(publication_date) : new Date(),
                access_control,
                allow_comments: String(allow_comments).toLowerCase() === 'true',
                is_featured: String(is_featured).toLowerCase() === 'true',
                product_name,
                allowed_products: allowed_products.map(Number),
                is_deleted: false,
                // Handle tags if provided
                post_tags: tagIds.length > 0 ? {
                    create: tagIds.map(tagId => ({
                        tag_id: tagId,
                        institute_id: BigInt(institute_id)
                    }))
                } : undefined,
                // Handle batches if provided
                post_batches: batchIds.length > 0 ? {
                    create: batchIds.map(batchId => ({
                        batch_id: batchId,
                        institute_id: BigInt(institute_id)
                    }))
                } : undefined
            }
        });

        // Convert BigInt to string for JSON serialization
        const serializedPost = {
            ...newPost,
            institute_id: newPost.institute_id.toString()
        };

        return NextResponse.json({ success: true, post: serializedPost });

    } catch (error) {
        console.error('API Admin Posts Create Error:', error);
        return NextResponse.json({ error: 'Internal Server Error', details: error.message }, { status: 500 });
    }
}

export async function PATCH(request) {
    try {
        const body = await request.json();
        const { ids, updates } = body;
        const { searchParams } = new URL(request.url);
        const instituteId = searchParams.get('institute_id') || body.institute_id;

        if (!instituteId) {
            return NextResponse.json({ error: 'Institute ID is required' }, { status: 400 });
        }

        // Support both {ids: [], updates: {}} and flat {ids: 1, status: ''} for easier n8n integration
        const finalIds = Array.isArray(ids) ? ids : [ids];
        const updateSource = updates || body;

        if (!Array.isArray(finalIds) || finalIds.filter(Boolean).length === 0) {
            return NextResponse.json({ error: 'Post IDs are required' }, { status: 400 });
        }

        // Filter valid updates to avoid unintended field modifications
        const allowedUpdates = {};
        if (updateSource) {
            if (typeof updateSource.status === 'string') allowedUpdates.status = updateSource.status;
            if (typeof updateSource.is_deleted === 'boolean') allowedUpdates.is_deleted = updateSource.is_deleted;
            if (typeof updateSource.is_featured === 'boolean') allowedUpdates.is_featured = updateSource.is_featured;
            if (typeof updateSource.access_control === 'string') allowedUpdates.access_control = updateSource.access_control;
            if (typeof updateSource.cover_image === 'string') allowedUpdates.cover_image = updateSource.cover_image;
            if (typeof updateSource.title === 'string') allowedUpdates.title = updateSource.title;
            if (typeof updateSource.category_id !== 'undefined') allowedUpdates.category_id = updateSource.category_id ? parseInt(updateSource.category_id) : null;
        }

        const result = await prisma.posts.updateMany({
            where: {
                id: { in: finalIds.map(Number) },
                institute_id: BigInt(instituteId)
            },
            data: allowedUpdates
        });

        return NextResponse.json({
            success: true,
            count: result.count
        });

    } catch (error) {
        console.error('API Admin Posts Bulk Update Error:', error);
        return NextResponse.json({ error: 'Internal Server Error', details: error.message }, { status: 500 });
    }
}
