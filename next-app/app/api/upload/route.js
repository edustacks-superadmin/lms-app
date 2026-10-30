import { NextResponse } from 'next/server';
import { uploadToR2 } from '../../../lib/r2';
import { getAuthenticatedUser } from '@/lib/server/auth';

/**
 * Generic Upload API
 * Allows image uploads for user profiles or authenticated document submissions.
 */
export async function POST(req) {
    try {
        const { isAuthenticated } = await getAuthenticatedUser();

        const formData = await req.formData();
        const file = formData.get('file');
        const rawFolder = formData.get('folder') || 'profiles';
        const sanitizedSegments = rawFolder
            .toString()
            .split('/')
            .map(part => part.replace(/[^a-zA-Z0-9_-]/g, ''))
            .filter(Boolean);
        const folder = sanitizedSegments.length > 0 ? sanitizedSegments.join('/') : 'profiles';

        if (!file) {
            return NextResponse.json({ success: false, error: 'No file provided' }, { status: 400 });
        }

        // Allowed folders:
        // Unauthenticated callers may only upload to 'profiles' (e.g. mobile app sign-up avatar)
        if (!isAuthenticated && folder !== 'profiles') {
            return NextResponse.json({ success: false, error: 'Unauthorized: login required to upload' }, { status: 401 });
        }

        // File size check: max 10MB (max 5MB for unauthenticated profile avatars)
        const maxSizeBytes = isAuthenticated ? 10 * 1024 * 1024 : 5 * 1024 * 1024;
        if (file.size > maxSizeBytes) {
            return NextResponse.json({
                success: false,
                error: `File size exceeds the limit (${isAuthenticated ? '10MB' : '5MB'})`
            }, { status: 400 });
        }

        // Allowed extensions
        const originalName = file.name || 'image.jpg';
        const ext = originalName.split('.').pop()?.toLowerCase() || '';
        const allowedExtensions = ['jpg', 'jpeg', 'png', 'webp'];
        if (isAuthenticated) {
            allowedExtensions.push('pdf', 'gif');
        }

        if (!allowedExtensions.includes(ext)) {
            return NextResponse.json({
                success: false,
                error: `Invalid file extension. Allowed: ${allowedExtensions.join(', ')}`
            }, { status: 400 });
        }

        // Validate MIME type
        const mime = file.type?.toLowerCase() || '';
        const isImage = mime.startsWith('image/');
        const isPdf = mime === 'application/pdf';

        if (!isImage && !isPdf) {
            return NextResponse.json({
                success: false,
                error: 'Invalid file type. Only images and PDFs are allowed.'
            }, { status: 400 });
        }

        // Generate safe unique filename
        const key = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 11)}.${ext}`;

        // Convert file to buffer
        const buffer = Buffer.from(await file.arrayBuffer());

        // Upload to R2
        const url = await uploadToR2(key, buffer, file.type || 'image/jpeg');

        return NextResponse.json({
            success: true,
            url,
            key
        });

    } catch (error) {
        console.error('API Upload error:', error);
        return NextResponse.json({
            success: false,
            error: 'Upload failed',
            details: error.message
        }, { status: 500 });
    }
}
