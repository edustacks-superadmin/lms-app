import prisma from '@/lib/prisma';

/**
 * Gets institute settings from the request headers (subdomain).
 * For use in API routes.
 * 
 * @param {Request} request - The incoming request
 * @returns {Promise<Object|null>} Institute settings or null
 */
export async function getInstituteFromRequest(request) {
    try {
        // Get host from request URL or headers
        let host = '';
        if (request?.headers) {
            host = request.headers.get('x-forwarded-host') || request.headers.get('host') || '';
        }
        if (!host && request?.url) {
            try {
                const url = new URL(request.url);
                host = url.host || '';
            } catch (e) {
                // Ignore url parse error
            }
        }

        // Remove port if present
        const hostname = host.split(':')[0];
        let currentSlug = "demo";

        if (hostname.includes("localhost") || hostname.includes("127.0.0.1")) {
            if (hostname.endsWith(".localhost")) {
                currentSlug = hostname.split(".")[0];
            } else {
                currentSlug = "demo";
            }
        } else {
            // Handle www prefix
            const cleanHost = hostname.startsWith('www.') ? hostname.slice(4) : hostname;
            const parts = cleanHost.split(".");

            // e.g. "school1.myapp.com" -> parts[0] = "school1"
            // e.g. "maheshiesacademy.edustacks.co.in" -> parts[0] = "maheshiesacademy"
            // e.g. "learn.itstimefortnpsc.com" -> parts[1] = "itstimefortnpsc"
            if (parts.length > 2) {
                if (['learn', 'app', 'lms'].includes(parts[0])) {
                    currentSlug = parts[1];
                } else {
                    currentSlug = parts[0];
                }
            }
        }

        let settings = null;
        if (currentSlug && currentSlug !== "demo") {
            settings = await prisma.institute_settings.findFirst({
                where: {
                    OR: [
                        { slug: currentSlug },
                        { website: { contains: hostname } }
                    ]
                }
            });
        }

        // Fallback to institute ID 10 if slug not found (for local development)
        if (!settings) {
            settings = await prisma.institute_settings.findFirst({
                where: { id: 10 }
            });
        }

        // Fallback to first available institute in DB
        if (!settings) {
            settings = await prisma.institute_settings.findFirst({
                orderBy: { id: 'asc' }
            });
        }

        return settings || null;
    } catch (error) {
        console.error("Error getting institute from request:", error);
        return null;
    }
}

/**
 * Gets institute ID from request, with fallback
 * 
 * @param {Request} request - The incoming request
 * @returns {Promise<number>} Institute ID
 */
export async function getInstituteIdFromRequest(request) {
    const institute = await getInstituteFromRequest(request);
    return institute?.id || 10; // Fallback to 10 for backwards compatibility
}
