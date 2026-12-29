import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { notifyAdminAiIssue } from '@/lib/server/aiAdminAlert';

const enabledCache = new Map();
const CACHE_TTL_MS = 30 * 1000;

/**
 * Checks whether an AI agent is enabled in the Command Center (respects kill-switch).
 * Fails open (returns true) if the table hasn't been migrated yet so live traffic never breaks.
 */
export async function isAgentEnabled(agentId) {
    if (!agentId) return true;
    const cached = enabledCache.get(agentId);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
        return cached.enabled;
    }

    try {
        const { data, error } = await supabaseAdmin
            .from('ai_agents')
            .select('status')
            .eq('id', agentId)
            .maybeSingle();

        if (error || !data) return true;
        const enabled = data.status !== 'paused';
        enabledCache.set(agentId, { enabled, ts: Date.now() });
        return enabled;
    } catch {
        return true;
    }
}

export function clearAgentCache(agentId) {
    if (agentId) enabledCache.delete(agentId);
    else enabledCache.clear();
}

/**
 * Records an AI agent execution in `ai_agent_runs` and updates `ai_agents` heartbeat + daily counters.
 * Non-blocking and safe if tables are temporarily unavailable.
 */
export async function logAgentRun({
    agentId,
    status = 'ok',
    provider = 'gemini',
    model = '',
    latencyMs = null,
    tokensUsed = 0,
    costInr = 0,
    errorMessage = '',
    meta = null,
    notifyOnError = true,
}) {
    if (!agentId) return;

    try {
        const nowIso = new Date().toISOString();

        await supabaseAdmin.from('ai_agent_runs').insert({
            agent_id: agentId,
            status,
            provider,
            model,
            latency_ms: latencyMs != null ? Math.round(latencyMs) : null,
            tokens_used: Math.max(0, Number(tokensUsed) || 0),
            cost_inr: Math.max(0, Number(costInr) || 0),
            error_message: errorMessage ? String(errorMessage).slice(0, 500) : null,
            meta,
        });

        const { data: current } = await supabaseAdmin
            .from('ai_agents')
            .select('runs_today, errors_today, tokens_today, cost_today_inr')
            .eq('id', agentId)
            .maybeSingle();

        if (current) {
            await supabaseAdmin
                .from('ai_agents')
                .update({
                    runs_today: (current.runs_today || 0) + 1,
                    errors_today: (current.errors_today || 0) + (status === 'error' ? 1 : 0),
                    tokens_today: (current.tokens_today || 0) + (Number(tokensUsed) || 0),
                    cost_today_inr: Number(current.cost_today_inr || 0) + (Number(costInr) || 0),
                    last_heartbeat_at: nowIso,
                    last_error: status === 'error' ? String(errorMessage || 'Unknown error').slice(0, 300) : null,
                    status: status === 'error' ? 'error' : 'active',
                    updated_at: nowIso,
                })
                .eq('id', agentId);
        }

        if (status === 'error' && notifyOnError && errorMessage) {
            await notifyAdminAiIssue({
                provider: provider || 'AI',
                feature: agentId,
                error: errorMessage,
                model,
            });
        }
    } catch {
        // Never break user-facing requests on telemetry failure
    }
}
