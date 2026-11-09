import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET(request) {
    const { searchParams } = new URL(request.url);
    const instituteId = searchParams.get('instituteId');

    if (!instituteId) {
        return NextResponse.json({ error: 'Institute ID is required' }, { status: 400 });
    }

    try {
        // Use raw SQL to query products
        const products = await prisma.$queryRawUnsafe(
            `SELECT * FROM "products" WHERE "institute_id" = $1 ORDER BY "created_at" DESC`,
            parseInt(instituteId)
        );

        console.log(`Products API: Found ${products.length} products for institute ${instituteId}`);

        // Extract all tag IDs across products
        const allTagIds = [...new Set(
            products.flatMap(p => Array.isArray(p.tags) ? p.tags.map(Number) : [])
        )].filter(id => !isNaN(id) && id > 0);

        let tagsMap = {};
        if (allTagIds.length > 0) {
            const tags = await prisma.tags.findMany({
                where: { id: { in: allTagIds } },
                select: { id: true, name: true, color: true }
            });
            tags.forEach(t => {
                tagsMap[t.id] = { id: t.id, name: t.name, color: t.color };
            });
        }

        // Merge tags into products and serialize BigInts
        const serializedProducts = products.map(product => {
            const serialized = JSON.parse(JSON.stringify(product, (key, value) =>
                typeof value === 'bigint'
                    ? value.toString()
                    : value
            ));
            const pTags = Array.isArray(product.tags) ? product.tags.map(Number) : [];
            serialized.tags = pTags;
            serialized.product_tags = pTags.map(id => tagsMap[id]).filter(Boolean);
            return serialized;
        });

        return NextResponse.json(serializedProducts);
    } catch (error) {
        console.error('Error fetching products:', error);
        return NextResponse.json({ error: 'Internal Server Error', details: error.message }, { status: 500 });
    }
}
