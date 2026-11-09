import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function PUT(request, { params }) {
    try {
        const { id } = await params;
        const idInt = parseInt(id, 10);

        if (isNaN(idInt)) {
            return NextResponse.json({ error: 'Invalid ID format' }, { status: 400 });
        }

        const body = await request.json();
        console.log('Updating product:', idInt, 'with body keys:', Object.keys(body));

        // Extract tagIds and syncEnrollments separately
        const { id: _, tagIds, product_tags, syncEnrollments, courses, ...rawBody } = body;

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
                where: {
                    slug,
                    NOT: { id: idInt }
                },
                select: { id: true }
            });
            if (existing) {
                slug = `${slug}-${Date.now().toString().slice(-4)}`;
            }
        } else {
            slug = null;
        }

        // Prepare clean update payload
        const updateData = { ...rawBody, slug };

        // Handle numeric fields safely
        if (updateData.price !== undefined) {
            updateData.price = updateData.price !== '' && updateData.price !== null ? parseFloat(updateData.price) : 0;
        }
        if (updateData.strikethrough_price !== undefined) {
            updateData.strikethrough_price = updateData.strikethrough_price !== '' && updateData.strikethrough_price !== null ? parseFloat(updateData.strikethrough_price) : null;
        }
        if (updateData.category_id !== undefined) {
            updateData.category_id = updateData.category_id ? parseInt(updateData.category_id, 10) : null;
        }
        if (updateData.parent_product_id !== undefined) {
            updateData.parent_product_id = updateData.parent_product_id ? parseInt(updateData.parent_product_id, 10) : null;
        }
        if (updateData.email_template_id !== undefined) {
            updateData.email_template_id = updateData.email_template_id ? parseInt(updateData.email_template_id, 10) : null;
        }

        // Clean tags: store directly on products.tags
        const incomingTags = tagIds !== undefined ? tagIds : (product_tags !== undefined ? product_tags : undefined);
        let parsedTagIds = undefined;
        if (incomingTags !== undefined) {
            parsedTagIds = (incomingTags || []).map(t => parseInt(t, 10)).filter(t => !isNaN(t) && t > 0);
            updateData.tags = parsedTagIds.map(t => BigInt(t));
        }

        // Remove NaN if parseInt failed
        if (isNaN(updateData.category_id)) updateData.category_id = null;
        if (isNaN(updateData.parent_product_id)) updateData.parent_product_id = null;
        if (isNaN(updateData.email_template_id)) updateData.email_template_id = null;

        // Dynamic SQL construction to update products
        const keys = Object.keys(updateData);

        if (keys.length > 0) {
            const setClause = keys.map((key, index) => `"${key}" = $${index + 2}`).join(', ');
            const values = keys.map(key => updateData[key]);

            const query = `UPDATE "products" SET ${setClause} WHERE "id" = $1`;
            await prisma.$executeRawUnsafe(query, idInt, ...values);
        }

        // If syncEnrollments is true, update existing active enrollments with new expiry
        if (syncEnrollments && updateData.validity_type) {
            try {
                let newExpiresAt = null;
                if (updateData.validity_type === 'Fixed (calendar date)' && updateData.validity) {
                    newExpiresAt = new Date(`${updateData.validity}T23:59:59.999Z`).toISOString();
                } else if (updateData.validity_type === 'Relative (in days)' && updateData.validity) {
                    const days = parseInt(updateData.validity, 10);
                    if (!isNaN(days) && days > 0) {
                        newExpiresAt = new Date(Date.now() + days * 86400000).toISOString();
                    }
                }

                const { data: linkedCourses } = await supabaseAdmin
                    .from('courses')
                    .select('id')
                    .contains('allowed_products', [idInt]);

                if (linkedCourses && linkedCourses.length > 0) {
                    const courseIds = linkedCourses.map(c => c.id);
                    await supabaseAdmin
                        .from('enrollments')
                        .update({ expires_at: newExpiresAt })
                        .in('course_id', courseIds)
                        .eq('status', 'active');
                }
            } catch (syncErr) {
                console.warn('Error syncing enrollments for product update:', syncErr.message);
            }
        }

        // Fetch the updated product
        const result = await prisma.$queryRawUnsafe(`SELECT * FROM "products" WHERE "id" = $1`, idInt);
        let updatedProduct = result[0];

        // Fetch associated tags from tags table
        let productTagDetails = [];
        if (updatedProduct && Array.isArray(updatedProduct.tags) && updatedProduct.tags.length > 0) {
            const currentTagIds = updatedProduct.tags.map(Number);
            productTagDetails = await prisma.tags.findMany({
                where: { id: { in: currentTagIds } },
                select: { id: true, name: true, color: true }
            });
        }

        // Handle BigInt serialization
        if (updatedProduct) {
            updatedProduct = JSON.parse(JSON.stringify(updatedProduct, (key, value) =>
                typeof value === 'bigint' ? value.toString() : value
            ));
            updatedProduct.tags = (updatedProduct.tags || []).map(Number);
            updatedProduct.product_tags = productTagDetails;
        }

        console.log('Product updated successfully');
        return NextResponse.json({ success: true, data: updatedProduct });
    } catch (error) {
        console.error('Server error updating product:', error);
        return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
    }
}

export async function DELETE(request, { params }) {
    try {
        const { id } = await params;
        const idInt = parseInt(id, 10);

        if (isNaN(idInt)) {
            return NextResponse.json({ error: 'Invalid ID format' }, { status: 400 });
        }

        await prisma.products.delete({
            where: { id: idInt }
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting product:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
