const { spawn } = require('child_process');
const path = require('path');

const chapters = [
    { id: 33, name: 'Prestressed Concrete' },
    { id: 43, name: 'Project Management & Estimation' },
    { id: 22, name: 'Surveying (Set 2)' },
    { id: 30, name: 'Limit State Design of Steel Structures' },
    { id: 27, name: 'Hydraulics & Fluid Mechanics' },
    { id: 38, name: 'Water Supply Engineering' },
    { id: 39, name: 'Fluid Mechanics And Machines And Hydrology' },
    { id: 47, name: 'Construction engg and management' },
    { id: 21, name: 'Surveying (Set 1)' }
];

async function runChapter(chapter) {
    return new Promise((resolve) => {
        console.log(`\n===============================================================`);
        console.log(`▶️ STARTING CHAPTER ${chapter.id}: "${chapter.name}"`);
        console.log(`===============================================================`);

        const scriptPath = path.join(__dirname, 'generate_chapter_explanations.js');
        const child = spawn('node', [scriptPath, '--chapter', String(chapter.id), '--provider', 'deepseek'], {
            stdio: 'inherit',
            cwd: path.join(__dirname, '..')
        });

        child.on('close', (code) => {
            if (code === 0) {
                console.log(`✅ Chapter ${chapter.id} "${chapter.name}" completed successfully.`);
            } else {
                console.error(`⚠️ Chapter ${chapter.id} "${chapter.name}" exited with code ${code}. Continuing to next...`);
            }
            resolve();
        });

        child.on('error', (err) => {
            console.error(`❌ Error launching Chapter ${chapter.id}:`, err);
            resolve();
        });
    });
}

async function runAll() {
    const startTime = Date.now();
    console.log(`🚀 Starting Batch 2 (${chapters.length} Chapters) via DeepSeek V3...`);

    for (let i = 0; i < chapters.length; i++) {
        const c = chapters[i];
        console.log(`\n[Progress: Chapter ${i + 1}/${chapters.length}]`);
        await runChapter(c);
    }

    const elapsedMin = ((Date.now() - startTime) / 60000).toFixed(1);
    console.log(`\n===============================================================`);
    console.log(`🎉 BATCH 2 COMPLETE! All chapters processed in ${elapsedMin} minutes.`);
    console.log(`===============================================================`);
}

runAll().catch(console.error);
