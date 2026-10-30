const { S3Client, CopyObjectCommand, ListObjectsV2Command } = require('@aws-sdk/client-s3');
require('dotenv').config({ path: './.env' });

const r2Client = new S3Client({
    region: 'auto',
    endpoint: 'https://' + process.env.R2_ACCOUNT_ID + '.r2.cloudflarestorage.com',
    credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    },
});

const BUCKET = process.env.R2_BUCKET_NAME || 'lms-assets';

async function fix() {
    const sourceKey = 'iconsCustom/1793342747818-logonew.png';

    const copyCmd1 = new CopyObjectCommand({
        Bucket: BUCKET,
        CopySource: encodeURIComponent(BUCKET + '/' + sourceKey),
        Key: 'icons/Custom/1793342747818-appsc-official-logo.png',
        ContentType: 'image/png'
    });
    await r2Client.send(copyCmd1);
    console.log('Copied to icons/Custom/1793342747818-appsc-official-logo.png');

    const copyCmd2 = new CopyObjectCommand({
        Bucket: BUCKET,
        CopySource: encodeURIComponent(BUCKET + '/' + sourceKey),
        Key: 'icons/Custom/1793342747818-logonew.png',
        ContentType: 'image/png'
    });
    await r2Client.send(copyCmd2);
    console.log('Copied to icons/Custom/1793342747818-logonew.png');

    const listCmd = new ListObjectsV2Command({
        Bucket: BUCKET,
        Prefix: 'icons/Custom/',
        Delimiter: '/'
    });
    const { Contents } = await r2Client.send(listCmd);
    console.log('\nCurrent icons in icons/Custom/:');
    Contents.forEach(c => console.log(' -', c.Key, c.LastModified));
}

fix().catch(console.error);
