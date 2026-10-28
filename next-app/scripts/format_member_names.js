const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

function formatPersonName(name) {
    if (!name || typeof name !== 'string') return name;
    if (name.includes('@')) return name; // Don't format email addresses
    const trimmed = name.trim();
    if (!trimmed) return name;

    return trimmed
        .split(/\s+/)
        .map(word => {
            if (word.includes('.')) {
                return word
                    .split('.')
                    .map(part => {
                        if (!part) return '';
                        if (part.length === 1) return part.toUpperCase();
                        return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
                    })
                    .join('.');
            }
            if (word.length === 1) {
                return word.toUpperCase();
            }
            if (/^(II|III|IV|VI|VII|VIII)$/i.test(word)) {
                return word.toUpperCase();
            }
            return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
        })
        .join(' ');
}

module.exports = { formatPersonName };

async function main() {
    const isExecute = process.argv.includes('--execute');
    console.log(`\n======================================================`);
    console.log(`MEMBER NAMES TITLE-CASING CLEANUP`);
    console.log(`Mode: ${isExecute ? 'EXECUTE (LIVE UPDATE)' : 'DRY-RUN (NO CHANGES MADE)'}`);
    console.log(`======================================================\n`);

    // Fetch members in chunks with retry
    let members = [];
    for (let retry = 0; retry < 3; retry++) {
        try {
            members = await prisma.members.findMany({
                where: {
                    display_name: { not: null, gt: '' }
                },
                select: {
                    id: true,
                    display_name: true,
                    first_name: true,
                    last_name: true,
                    email: true
                },
                orderBy: { id: 'asc' }
            });
            break;
        } catch (err) {
            console.log(`Attempt ${retry + 1} failed: ${err.message}. Retrying in 2s...`);
            await new Promise(r => setTimeout(r, 2000));
        }
    }

    console.log(`Loaded ${members.length} total members with display_name.`);

    const toUpdate = [];
    for (const m of members) {
        if (m.display_name === 'Ghost User') continue;

        const formattedDisplay = formatPersonName(m.display_name);
        const formattedFirst = m.first_name ? formatPersonName(m.first_name) : m.first_name;
        const formattedLast = m.last_name ? formatPersonName(m.last_name) : m.last_name;

        if (formattedDisplay !== m.display_name) {
            toUpdate.push({
                id: m.id,
                email: m.email,
                old_display: m.display_name,
                new_display: formattedDisplay,
                old_first: m.first_name,
                new_first: formattedFirst,
                old_last: m.last_name,
                new_last: formattedLast
            });
        }
    }

    console.log(`Found ${toUpdate.length} members with display_name needing proper casing.`);

    console.log(`\nSample of 15 members to be updated:`);
    toUpdate.slice(0, 15).forEach(m => {
        console.log(`  - [ID ${m.id}] "${m.old_display}" -> "${m.new_display}"`);
    });

    if (!isExecute) {
        console.log(`\nTo execute the updates, run: node scripts/format_member_names.js --execute`);
        return;
    }

    console.log(`\nStarting ultra-fast batched SQL update of ${toUpdate.length} members...`);
    const BATCH_SIZE = 100;
    let updated = 0;
    const startTime = Date.now();

    for (let i = 0; i < toUpdate.length; i += BATCH_SIZE) {
        const batch = toUpdate.slice(i, i + BATCH_SIZE);
        
        // Escape single quotes for SQL safety
        const valuesList = batch.map(b => {
            const safeDisplay = b.new_display.replace(/'/g, "''");
            const safeFirst = b.new_first ? `'${b.new_first.replace(/'/g, "''")}'` : 'NULL';
            const safeLast = b.new_last ? `'${b.new_last.replace(/'/g, "''")}'` : 'NULL';
            return `(${b.id}, '${safeDisplay}', ${safeFirst}, ${safeLast})`;
        }).join(',\n');

        const sql = `
            UPDATE members AS m
            SET 
                display_name = v.new_display,
                first_name = COALESCE(v.new_first, m.first_name),
                last_name = COALESCE(v.new_last, m.last_name),
                updated_at = NOW()
            FROM (VALUES
                ${valuesList}
            ) AS v(id, new_display, new_first, new_last)
            WHERE m.id = v.id;
        `;

        await prisma.$queryRawUnsafe(sql);
        updated += batch.length;

        if (updated % 500 === 0 || updated === toUpdate.length) {
            const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
            console.log(`Progress: ${updated}/${toUpdate.length} members updated [${elapsed}s]`);
        }
    }

    console.log(`\n🎉 Success! Formatted names for all ${updated} members in ${((Date.now() - startTime) / 1000).toFixed(1)}s.`);
}

if (require.main === module) {
    main()
        .catch(console.error)
        .finally(async () => {
            await prisma.$disconnect();
        });
}
