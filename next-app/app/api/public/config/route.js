import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getInstituteFromRequest } from '../../../../lib/server/getInstituteFromRequest';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request) {
    let platform = 'web';
    try {
        const { searchParams } = new URL(request.url);
        platform = searchParams.get('platform') || 'web';
        const instituteIdParam = searchParams.get('instituteId');

        let settings = null;

        // Fast direct lookup by instituteId via supabaseAdmin
        if (instituteIdParam) {
            try {
                const { data } = await supabaseAdmin
                    .from('institute_settings')
                    .select('*')
                    .eq('id', Number(instituteIdParam))
                    .maybeSingle();
                settings = data;
            } catch (err) {
                console.warn('Config: Direct instituteId lookup failed:', err.message);
            }
        }

        // Fallback to request host / subdomain resolution
        if (!settings) {
            settings = await getInstituteFromRequest(request);
        }

        // If settings still unavailable (e.g. database connection blip), use reliable defaults
        if (!settings) {
            return NextResponse.json({
                appName: 'Mahesh IES Academy',
                logoUrl: null,
                platform: platform,
                primaryColor: '#10b981',
                secondaryColor: '#3b82f6',
                tertiaryColor: '#f59e0b',
                maintenance: { enabled: false, title: '', message: '', estimatedTime: '' },
                version: { current: '1.0.0', minimum: '1.0.0', forceUpdate: false, updateMessage: '', storeUrl: '' },
                mobileFeatures: {
                    darkMode: false,
                    offlineMode: false,
                    biometricLogin: false,
                    pushNotifications: true,
                    preventExamScreenshots: true,
                    preventPdfScreenshots: true,
                    preventAllScreenshots: false
                },
                security: {
                    preventExamScreenshots: true,
                    preventPdfScreenshots: true,
                    preventAllScreenshots: false
                },
                features: {
                    aiChat: true,
                    leaderboard: true,
                    hideLeaderboardNames: false,
                    examMode: true,
                    bookmarks: true,
                    studentAnalytics: true,
                    posts: true,
                    courseReviews: true,
                    discussionForum: false,
                    liveClasses: true,
                    dailyStreaks: false,
                    achievementBadges: false,
                    referralProgram: false
                },
                social: {}
            });
        }

        // Get platform-specific config
        const androidConfig = settings.android_app_config || {};
        const iosConfig = settings.ios_app_config || {};
        const desktopConfig = settings.desktop_app_config || {};
        const featureFlags = settings.feature_flags || {};

        // Select config based on platform
        let platformConfig = androidConfig; // Default
        if (platform === 'ios') {
            platformConfig = iosConfig;
        } else if (['web', 'windows', 'macos'].includes(platform)) {
            platformConfig = desktopConfig;
        }

        // Build response based on platform
        const response = {
            // Basic Info
            appName: settings.name || 'App',
            logoUrl: settings.logo_url,
            platform: platform,

            // Branding
            primaryColor: platformConfig.primaryColor || settings.theme_color || '#10b981',
            secondaryColor: platformConfig.secondaryColor || '#3b82f6',
            tertiaryColor: platformConfig.tertiaryColor || '#f59e0b',

            // Maintenance Mode
            maintenance: {
                enabled: platformConfig.maintenanceEnabled || false,
                title: platformConfig.maintenanceTitle || 'Under Maintenance',
                message: platformConfig.maintenanceMessage || 'We are upgrading our servers. Please check back soon.',
                estimatedTime: platformConfig.maintenanceEstimatedTime || ''
            },

            // Version Control
            version: {
                current: platformConfig.currentVersion || platformConfig.version || '1.0.0',
                minimum: platformConfig.minimumVersion || '1.0.0',
                forceUpdate: platformConfig.forceUpdate || false,
                updateMessage: platformConfig.updateMessage || 'A new version is available. Please update to continue.',
                // Platform-specific store URL
                storeUrl: platform === 'ios'
                    ? (platformConfig.appStoreUrl || '')
                    : (['web', 'windows', 'macos'].includes(platform) ? (platformConfig.windowsInstallerUrl || platformConfig.macInstallerUrl || '') : (platformConfig.playStoreUrl || ''))
            },

            // Mobile-Specific Features
            mobileFeatures: {
                darkMode: platformConfig.darkModeEnabled || false,
                offlineMode: platformConfig.offlineModeEnabled || false,
                // Platform-specific biometric
                biometricLogin: platform === 'ios'
                    ? (platformConfig.faceIdEnabled || false)
                    : (platformConfig.biometricLoginEnabled || false),
                pushNotifications: platformConfig.pushNotificationsEnabled !== false,
                // Security / Screenshot Protection
                preventExamScreenshots: platformConfig.preventExamScreenshots !== undefined ? platformConfig.preventExamScreenshots : true,
                preventPdfScreenshots: platformConfig.preventPdfScreenshots !== undefined ? platformConfig.preventPdfScreenshots : true,
                preventAllScreenshots: platformConfig.preventAllScreenshots || false,
                // iOS-specific
                ...(platform === 'ios' && {
                    appleSignIn: platformConfig.appleSignInEnabled !== false
                }),
                // Android-specific
                ...(platform === 'android' && {
                    zoom: platformConfig.zoomEnabled || false
                })
            },

            // Security & Content Protection
            security: {
                preventExamScreenshots: platformConfig.preventExamScreenshots !== undefined ? platformConfig.preventExamScreenshots : true,
                preventPdfScreenshots: platformConfig.preventPdfScreenshots !== undefined ? platformConfig.preventPdfScreenshots : true,
                preventAllScreenshots: platformConfig.preventAllScreenshots || false
            },

            // Universal Feature Flags
            features: {
                aiChat: featureFlags.aiChatEnabled !== false,
                leaderboard: featureFlags.leaderboardEnabled !== false,
                hideLeaderboardNames: featureFlags.hideLeaderboardNames === true,
                examMode: featureFlags.examModeEnabled !== false,
                bookmarks: featureFlags.bookmarksEnabled !== false,
                studentAnalytics: featureFlags.studentAnalyticsEnabled !== false,
                posts: featureFlags.postsEnabled !== false,
                courseReviews: featureFlags.courseReviewsEnabled !== false,
                discussionForum: featureFlags.discussionForumEnabled || false,
                liveClasses: featureFlags.liveClassesEnabled !== false,
                dailyStreaks: featureFlags.dailyStreaksEnabled || false,
                achievementBadges: featureFlags.achievementBadgesEnabled || false,
                referralProgram: featureFlags.referralProgramEnabled || false
            },

            // Social Links
            social: {
                whatsapp: settings.whatsapp_url,
                instagram: settings.instagram_url,
                youtube: settings.youtube_url,
                facebook: settings.facebook_url,
                telegram: settings.telegram_url,
                email: settings.email,
                phone: settings.phone
            }
        };

        return NextResponse.json(response);

    } catch (error) {
        console.error('Error fetching public config:', error);
        return NextResponse.json({
            appName: 'Mahesh IES Academy',
            platform: platform,
            primaryColor: '#10b981',
            secondaryColor: '#3b82f6',
            tertiaryColor: '#f59e0b',
            maintenance: { enabled: false },
            version: { current: '1.0.0', minimum: '1.0.0', forceUpdate: false },
            features: {
                aiChat: true,
                leaderboard: true,
                hideLeaderboardNames: false,
                examMode: true,
                bookmarks: true,
                studentAnalytics: true,
                posts: true,
                courseReviews: true,
                discussionForum: false,
                liveClasses: true
            }
        });
    }
}
