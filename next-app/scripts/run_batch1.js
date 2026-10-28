const { spawn } = require('child_process');
const path = require('path');

const chapters = [
    { id: 25, name: 'Soil Mechanics & Foundation Engineering' },
    { id: 45, name: 'Railway Engineering' },
    { id: 44, name: 'Building Materials' },
    { id: 36, name: 'Engineering Hydrology' },
    { id: 46, name: 'Surveying' },
    { id: 48, name: 'Engineering Materials' },
    { id: 41, name: 'Transportation Engineering' },
    { id: 35, name: 'Newly added topics' }
];

async function runChapter(chapter) {
    return new Promise((resolve, reject) => {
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
                resolve();
            } else {
                console.error(`⚠️ Chapter ${chapter.id} "${chapter.name}" exited with code ${code}. Continuing to next...`);
                resolve(); // Resolve so batch does not abort
            }
        });

        child.on('error', (err) => {
            console.error(`❌ Error launching Chapter ${chapter.id}:`, err);
            resolve();
        });
    });
}

async function runAll() {
    const startTime = Date.now();
    console.log(`🚀 Starting Batch 1 of 8 Chapters via DeepSeek V3...`);

    for (let i = 0; i < chapters.length; i++) {
        const c = chapters[i];
        console.log(`\n[Progress: Chapter ${i + 1}/${chapters.length}]`);
        await runChapter(c);
    }

    const elapsedMin = ((Date.now() - startTime) / 60000).toFixed(1);
    console.log(`\n===============================================================`);
    console.log(`🎉 BATCH 1 COMPLETE! All 8 chapters processed in ${elapsedMin} minutes.`);
    console.log(`===============================================================`);
}

runAll().catch(console.error);
