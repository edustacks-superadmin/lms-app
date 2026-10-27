import { createServerClient } from '@supabase/ssr';
import { createClient as createSupabaseClientJs } from '@supabase/supabase-js';
import { cookies, headers } from 'next/headers';
import prisma from '@/lib/prisma';

/**
 * Validates the caller's session from either Authorization: Bearer token or Supabase session cookies.
 * Returns { user, member, isAdmin, isAuthenticated }
 */
export async function getAuthenticatedUser() {
    try {
        const headersList = await headers();
        const authHeader = headersList.get('authorization');

        let user = null;

        // 1. Check Bearer token (API / mobile app clients)
        if (authHeader && authHeader.startsWith('Bearer ')) {
            const token = authHeader.replace('Bearer ', '').trim();
            if (token) {
                const directClient = createSupabaseClientJs(
                    process.env.NEXT_PUBLIC_SUPABASE_URL,
                    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
                    {
                        auth: {
                            persistSession: false,
                            autoRefreshToken: false,
                        }
                    }
                );
                const { data, error } = await directClient.auth.getUser(token);
                if (!error && data?.user) {
                    user = data.user;
                }
            }
        }

        // 2. Fallback to Supabase cookies (Web browser clients)
        if (!user) {
            const cookieStore = await cookies();
            const ssrClient = createServerClient(
                process.env.NEXT_PUBLIC_SUPABASE_URL,
                process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
                {
                    cookies: {
                        getAll() {
                            return cookieStore.getAll();
                        },
                        setAll(cookiesToSet) {
                            try {
                                cookiesToSet.forEach(({ name, value, options }) =>
                                    cookieStore.set(name, value, options)
                                );
                            } catch {
                                // Ignore in read contexts
                            }
                        },
                    },
                }
            );
            const { data, error } = await ssrClient.auth.getUser();
            if (!error && data?.user) {
                user = data.user;
            }
        }

        if (!user) {
            return { user: null, member: null, isAdmin: false, isAuthenticated: false };
        }

        // 3. Resolve member record from database
        const member = await prisma.members.findFirst({
            where: {
                OR: [
                    { auth_user_id: user.id },
                    { email: user.email }
                ]
            },
            select: { id: true, role: true, email: true, display_name: true, username: true, institute_id: true }
        });

        const role = (member?.role || '').toLowerCase();
        const adminRoles = ['admin', 'super_admin', 'staff'];
        const isAdmin = adminRoles.includes(role);

        return {
            user,
            member,
            isAdmin,
            isAuthenticated: true
        };
    } catch (err) {
        console.error('getAuthenticatedUser error:', err);
        return { user: null, member: null, isAdmin: false, isAuthenticated: false };
    }
}
