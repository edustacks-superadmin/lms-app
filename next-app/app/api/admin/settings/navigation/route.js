import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getInstituteIdFromRequest } from '../../../../../lib/server/getInstituteFromRequest';

export async function GET(request) {
    try {
        const instituteId = await getInstituteIdFromRequest(request);
        const settings = await prisma.institute_settings.findFirst({
            where: { id: instituteId }
        });

        if (!settings) {
            return NextResponse.json({ error: 'Settings not found' }, { status: 404 });
        }

        const flags = settings.feature_flags || {};
        const isMaheshIES = Number(instituteId) === 10 || settings.slug === 'maheshiesacademy';

        const headerMenu = flags.header_menu || {
            showHome: true,
            showStore: true,
            show3dLab: flags.threeDLabEnabled !== undefined ? flags.threeDLabEnabled : isMaheshIES,
            showPosts: flags.postsEnabled !== false,
            showSuccessStories: true,
            showResources: flags.resourcesEnabled !== false,
            showGallery: flags.galleryEnabled !== false,
            showCompany: flags.aboutUsEnabled !== false || flags.instructorsEnabled !== false || flags.careersEnabled !== false || flags.faqEnabled !== false,
            customLinks: flags.customNavLinks || []
        };

        return NextResponse.json({
            success: true,
            headerMenu,
            instituteName: settings.name,
            instituteId: instituteId.toString()
        });
    } catch (error) {
        console.error('Error fetching navigation settings:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const body = await request.json();
        const { headerMenu } = body;

        const instituteId = await getInstituteIdFromRequest(request);
        const settings = await prisma.institute_settings.findFirst({
            where: { id: instituteId }
        });

        if (!settings) {
            return NextResponse.json({ error: 'Settings not found' }, { status: 404 });
        }

        const currentFlags = settings.feature_flags || {};
        const updatedFlags = {
            ...currentFlags,
            header_menu: headerMenu,
            // Keep common flags in sync for backwards compatibility
            threeDLabEnabled: Boolean(headerMenu.show3dLab),
            postsEnabled: headerMenu.showPosts !== undefined ? Boolean(headerMenu.showPosts) : currentFlags.postsEnabled,
            resourcesEnabled: headerMenu.showResources !== undefined ? Boolean(headerMenu.showResources) : currentFlags.resourcesEnabled,
            galleryEnabled: headerMenu.showGallery !== undefined ? Boolean(headerMenu.showGallery) : currentFlags.galleryEnabled
        };

        await prisma.institute_settings.update({
            where: { id: instituteId },
            data: { feature_flags: updatedFlags }
        });

        return NextResponse.json({ success: true, headerMenu });
    } catch (error) {
        console.error('Error updating navigation settings:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
