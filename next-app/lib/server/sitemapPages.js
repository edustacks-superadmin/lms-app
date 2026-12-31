import { headers } from "next/headers";
import { supabaseAdmin } from "../supabase";
import prisma from "../prisma";
import { fetchInstituteServer } from "./institute";
import { buildEntitySlug } from "../questionSeo";

export async function getSitemapEntries() {
    const institute = await fetchInstituteServer();
    const headersList = await headers();
    const host = headersList.get("host") || "maheshiesacademy.edustacks.co.in";
    const protocol = process.env.NODE_ENV === "development" ? "http" : "https";
    const baseUrl = `${protocol}://${host}`;

    if (!institute) {
        return [];
    }

    // Fetch public posts, subjects (topic hubs), active store products, current affairs dates, and question counts in parallel
    const [postsRes, subjectsRes, productsRes, caRes, groupedCounts] = await Promise.all([
        supabaseAdmin
            .from("posts")
            .select("id, slug, publication_date, created_at")
            .eq("access_control", "Public")
            .eq("institute_id", institute.id)
            .lte("publication_date", new Date().toISOString())
            .eq("is_deleted", false),
        supabaseAdmin
            .from("subjects")
            .select("id, name, parent_id, created_at")
            .eq("institute_id", institute.id)
            .order("id", { ascending: true })
            .range(0, 4999),
        supabaseAdmin
            .from("products")
            .select("id, slug, updated_at, created_at")
            .eq("institute_id", institute.id)
            .eq("is_active", true)
            .order("id", { ascending: true }),
        supabaseAdmin
            .from("daily_scheduled_content")
            .select("publish_date, updated_at")
            .eq("institute_id", institute.id)
            .eq("type", "current_affairs")
            .order("publish_date", { ascending: false })
            .limit(60),
        prisma.questions
            .groupBy({
                by: ["subject_id"],
                where: { institute_id: Number(institute.id), subject_id: { not: null } },
                _count: { id: true },
            })
            .catch(() => []),
    ]);

    const directCountById = new Map();
    groupedCounts.forEach((g) => {
        if (g.subject_id != null) {
            directCountById.set(Number(g.subject_id), Number(g._count?.id || 0));
        }
    });

    const allSubjects = subjectsRes.data || [];
    const childrenByParent = new Map();
    allSubjects.forEach((s) => {
        if (s.parent_id != null) {
            if (!childrenByParent.has(s.parent_id)) childrenByParent.set(s.parent_id, []);
            childrenByParent.get(s.parent_id).push(s.id);
        }
    });

    const subtreeMemo = new Map();
    const getSubtreeCount = (id, visiting = new Set()) => {
        if (subtreeMemo.has(id)) return subtreeMemo.get(id);
        if (visiting.has(id)) return 0;
        visiting.add(id);
        let total = directCountById.get(id) || 0;
        for (const childId of childrenByParent.get(id) || []) {
            total += getSubtreeCount(childId, visiting);
        }
        visiting.delete(id);
        subtreeMemo.set(id, total);
        return total;
    };

    const postEntries = (postsRes.data || []).map((post) => ({
        url: `${baseUrl}/posts/${post.slug || post.id}`,
        lastModified: post.publication_date || post.created_at,
        changeFrequency: "weekly",
        priority: 0.7,
    }));

    const subjectEntries = allSubjects
        .filter((subj) => getSubtreeCount(subj.id) > 0)
        .map((subj) => ({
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
        {
            url: `${baseUrl}/current-affairs`,
            lastModified: new Date(),
            changeFrequency: "daily",
            priority: 0.9,
        },
        {
            url: `${baseUrl}/free-study-material`,
            lastModified: new Date(),
            changeFrequency: "weekly",
            priority: 0.9,
        },
        ...(caRes.data || []).map((row) => ({
            url: `${baseUrl}/current-affairs/daily/${row.publish_date}`,
            lastModified: row.updated_at || new Date(`${row.publish_date}T00:00:00Z`),
            changeFrequency: "daily",
            priority: 0.85,
        })),
        ...subjectEntries,
        ...productEntries,
        ...postEntries,
    ];
}
