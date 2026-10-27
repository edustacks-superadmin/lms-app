import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getTestpressToken, fetchWithRetry } from '../../../../lib/testpressAuth';

export async function POST(request) {
    try {
        let body = {};
        try {
            body = await request.json();
        } catch (e) { }

        const supabaseAdmin = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );

        const baseUrl = process.env.TESTPRESS_BASE_URL || 'https://thapovaninstitute.testpress.in';

        // Get cached token
        let token;
        try {
            token = await getTestpressToken();
        } catch (authError) {
            console.error('Testpress authentication error:', authError);
            return NextResponse.json(
                {
                    error: 'Testpress authentication failed',
                    details: authError.message
                },
                { status: 401 }
            );
        }

        // Check if targeting 2026 or unmigrated users only (starts at page 691)
        const is2026Only = body.year === 2026 || body.unmigratedOnly !== false;
        const startPage = is2026Only ? 691 : 1;

        let allUsers = [];
        let nextUrl = `${baseUrl}/api/v2.5/admin/users/?page=${startPage}`;
        let pageCount = 0;

        while (nextUrl) {
            pageCount++;
            const usersResponse = await fetchWithRetry(nextUrl, {
                headers: {
                    'Authorization': `JWT ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            if (!usersResponse.ok) {
                break;
            }

            const usersData = await usersResponse.json();
            const pageUsers = usersData.results || [];

            if (is2026Only) {
                for (const u of pageUsers) {
                    const created = new Date(u.created);
                    if (u.id > 14089 || created >= new Date('2026-01-01T00:00:00+05:30')) {
                        allUsers.push(u);
                    }
                }
            } else {
                allUsers = allUsers.concat(pageUsers);
            }

            nextUrl = usersData.next;
        }

        console.log(`Total users fetched: ${allUsers.length}`);

        // Sync users to local database
        const results = {
            imported: 0,
            updated: 0,
            skipped: 0,
            failed: 0,
            errors: []
        };

        for (const tpUser of allUsers) {
            try {
                const email = (tpUser.email || '').trim().toLowerCase();
                if (!email) {
                    results.skipped++;
                    continue;
                }

                // Check if user already exists
                const { data: existingMember } = await supabaseAdmin
                    .from('members')
                    .select('id, email, username, testpress_id, password')
                    .or(`testpress_id.eq.${tpUser.id},email.eq.${email}`)
                    .maybeSingle();

                const displayName = tpUser.display_name ||
                    [tpUser.first_name, tpUser.last_name].filter(Boolean).join(' ') ||
                    tpUser.username ||
                    email.split('@')[0];

                const memberData = {
                    email,
                    display_name: displayName,
                    first_name: tpUser.first_name || null,
                    last_name: tpUser.last_name || null,
                    phone_number: tpUser.phone || null,
                    testpress_id: tpUser.id,
                    role: tpUser.is_staff ? 'admin' : 'student',
                    is_active: tpUser.is_active ?? true,
                    institute_id: 10,
                    password: 'Welcome@123',
                    city: tpUser.city || null,
                    state: tpUser.state || null,
                    zip: tpUser.zip || null
                };

                if (existingMember) {
                    const { error: updateError } = await supabaseAdmin
                        .from('members')
                        .update(memberData)
                        .eq('id', existingMember.id);

                    if (updateError) {
                        results.failed++;
                        results.errors.push(`Failed to update: ${email}`);
                    } else {
                        results.updated++;
                    }
                } else {
                    let username = tpUser.username || email;
                    const { data: existingUser } = await supabaseAdmin
                        .from('members')
                        .select('id')
                        .eq('username', username)
                        .maybeSingle();

                    if (existingUser) {
                        username = `${username}_tp${tpUser.id}`;
                    }

                    const { error: insertError } = await supabaseAdmin
                        .from('members')
                        .insert({
                            ...memberData,
                            username,
                            created_at: tpUser.created || new Date().toISOString()
                        });

                    if (insertError) {
                        results.failed++;
                        results.errors.push(`Failed to import: ${email} - ${insertError.message}`);
                    } else {
                        results.imported++;
                    }
                }
            } catch (error) {
                results.failed++;
                results.errors.push(`Error: ${tpUser.email} - ${error.message}`);
            }
        }

        return NextResponse.json({
            success: true,
            total: allUsers.length,
            results
        });

    } catch (error) {
        console.error('Testpress users sync error:', error);
        return NextResponse.json(
            { error: error.message || 'Internal server error' },
            { status: 500 }
        );
    }
}
