const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({
    datasources: {
        db: {
            url: process.env.DATABASE_URL || 'postgresql://postgres.xalbtjoykovnlbjeddtv:beTheBest12321@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true'
        }
    }
});

async function main() {
    console.log('🔄 Mapping child chapter subjects to their main parent subjects...\n');

    // Define parent mapping
    // Parent Name -> Array of prefixes or exact child names
    const mappings = [
        {
            parentName: 'Strength of Materials',
            parentId: 2,
            match: name => /^SOM\d+$/i.test(name)
        },
        {
            parentName: 'Structural Analysis',
            parentId: 3,
            match: name => /^SA\d+$/i.test(name)
        },
        {
            parentName: 'Steel structures',
            parentId: 309,
            match: name => /^SS\d+$/i.test(name)
        },
        {
            parentName: 'RCC',
            parentId: 308,
            match: name => /^RCC CH \d+$/i.test(name)
        },
        {
            parentName: 'Geotech',
            parentId: 4,
            match: name => /^GT\d+$/i.test(name) || name === 'Soil mechanics' || name === 'Foundation Engineering'
        },
        {
            parentName: 'Hydrology',
            parentId: 310,
            match: name => /^Hydro ch \d+$/i.test(name)
        },
        {
            parentName: 'IE',
            parentId: 311,
            match: name => /^Irri ch \d+$/i.test(name) || /^Irri Ch \d+$/i.test(name)
        },
        {
            parentName: 'Environmental Engg',
            parentId: 16,
            match: name => ['EE-1', 'EE-2', 'Air Pollution', 'Noise Pollution', 'Solid Waste Management'].includes(name)
        }
    ];

    const allSubjects = await prisma.subjects.findMany({
        select: { id: true, name: true, parent_id: true }
    });

    let totalUpdated = 0;

    for (const mapping of mappings) {
        console.log(`\n📌 Processing Parent: ${mapping.parentName} (ID: ${mapping.parentId})`);
        const children = allSubjects.filter(s => mapping.match(s.name) && s.id !== mapping.parentId);

        for (const child of children) {
            if (child.parent_id !== mapping.parentId) {
                await prisma.subjects.update({
                    where: { id: child.id },
                    data: { parent_id: mapping.parentId }
                });
                console.log(`  ✅ ${child.name} (ID: ${child.id}) -> parent set to ${mapping.parentName} (${mapping.parentId})`);
                totalUpdated++;
            } else {
                console.log(`  ℹ️  ${child.name} already has parent ${mapping.parentId}`);
            }
        }
    }

    console.log(`\n🎉 Successfully updated ${totalUpdated} subject parent links!`);
}

main().catch(console.error).finally(() => prisma.$disconnect());
