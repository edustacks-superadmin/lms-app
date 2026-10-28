const { spawn } = require('child_process');
const path = require('path');

const chapters = [
    { id: 34, name: 'Environmental Engineering and Pollution Control' },
    { id: 37, name: 'Design of R.C.C, Prestress & Steel structures' },
    { id: 40, name: 'Sewage Disposal & Air Pollution Engg' },
    { id: 26, name: 'Strength of Materials' },
    { id: 32, name: 'Geotechnical Engineering' },
    { id: 28, name: 'Structural Analysis' },
    { id: 42, name: 'Irrigation Engineering & Hydraulic Structures' },
    { id: 18, name: 'Building Materials and Construction Practices' }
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
    console.log(`🚀 Starting Batch 3 (${chapters.length} Core Chapters) via DeepSeek V3...`);

    for (let i = 0; i < chapters.length; i++) {
        const c = chapters[i];
        console.log(`\n[Progress: Chapter ${i + 1}/${chapters.length}]`);
        await runChapter(c);
    }

    const elapsedMin = ((Date.now() - startTime) / 60000).toFixed(1);
    console.log(`\n===============================================================`);
    console.log(`🎉 BATCH 3 COMPLETE! All core subject chapters processed in ${elapsedMin} minutes.`);
    console.log(`===============================================================`);
}

runAll().catch(console.error);
