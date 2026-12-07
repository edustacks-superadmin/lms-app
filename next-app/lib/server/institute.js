import { headers } from "next/headers";
import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "../../lib/supabase";

/**
 * Fetches the institute settings based on the hostname from the request headers.
 * This is a server-side only function.
 */
export async function fetchInstituteServer() {
    const headersList = await headers();
    const host = headersList.get("host") || "";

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

    try {
        const { data } = await supabaseAdmin
            .from("institute_settings")
            .select("*")
            .or(`slug.eq.${currentSlug},website.ilike.%${hostname}%`)
            .maybeSingle();

        return data || null;
    } catch (error) {
        console.error("Error fetching institute server-side:", error);
        return null;
    }
}

/**
 * Cached default institute lookup without headers(), safe for ISR static routes.
 */
export const getDefaultInstituteServer = unstable_cache(
    async (instituteId = Number(process.env.NEXT_PUBLIC_DEFAULT_INSTITUTE_ID || 10)) => {
        try {
            const { data } = await supabaseAdmin
                .from("institute_settings")
                .select("*")
                .eq("id", instituteId)
                .maybeSingle();
            return data || null;
        } catch (error) {
            console.error("Error fetching default institute:", error);
            return null;
        }
    },
    ["default-institute-settings"],
    { revalidate: 86400 }
);

export function getSiteBaseUrl(institute) {
    if (process.env.NEXT_PUBLIC_SITE_URL) {
        return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
    }
    const rawSite = institute?.website || "maheshiesacademy.edustacks.co.in";
    if (/^https?:\/\//i.test(rawSite)) {
        return rawSite.replace(/\/+$/, "");
    }
    return `https://${rawSite.replace(/\/+$/, "")}`;
}
