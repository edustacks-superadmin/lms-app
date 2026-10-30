import { NextResponse } from 'next/server';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getAuthenticatedUser } from '@/lib/server/auth';

// R2 Configuration
const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID;
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;
const R2_BUCKET = process.env.R2_BUCKET_NAME || 'lms-assets';
const R2_PUBLIC_DOMAIN = process.env.R2_PUBLIC_DOMAIN?.split('NEXT_PUBLIC')[0].trim();

const r2Client = new S3Client({
    region: 'auto',
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
        accessKeyId: R2_ACCESS_KEY_ID,
        secretAccessKey: R2_SECRET_ACCESS_KEY,
    },
});

export async function POST(req) {
    try {
        const { isAdmin } = await getAuthenticatedUser();
        if (!isAdmin) {
            return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
        }

        const formData = await req.formData();
        const file = formData.get('file');
        const rawFolder = formData.get('folder') || 'uploads';
        const sanitizedSegments = rawFolder
            .toString()
            .split('/')
            .map(part => part.replace(/[^a-zA-Z0-9_-]/g, ''))
            .filter(Boolean);
        const folder = sanitizedSegments.length > 0 ? sanitizedSegments.join('/') : 'uploads';

        if (!file) {
            return NextResponse.json({ error: 'No file provided' }, { status: 400 });
        }

        // File size check (max 50MB)
        const MAX_SIZE = 50 * 1024 * 1024;
        if (file.size > MAX_SIZE) {
            return NextResponse.json({ error: 'File size exceeds 50MB limit' }, { status: 400 });
        }

        // Allowed extensions
        const safeName = file.name ? file.name.replace(/[^a-zA-Z0-9.-]/g, '_') : 'image.png';
        const ext = safeName.split('.').pop()?.toLowerCase() || '';
        const allowedExtensions = [
            'jpg', 'jpeg', 'png', 'webp', 'gif', 'svg',
            'pdf', 'mp3', 'wav', 'ogg', 'mp4', 'webm', 'zip'
        ];

        if (!allowedExtensions.includes(ext)) {
            return NextResponse.json({
                error: `Invalid file extension. Allowed extensions: ${allowedExtensions.join(', ')}`
            }, { status: 400 });
        }

        const timestamp = Date.now();
        const fileName = `${timestamp}-${safeName}`;
        const key = `${folder}/${fileName}`;

        // Convert file to buffer
        const buffer = Buffer.from(await file.arrayBuffer());

        // Upload to R2
        const command = new PutObjectCommand({
            Bucket: R2_BUCKET,
            Key: key,
            Body: buffer,
            ContentType: file.type || 'application/octet-stream'
        });

        await r2Client.send(command);

        const publicUrl = `${R2_PUBLIC_DOMAIN}/${key}`;

        return NextResponse.json({
            success: true,
            url: publicUrl,
            name: fileName
        });

    } catch (error) {
        console.error('Error uploading file to R2:', error);
        return NextResponse.json({ error: 'Internal Server Error', details: error.message }, { status: 500 });
    }
}
