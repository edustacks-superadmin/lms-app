export const DESKTOP_APP_DOWNLOAD_URL =
    process.env.NEXT_PUBLIC_DESKTOP_APP_URL ||
    'https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/downloads/Mahesh-IES-Academy-Setup-1.0.0.exe';

export const DESKTOP_MAC_DOWNLOAD_URL =
    process.env.NEXT_PUBLIC_DESKTOP_MAC_URL ||
    'https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/downloads/Mahesh-IES-Academy-1.0.0-universal.dmg';

/**
 * Determines whether the current browser context is the Electron Desktop App.
 */
export function isDesktopClient() {
    if (typeof window === 'undefined') return false;
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    return Boolean(window.desktopApp?.isDesktop) || ua.includes('MaheshIESDesktopApp');
}

/**
 * Checks whether a course's `platform_availability` allows access on the current client
 * (Desktop App vs. Web Browser).
 */
export function isCourseAccessibleOnClient(platformAvailability) {
    const availability =
        platformAvailability && typeof platformAvailability === 'object'
            ? platformAvailability
            : { web: true, mobile: true, desktop: true };

    if (isDesktopClient()) {
        return availability.desktop !== false;
    }
    return availability.web !== false;
}
