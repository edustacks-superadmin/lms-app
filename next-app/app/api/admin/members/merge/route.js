import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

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

export const dynamic = 'force-dynamic';

async function attachRelationCounts(members) {
    const ids = (members || []).map(m => m.id);
    if (ids.length === 0) return [];

    const countByMember = {};
    ids.forEach(id => {
        countByMember[id] = {
            batches: 0,
            enrollments: 0,
            orders: 0,
            exam_attempts: 0,
            subscriptions: 0,
            bookmarks: 0,
            content_progress: 0
        };
    });

    const tables = [
        ['batch_members', 'batches'],
        ['enrollments', 'enrollments'],
        ['orders', 'orders'],
        ['exam_attempts', 'exam_attempts'],
        ['subscriptions', 'subscriptions'],
        ['bookmarks', 'bookmarks'],
        ['content_progress', 'content_progress']
    ];

    await Promise.all(tables.map(async ([table, key]) => {
        const { data } = await supabaseAdmin
            .from(table)
            .select('member_id')
            .in('member_id', ids);
        (data || []).forEach(row => {
            if (countByMember[row.member_id]) {
                countByMember[row.member_id][key] += 1;
            }
        });
    }));

    return members.map(m => ({
        ...m,
        counts: countByMember[m.id]
    }));
}

