const { S3Client, CopyObjectCommand, DeleteObjectCommand, ListObjectsV2Command } = require('@aws-sdk/client-s3');
require('dotenv').config({ path: './next-app/.env' });

const r2Client = new S3Client({
    region: 'auto',
    endpoint: 'https://' + process.env.R2_ACCOUNT_ID + '.r2.cloudflarestorage.com',
    credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    },
});

const BUCKET = process.env.R2_BUCKET_NAME || 'lms-assets';

async function updateR2() {
    // 1. Copy to clean APPSC name
    const copyCmd = new CopyObjectCommand({
        Bucket: BUCKET,
        CopySource: encodeURIComponent(BUCKET + '/iconsCustom/1793342747818-logonew.png'),
        Key: 'icons/Custom/1793342747818-APPSC-Official-Logo.png',
        ContentType: 'image/png'
    });
    await r2Client.send(copyCmd);
    console.log('Created icons/Custom/1793342747818-APPSC-Official-Logo.png');

    // 2. Delete temporary logonew from icons/Custom/
    try {
        await r2Client.send(new DeleteObjectCommand({
            Bucket: BUCKET,
            Key: 'icons/Custom/1793342747818-logonew.png'
        }));
        await r2Client.send(new DeleteObjectCommand({
            Bucket: BUCKET,
            Key: 'icons/Custom/1793342747818-appsc-official-logo.png'
        }));
    } catch (e) {
        console.warn('Delete temp failed:', e.message);
    }

    // 3. Verify final list in icons/Custom/
    const listCmd = new ListObjectsV2Command({
        Bucket: BUCKET,
        Prefix: 'icons/Custom/',
        Delimiter: '/'
    });
    const { Contents } = await r2Client.send(listCmd);
    console.log('\nFinal contents of icons/Custom/:');
    Contents.forEach(c => console.log(' -', c.Key, c.LastModified));
}

updateR2().catch(console.error);
