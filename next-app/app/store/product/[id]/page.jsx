import { cache } from 'react';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import PublicProductDetail from '../../../../components/PublicProductDetail';
import SmartAppBanner from '../../../../components/SmartAppBanner';
import { supabaseAdmin } from '../../../../lib/supabase';

// Alias map for legacy course IDs inadvertently linked as product IDs in telegram posts
const LEGACY_PRODUCT_REDIRECTS = {
    '248': '57',  // TNPSC JDO Civil (Code: 509) Test Series
    '263': '86',  // TNPSC Tamil, GS & Aptitude Test Series
    '227': '30',  // APPSC Assistant Executive Engineer Test Series
    '258': '67',  // APPSC General Studies & Mental Ability Test Series
};

const stripHtml = (html) =>
    String(html || '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

const getStoreProduct = cache(async (rawId) => {
    const idOrSlug = String(rawId || '').trim();
    if (!idOrSlug || !supabaseAdmin) return null;

    const resolvedId = LEGACY_PRODUCT_REDIRECTS[idOrSlug] || idOrSlug;
    const isNumeric = /^\d+$/.test(resolvedId);

    const query = supabaseAdmin
        .from('products')
        .select('id, title, slug, price, short_description, description, image, is_active, meta_title, meta_description');

    const { data } = await (isNumeric
        ? query.eq('id', Number(resolvedId))
        : query.ilike('slug', resolvedId)
    ).maybeSingle();

    return data || null;
});

export async function generateMetadata({ params }) {
    const { id } = await params;
    const product = await getStoreProduct(id);

    if (!product || product.is_active === false) {
        return {
            title: 'Product Not Found',
            robots: { index: false, follow: false },
        };
    }

    const headersList = await headers();
    const host = headersList.get('host') || 'maheshiesacademy.edustacks.co.in';
    const protocol = host.includes('localhost') ? 'http' : 'https';
    const baseUrl = `${protocol}://${host}`;
    const canonicalPath = `/store/product/${product.slug || product.id}`;
    const canonicalUrl = `${baseUrl}${canonicalPath}`;

    const title = product.meta_title || product.title || 'Course & Study Material';
    const rawDesc = product.meta_description || stripHtml(product.short_description) || stripHtml(product.description);
    const description = (rawDesc || `${title} — Online test series, e-notes & study material.`).slice(0, 200);

    return {
        title,
        description,
        robots: { index: true, follow: true },
        alternates: { canonical: canonicalUrl },
        openGraph: {
            title,
            description,
            url: canonicalUrl,
            type: 'website',
            ...(product.image ? { images: [{ url: product.image }] } : {}),
        },
    };
}

export default async function ProductDetailPage({ params }) {
    const resolvedParams = await params;
    const id = resolvedParams?.id;

    if (id && LEGACY_PRODUCT_REDIRECTS[id]) {
        redirect(`/store/product/${LEGACY_PRODUCT_REDIRECTS[id]}`);
    }

    const product = await getStoreProduct(id);
    if (!product || product.is_active === false) {
        notFound();
    }

    const ssrSummary = stripHtml(product.short_description || product.description).slice(0, 400);

    return (
        <div className="min-h-screen bg-slate-50">
            <SmartAppBanner type="product" id={String(product.id)} />
            <main>
                <div className="sr-only">
                    <h1>{product.title}</h1>
                    {ssrSummary ? <p>{ssrSummary}</p> : null}
                </div>
                <PublicProductDetail productId={id} />
            </main>
        </div>
    );
}
