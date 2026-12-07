import { headers } from "next/headers";
import { supabaseAdmin } from "../supabase";
import { fetchInstituteServer } from "./institute";
import { buildEntitySlug } from "../questionSeo";

export async function getSitemapEntries() {
    const institute = await fetchInstituteServer();
    const headersList = await headers();
    const host = headersList.get("host");
    const protocol = process.env.NODE_ENV === "development" ? "http" : "https";
    const baseUrl = `${protocol}://${host}`;

    if (!institute) {
        return [];
    }

    // Fetch public posts, subjects (topic hubs), and active store products in parallel
    const [postsRes, subjectsRes, productsRes] = await Promise.all([
        supabaseAdmin
            .from("posts")
            .select("id, slug, publication_date, created_at")
            .eq("access_control", "Public")
            .eq("institute_id", institute.id)
            .lte("publication_date", new Date().toISOString())
            .eq("is_deleted", false),
        supabaseAdmin
            .from("subjects")
            .select("id, name, created_at")
            .eq("institute_id", institute.id)
            .order("id", { ascending: true }),
        supabaseAdmin
            .from("products")
            .select("id, slug, updated_at, created_at")
            .eq("institute_id", institute.id)
            .eq("is_active", true)
            .order("id", { ascending: true }),
    ]);

    const postEntries = (postsRes.data || []).map((post) => ({
        url: `${baseUrl}/posts/${post.slug || post.id}`,
        lastModified: post.publication_date || post.created_at,
        changeFrequency: "weekly",
        priority: 0.7,
    }));

    const subjectEntries = (subjectsRes.data || []).map((subj) => ({
        url: `${baseUrl}/questions-bank/${buildEntitySlug(subj.name, subj.id)}`,
        lastModified: subj.created_at || new Date(),
        changeFrequency: "daily",
        priority: 0.9,
    }));

    const productEntries = (productsRes.data || []).map((product) => ({
        url: `${baseUrl}/store/product/${product.slug || product.id}`,
        lastModified: product.updated_at || product.created_at || new Date(),
        changeFrequency: "weekly",
        priority: 0.85,
    }));

    return [
        {
            url: baseUrl,
            lastModified: new Date(),
            changeFrequency: "daily",
            priority: 1,
        },
        {
            url: `${baseUrl}/store`,
            lastModified: new Date(),
            changeFrequency: "daily",
            priority: 0.9,
        },
        {
            url: `${baseUrl}/posts`,
            lastModified: new Date(),
            changeFrequency: "daily",
            priority: 0.8,
        },
        {
            url: `${baseUrl}/login`,
            lastModified: new Date(),
            changeFrequency: "monthly",
            priority: 0.8,
        },
        {
            url: `${baseUrl}/student/signup`,
            lastModified: new Date(),
            changeFrequency: "monthly",
            priority: 0.8,
        },
        {
            url: `${baseUrl}/contact-us`,
            lastModified: new Date(),
            changeFrequency: "monthly",
            priority: 0.7,
        },
        {
            url: `${baseUrl}/achievers`,
            lastModified: new Date(),
            changeFrequency: "weekly",
            priority: 0.8,
        },
        {
            url: `${baseUrl}/results`,
            lastModified: new Date(),
            changeFrequency: "daily",
            priority: 0.8,
        },
        {
            url: `${baseUrl}/questions-bank`,
            lastModified: new Date(),
            changeFrequency: "daily",
            priority: 0.9,
        },
        ...subjectEntries,
        ...productEntries,
        ...postEntries,
    ];
}
