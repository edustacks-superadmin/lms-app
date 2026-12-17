import { redirect } from 'next/navigation';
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

export default async function ProductDetailPage({ params }) {
    const resolvedParams = await params;
    const id = resolvedParams?.id;

    if (id && LEGACY_PRODUCT_REDIRECTS[id]) {
        redirect(`/store/product/${LEGACY_PRODUCT_REDIRECTS[id]}`);
    }

    let numericId = /^\d+$/.test(String(id || '')) ? id : null;
    if (!numericId && id) {
        const { data } = await supabaseAdmin
            .from('products')
            .select('id')
            .ilike('slug', String(id).trim())
            .maybeSingle();
        if (data?.id) numericId = String(data.id);
    }

    return (
        <div className="min-h-screen bg-slate-50">
            <SmartAppBanner type="product" id={numericId || id} />
            <main>
                <PublicProductDetail productId={id} />
            </main>
        </div>
    );
}