// GET /api/admin/members/merge?search=... or ?ids=8931,706,14658
export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const search = (searchParams.get('search') || '').trim();
        const idsParam = (searchParams.get('ids') || '').trim();
        const instituteId = searchParams.get('instituteId');

        let query = supabaseAdmin
            .from('members')
            .select('id, display_name, first_name, last_name, email, phone_number, username, photo_url, joining_date, created_at, is_active, is_blocked, status, auth_user_id, birth_date, gender, address1, address2, city, zip, state, community, custom_data, testpress_id, institute_id')
            .order('id', { ascending: true })
            .limit(25);

        if (instituteId) {
            query = query.eq('institute_id', Number(instituteId));
        }

        if (idsParam) {
            const ids = idsParam.split(',').map(v => Number(v.trim())).filter(n => !isNaN(n) && n > 0);
            if (ids.length === 0) return NextResponse.json({ success: true, members: [] });
            query = query.in('id', ids);
        } else if (search) {
            const num = Number(search);
            const escaped = search.replace(/[%_]/g, '');
            const orParts = [
                `email.ilike.%${escaped}%`,
                `phone_number.ilike.%${escaped}%`,
                `display_name.ilike.%${escaped}%`,
                `first_name.ilike.%${escaped}%`,
                `last_name.ilike.%${escaped}%`,
                `username.ilike.%${escaped}%`
            ];
            if (!isNaN(num) && Number.isInteger(num) && num > 0) {
                orParts.push(`id.eq.${num}`);
            }
            query = query.or(orParts.join(','));
        } else {
            return NextResponse.json({ success: true, members: [] });
        }

        const { data, error } = await query;
        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        const enriched = await attachRelationCounts(data || []);
        return NextResponse.json({ success: true, members: enriched });
    } catch (err) {
        console.error('Error searching merge candidates:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

async function transferUniqueTable(table, uniqueCol, primaryId, dupId) {
    const { data: primaryRows } = await supabaseAdmin
        .from(table)
        .select(uniqueCol)
        .eq('member_id', primaryId);
    const existingKeys = new Set((primaryRows || []).map(r => r[uniqueCol]));

    const { data: dupRows } = await supabaseAdmin
        .from(table)
        .select(`id, ${uniqueCol}`)
        .eq('member_id', dupId);

    let moved = 0;
    let skipped = 0;
    for (const row of (dupRows || [])) {
        if (existingKeys.has(row[uniqueCol])) {
            await supabaseAdmin.from(table).delete().eq('id', row.id);
            skipped++;
        } else {
            await supabaseAdmin.from(table).update({ member_id: primaryId }).eq('id', row.id);
            existingKeys.add(row[uniqueCol]);
            moved++;
        }
    }
    return { moved, skipped };
}

async function transferSimpleTable(table, primaryId, dupId) {
    const { data, error } = await supabaseAdmin
        .from(table)
        .update({ member_id: primaryId })
        .eq('member_id', dupId)
        .select('id');
    if (error) throw error;
    return (data || []).length;
}

// POST /api/admin/members/merge
export async function POST(request) {
    try {
        const body = await request.json();
        const {
            primaryId,
            duplicateIds = [],
            selectedEmail,
            selectedPhone,
            selectedPhotoUrl,
            duplicateAction = 'delete',
            deleteAuthUsers = true
        } = body;

        const pId = Number(primaryId);
        const dupIds = [...new Set((duplicateIds || []).map(Number))].filter(id => !isNaN(id) && id > 0 && id !== pId);

        if (!pId || dupIds.length === 0) {
            return NextResponse.json({ error: 'Select one primary member and at least one duplicate member.' }, { status: 400 });
        }

        const { data: allMembers, error: fetchErr } = await supabaseAdmin
            .from('members')
            .select('*')
            .in('id', [pId, ...dupIds]);
        if (fetchErr) throw fetchErr;

        const primary = (allMembers || []).find(m => m.id === pId);
        const duplicates = (allMembers || []).filter(m => dupIds.includes(m.id));
        if (!primary || duplicates.length === 0) {
            return NextResponse.json({ error: 'Selected member records not found.' }, { status: 404 });
        }

        // 1. Transfer all related records from each duplicate to primary
        const transferred = {
            batch_members: 0,
            enrollments: 0,
            orders: 0,
            exam_attempts: 0,
            subscriptions: 0,
            bookmarks: 0,
            content_progress: 0
        };

        for (const dup of duplicates) {
            const bm = await transferUniqueTable('batch_members', 'batch_id', pId, dup.id);
            transferred.batch_members += bm.moved;

            const bk = await transferUniqueTable('bookmarks', 'question_id', pId, dup.id);
            transferred.bookmarks += bk.moved;

            const cp = await transferUniqueTable('content_progress', 'content_id', pId, dup.id);
            transferred.content_progress += cp.moved;

            transferred.enrollments += await transferSimpleTable('enrollments', pId, dup.id);
            transferred.orders += await transferSimpleTable('orders', pId, dup.id);
            transferred.exam_attempts += await transferSimpleTable('exam_attempts', pId, dup.id);
            transferred.subscriptions += await transferSimpleTable('subscriptions', pId, dup.id);
        }

        // 2. Build updated primary profile (fill missing fields + apply admin choices + audit trail)
        const existingMerged = Array.isArray(primary.custom_data?.merged_accounts)
            ? primary.custom_data.merged_accounts
            : [];

        const newMergedEntries = duplicates.map(d => ({
            id: d.id,
            email: d.email || null,
            phone_number: d.phone_number || null,
            testpress_id: d.testpress_id || null,
            merged_at: new Date().toISOString()
        }));

        const primaryUpdate = {
            email: selectedEmail || primary.email,
            phone_number: selectedPhone !== undefined ? selectedPhone : primary.phone_number,
            photo_url: selectedPhotoUrl !== undefined ? selectedPhotoUrl : primary.photo_url,
            updated_at: new Date().toISOString(),
            custom_data: {
                ...(primary.custom_data || {}),
                merged_accounts: [...existingMerged, ...newMergedEntries]
            }
        };

        if (selectedEmail && primary.username === primary.email) {
            primaryUpdate.username = selectedEmail;
        }

        // Fill missing profile fields from duplicates
        for (const field of ['birth_date', 'gender', 'address1', 'address2', 'city', 'zip', 'state', 'state_code', 'community']) {
            if (!primary[field]) {
                const donor = duplicates.find(d => d[field]);
                if (donor) primaryUpdate[field] = donor[field];
            }
        }
        if (!primary.auth_user_id) {
            const donor = duplicates.find(d => d.auth_user_id);
            if (donor) primaryUpdate.auth_user_id = donor.auth_user_id;
        }

        const { error: upErr } = await supabaseAdmin
            .from('members')
            .update(primaryUpdate)
            .eq('id', pId);
        if (upErr) throw upErr;

        // 3. Delete or deactivate duplicates
        let authDeleted = 0;
        if (duplicateAction === 'delete') {
            const { error: delErr } = await supabaseAdmin
                .from('members')
                .delete()
                .in('id', dupIds);
            if (delErr) throw delErr;

            if (deleteAuthUsers) {
                const keepAuthId = primaryUpdate.auth_user_id || primary.auth_user_id;
                for (const dup of duplicates) {
                    if (dup.auth_user_id && dup.auth_user_id !== keepAuthId) {
                        const { error: authErr } = await supabaseAdmin.auth.admin.deleteUser(dup.auth_user_id);
                        if (!authErr) authDeleted++;
                    }
                }
            }
        } else {
            const { error: deactErr } = await supabaseAdmin
                .from('members')
                .update({
                    is_active: false,
                    status: 'inactive',
                    is_blocked: true,
                    updated_at: new Date().toISOString(),
                    custom_data: {
                        merged_into_member_id: pId,
                        merged_at: new Date().toISOString()
                    }
                })
                .in('id', dupIds);
            if (deactErr) throw deactErr;
        }

        return NextResponse.json({
            success: true,
            primaryId: pId,
            mergedIds: dupIds,
            duplicateAction,
            authDeleted,
            transferred
        });
    } catch (err) {
        console.error('Error merging members:', err);
        return NextResponse.json({ error: err.message || 'Failed to merge members' }, { status: 500 });
    }
}
