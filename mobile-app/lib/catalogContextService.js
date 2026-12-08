import { supabase } from './supabase';
import { ORG_CONFIG } from '../config/organization';

export const getProductImageUrl = (imagePath) => {
    if (!imagePath) return null;
    if (imagePath.startsWith('http')) return imagePath;
    const cleanPath = imagePath.startsWith('/') ? imagePath.slice(1) : imagePath;
    return `${ORG_CONFIG.supabase.url}/storage/v1/object/public/${cleanPath}`;
};

export const getEffectivePrice = (product) => {
    if (!product) return null;
    const base = Number(product.price);
    return Number.isNaN(base) ? null : base;
};

export const getOriginalPrice = (product) => {
    if (!product) return null;
    const eff = getEffectivePrice(product);
    const strike = Number(product.strikethrough_price);
    if (!Number.isNaN(strike) && strike > 0 && eff != null && strike > eff) {
        return strike;
    }
    return null;
};

const stripHtmlExcerpt = (html, maxLen = 1800) => {
    if (!html) return '';
    return String(html)
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&ndash;|&mdash;/g, '-')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLen);
};

/**
 * Fetches active store products, user's owned products, and recent published posts
 * so the AI assistant can give accurate, personalized answers.
 */
export const fetchChatCatalogContext = async () => {
    try {
        const nowIso = new Date().toISOString();
        const [
            { data: productsData, error: prodError },
            { data: authData },
            { data: postsData },
        ] = await Promise.all([
            supabase
                .from('products')
                .select('id, title, price, strikethrough_price, image')
                .eq('is_active', true)
                .eq('institute_id', ORG_CONFIG.id)
                .order('display_order', { ascending: true })
                .limit(250),
            supabase.auth.getUser(),
            supabase
                .from('posts')
                .select('id, title, description, content, publication_date, created_at')
                .eq('is_deleted', false)
                .eq('status', 'published')
                .eq('institute_id', ORG_CONFIG.id)
                .eq('access_control', 'Public')
                .lte('publication_date', nowIso)
                .order('publication_date', { ascending: false })
                .limit(5),
        ]);

        if (prodError || !productsData) {
            console.warn('Products fetch error for chat:', prodError?.message);
            return { productsById: {}, catalogText: '', ownedTitles: [], recentPostsText: '' };
        }

        const ownedIds = new Set();
        const user = authData?.user;
        if (user) {
            const filters = [`user_id.eq.${user.id}`];
            if (user.email) {
                filters.push(`user_email.ilike.${user.email}`);
            }
            const { data: orders } = await supabase
                .from('orders')
                .select('product_id')
                .or(filters.join(','))
                .eq('status', 'completed');

            for (const o of orders || []) {
                if (o.product_id) ownedIds.add(String(o.product_id));
            }
        }

        const productsById = {};
        const unownedLines = [];
        const ownedTitles = [];

        for (const p of productsData) {
            productsById[String(p.id)] = p;
            if (ownedIds.has(String(p.id))) {
                ownedTitles.push(p.title);
            } else {
                const effPrice = getEffectivePrice(p);
                const priceLabel = effPrice === 0 ? 'Free' : effPrice != null ? `Rs.${effPrice}` : '';
                unownedLines.push(`- ID:${p.id} | ${p.title}${priceLabel ? ` (${priceLabel})` : ''}`);
            }
        }

        const recentPostsText = (postsData || [])
            .map((post, idx) => {
                const dateStr = (post.publication_date || post.created_at || '').slice(0, 10);
                const maxLen = idx < 3 ? 1800 : 600;
                const excerpt = stripHtmlExcerpt(post.content || post.description, maxLen);
                return `- [${dateStr}] ${post.title}${excerpt ? ` — ${excerpt}` : ''}`;
            })
            .join('\n');

        return {
            productsById,
            catalogText: unownedLines.join('\n'),
            ownedTitles,
            recentPostsText,
        };
    } catch (err) {
        console.warn('Failed to load chat catalog context:', err);
        return { productsById: {}, catalogText: '', ownedTitles: [], recentPostsText: '' };
    }
};
