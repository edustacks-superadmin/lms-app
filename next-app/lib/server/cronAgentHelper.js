import { isAgentEnabled, logAgentRun } from './agentTelemetry';

export const MAX_WA_PER_RUN = 15;
export const WA_THROTTLE_MS = 1500;

export function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export function verifyCronSecret(req) {
    const expected = process.env.CRON_SECRET;
    if (!expected) return true;
    const { searchParams } = new URL(req.url);
    const authHeader = req.headers.get('authorization') || '';
    const token =
        req.headers.get('x-cron-secret') ||
        searchParams.get('secret') ||
        authHeader.replace(/^Bearer\s+/i, '');
    return token === expected;
}

export { isAgentEnabled, logAgentRun };
