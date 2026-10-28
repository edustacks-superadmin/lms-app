const dotenv = require('dotenv');
dotenv.config({ path: '.env.local' });
dotenv.config();

const { getTestpressToken, fetchWithRetry } = require('../lib/testpressAuth');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

function parseTestpressDob(dobStr) {
  if (!dobStr || typeof dobStr !== 'string') return null;
  const parts = dobStr.trim().split('/');
  if (parts.length === 3) {
    const day = parts[0].padStart(2, '0');
    const month = parts[1].padStart(2, '0');
    const year = parts[2];
    if (year.length === 4 && !isNaN(Number(year)) && !isNaN(Number(month)) && !isNaN(Number(day))) {
      const m = Number(month);
      const d = Number(day);
      const y = Number(year);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1940 && y <= 2025) {
        return `${year}-${month}-${day}`;
      }
    }
  }
  return null;
}

function cleanPhone(phoneStr) {
  if (!phoneStr || typeof phoneStr !== 'string') return null;
  const cleaned = phoneStr.trim();
  if (!cleaned || cleaned.includes('-') || cleaned.length < 8) return null;
  if (/^0+$/.test(cleaned) || /^9{10,}$/.test(cleaned) || /^1{10,}$/.test(cleaned)) return null;
  return cleaned;
}

async function runSync() {
  console.log('--- TESTPRESS PHONE & DOB BACKFILL SYNC ---');

  // 1. Fetch all members with testpress_id needing phone or dob
  console.log('Fetching members from DB needing phone or DOB...');
  const membersNeedingData = await prisma.members.findMany({
    where: {
      testpress_id: { not: null },
      OR: [
        { phone_number: null },
        { phone_number: '' },
        { birth_date: null }
      ]
    },
    select: {
      id: true,
      email: true,
      testpress_id: true,
      phone_number: true,
      birth_date: true
    }
  });

  console.log(`Found ${membersNeedingData.length} members with testpress_id needing phone or DOB.`);
  if (membersNeedingData.length === 0) {
    console.log('All members with testpress_id already have phone and DOB!');
    await prisma.$disconnect();
    return;
  }

  // Create lookup maps by testpress_id and email
  const tpIdMap = new Map();
  const emailMap = new Map();
  for (const m of membersNeedingData) {
    if (m.testpress_id) tpIdMap.set(Number(m.testpress_id), m);
    if (m.email) emailMap.set(m.email.toLowerCase().trim(), m);
  }

  let token;
  try {
    token = await getTestpressToken();
  } catch (err) {
    console.error('Cannot obtain Testpress token:', err.message);
    console.log('If throttled, please wait until the cooldown expires.');
    await prisma.$disconnect();
    return;
  }

  const baseUrl = process.env.TESTPRESS_BASE_URL || 'https://thapovaninstitute.testpress.in';
  let nextUrl = `${baseUrl}/api/v2.5/admin/users/?page_size=250`;
  let pageNum = 1;
  let totalMatched = 0;
  let totalPhoneUpdated = 0;
  let totalDobUpdated = 0;
  let pendingUpdates = [];

  async function flushUpdates() {
    if (pendingUpdates.length === 0) return;
    const batch = pendingUpdates;
    pendingUpdates = [];

    // Construct SQL UPDATE with VALUES clause
    // (id, phone, dob)
    const valuesSql = batch.map(u => {
      const phoneLiteral = u.phone ? `'${u.phone.replace(/'/g, "''")}'` : 'NULL';
      const dobLiteral = u.dob ? `'${u.dob}'::date` : 'NULL';
      return `(${u.id}, ${phoneLiteral}, ${dobLiteral})`;
    }).join(', ');

    const sql = `
      UPDATE public.members AS m
      SET phone_number = COALESCE(v.phone, m.phone_number),
          birth_date = COALESCE(v.dob, m.birth_date),
          updated_at = NOW()
      FROM (VALUES ${valuesSql}) AS v(id, phone, dob)
      WHERE m.id = v.id;
    `;

    try {
      await prisma.$executeRawUnsafe(sql);
      console.log(`  -> Flushed ${batch.length} updates to database.`);
    } catch (dbErr) {
      console.error('Database update error:', dbErr.message);
    }
  }

  while (nextUrl) {
    console.log(`Fetching Page ${pageNum}... (${nextUrl})`);
    let res;
    try {
      res = await fetchWithRetry(nextUrl, {
        headers: {
          'Authorization': `JWT ${token}`,
          'Content-Type': 'application/json'
        }
      });
    } catch (fetchErr) {
      console.error(`Error fetching page ${pageNum}:`, fetchErr.message);
      break;
    }

    if (!res.ok) {
      console.error(`Page ${pageNum} returned HTTP ${res.status}: ${await res.text()}`);
      break;
    }

    const data = await res.json();
    const results = data.results || [];
    console.log(`Page ${pageNum}: received ${results.length} users (total TP users: ${data.count || '?'})`);

    for (const tpUser of results) {
      let matchedMember = tpIdMap.get(Number(tpUser.id));
      if (!matchedMember && tpUser.email) {
        matchedMember = emailMap.get(tpUser.email.toLowerCase().trim());
      }

      if (matchedMember) {
        let needsUpdate = false;
        let newPhone = null;
        let newDob = null;

        const cleanedPhone = cleanPhone(tpUser.phone);
        if ((!matchedMember.phone_number || matchedMember.phone_number.trim() === '') && cleanedPhone) {
          newPhone = cleanedPhone;
          matchedMember.phone_number = cleanedPhone;
          needsUpdate = true;
          totalPhoneUpdated++;
        }

        const parsedDob = parseTestpressDob(tpUser.birth_date);
        if (!matchedMember.birth_date && parsedDob) {
          newDob = parsedDob;
          matchedMember.birth_date = parsedDob;
          needsUpdate = true;
          totalDobUpdated++;
        }

        if (needsUpdate) {
          totalMatched++;
          pendingUpdates.push({
            id: matchedMember.id,
            phone: newPhone,
            dob: newDob
          });

          if (pendingUpdates.length >= 100) {
            await flushUpdates();
          }
        }
      }
    }

    nextUrl = data.next;
    pageNum++;
  }

  await flushUpdates();

  console.log('--- SYNC COMPLETE ---');
  console.log(`Total members updated: ${totalMatched}`);
  console.log(`- Phones updated: ${totalPhoneUpdated}`);
  console.log(`- DOBs updated: ${totalDobUpdated}`);

  await prisma.$disconnect();
}

runSync().catch(console.error);
