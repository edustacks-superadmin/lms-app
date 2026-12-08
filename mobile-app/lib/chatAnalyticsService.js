import { supabase } from './supabase';
import { ORG_CONFIG } from '../config/organization';

/**
 * Logs a completed AI chat Q&A turn to Supabase (non-blocking, fails gracefully).
 * Returns the inserted log row UUID or null.
 */
export const logAiChatTurn = async ({
    question,
    answer,
    recommendedProductIds = [],
    modelName = null,
}) => {
    try {
        const { data: authData } = await supabase.auth.getUser();
        const user = authData?.user;
        if (!user) return null;

        const { data, error } = await supabase
            .from('ai_chat_logs')
            .insert({
                institute_id: ORG_CONFIG.id,
                user_id: user.id,
                user_email: user.email || null,
                question: String(question || '').slice(0, 2000),
                answer: String(answer || '').slice(0, 8000),
                recommended_product_ids: (recommendedProductIds || []).map(String),
                model_name: modelName,
            })
            .select('id')
            .single();

        if (error) {
            console.warn('AI chat log insert skipped:', error.message);
            return null;
        }
        return data?.id || null;
    } catch (err) {
        console.warn('AI chat log error:', err?.message);
        return null;
    }
};

/**
 * Updates thumbs-up / thumbs-down feedback on an AI chat log row.
 */
export const submitAiChatFeedback = async ({ logId, feedback }) => {
    if (!logId) return false;
    try {
        const { error } = await supabase
            .from('ai_chat_logs')
            .update({ feedback })
            .eq('id', logId);

        if (error) {
            console.warn('AI chat feedback update skipped:', error.message);
            return false;
        }
        return true;
    } catch (err) {
        console.warn('AI chat feedback error:', err?.message);
        return false;
    }
};

/**
 * Records when a student taps a recommended store product card.
 */
export const trackAiProductClick = async ({ logId, productId }) => {
    if (!logId || !productId) return;
    try {
        await supabase
            .from('ai_chat_logs')
            .update({ clicked_product_id: String(productId) })
            .eq('id', logId);
    } catch (err) {
        console.warn('AI product click track error:', err?.message);
    }
};
