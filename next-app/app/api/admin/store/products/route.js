import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function POST(request) {
    try {
        const body = await request.json();
        console.log('API: Creating new product with body:', body);

        // Extract non-column fields separately
        const {
            id: _id,
            product_tags,
            tagIds: rawTagIds,
            syncEnrollments: _sync,
            courses: _courses,
            ...rawBody
        } = body;

        const tagIds = rawTagIds || product_tags || [];

        // Clean & ensure unique slug
        let slug = rawBody.slug ? String(rawBody.slug).trim() : '';
        if (!slug && rawBody.title) {
            slug = rawBody.title
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-+|-+$/g, '');
        }

        if (slug) {
            const existing = await prisma.products.findFirst({
                where: { slug },
                select: { id: true }
            });
            if (existing) {
                slug = `${slug}-${Date.now().toString().slice(-4)}`;
            }
        } else {
            slug = null;
        }

        // Build clean data object containing only valid schema columns for Prisma
        const createData = {
            title: rawBody.title,
            slug,
            price: rawBody.price !== '' && rawBody.price !== null ? parseFloat(rawBody.price) : 0,
            strikethrough_price: rawBody.strikethrough_price !== '' && rawBody.strikethrough_price !== null ? parseFloat(rawBody.strikethrough_price) : null,
            description: rawBody.description || '',
            short_description: rawBody.short_description || '',
            image: rawBody.image || null,
            category_id: rawBody.category_id ? parseInt(rawBody.category_id, 10) : null,
            parent_product_id: rawBody.parent_product_id ? parseInt(rawBody.parent_product_id, 10) : null,
            display_order: rawBody.display_order ? parseInt(rawBody.display_order, 10) : 0,
            is_active: rawBody.is_active !== undefined ? Boolean(rawBody.is_active) : true,
            enable_email_notification: Boolean(rawBody.enable_email_notification),
            email_template_id: rawBody.email_template_id ? parseInt(rawBody.email_template_id, 10) : null,
            offer_name: rawBody.offer_name || null,
            validity_type: rawBody.validity_type || null,
            validity: rawBody.validity ? String(rawBody.validity) : null,
            start_date: rawBody.start_date ? new Date(rawBody.start_date) : null,
            end_date: rawBody.end_date ? new Date(rawBody.end_date) : null,
            pricing_start_date: rawBody.pricing_start_date ? new Date(rawBody.pricing_start_date) : null,
            pricing_end_date: rawBody.pricing_end_date ? new Date(rawBody.pricing_end_date) : null,
            meta_title: rawBody.meta_title || null,
            meta_description: rawBody.meta_description || null,
            meta_keywords: rawBody.meta_keywords || null,
            institute_id: rawBody.institute_id ? BigInt(rawBody.institute_id) : 10n
        };

        // Remove NaN if parseInt failed
        if (isNaN(createData.category_id)) createData.category_id = null;
        if (isNaN(createData.parent_product_id)) createData.parent_product_id = null;
        if (isNaN(createData.email_template_id)) createData.email_template_id = null;

        // Create product using Prisma
        const newProduct = await prisma.products.create({
            data: createData
        });

        const newId = newProduct.id;

        // Handle product_tags junction table
        if (tagIds && tagIds.length > 0) {
            const validTagIds = tagIds.map(t => parseInt(t, 10)).filter(t => !isNaN(t));
            if (validTagIds.length > 0) {
                const values = validTagIds.map(tagId => `(${newId}, ${tagId})`).join(', ');
                await prisma.$executeRawUnsafe(
                    `INSERT INTO "product_tags" ("product_id", "tag_id") VALUES ${values} ON CONFLICT DO NOTHING`
                );
            }
        }

        // Fetch back the product with tags for the response
        const productWithTags = await prisma.$queryRawUnsafe(`
            SELECT p.*,
            (SELECT json_agg(json_build_object('id', t.id, 'name', t.name, 'color', t.color))
             FROM "product_tags" pt
             JOIN "tags" t ON pt.tag_id = t.id
             WHERE pt.product_id = p.id) as product_tags
            FROM "products" p
            WHERE p.id = $1
        `, newId);

        let result = productWithTags[0];

        // Handle BigInt serialization
        if (result) {
            result = JSON.parse(JSON.stringify(result, (key, value) =>
                typeof value === 'bigint'
                    ? value.toString()
                    : value
            ));
        }

        return NextResponse.json({ success: true, data: result });
    } catch (error) {
        console.error('Server error creating product:', error);
        return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
    }
}
