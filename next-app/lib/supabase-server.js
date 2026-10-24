import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { headers } from 'next/headers';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xalbtjoykovnlbjeddtv.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhhbGJ0am95a292bmxiamVkZHR2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjM0NTMyNDcsImV4cCI6MjA3OTAyOTI0N30.lcVDOTikpLEhVSW33yt7_JCWNlceGHaEAaBguGRVT_c';

export async function createClient() {
    const headersList = await headers();
    const authHeader = headersList.get('authorization');

    // Create a Supabase client that forwards the Authorization header (if present)
    // This allows RLS to work and getUser() to validate the token
    const options = authHeader
        ? { global: { headers: { Authorization: authHeader } } }
        : {};

    return createSupabaseClient(
        supabaseUrl,
        supabaseAnonKey,
        options
    );
}
