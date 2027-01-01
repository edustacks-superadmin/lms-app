
import { headers } from "next/headers";

export default async function robots() {
    const headersList = await headers();
    const host = headersList.get("host") || "maheshiesacademy.edustacks.co.in";
    const protocol = process.env.NODE_ENV === "development" ? "http" : "https";
    const baseUrl = `${protocol}://${host}`;

    return {
        rules: {
            userAgent: "*",
            allow: "/",
            disallow: [
                "/admin",
                "/admin/",
                "/api",
                "/api/",
                "/student",
                "/student/",
                "/batches",
                "/batches/",
                "/members",
                "/members/",
                "/settings",
                "/settings/",
                "/exams",
                "/exams/",
                "/questions",
                "/questions/",
                "/courses",
                "/courses/",
                "/checkout",
                "/cart",
                "/delete-account",
                "/store?*search=",
            ],
        },
        sitemap: [
            `${baseUrl}/sitemap-pages.xml`,
            `${baseUrl}/question-answer-sitemap.xml`,
        ],
    };
}
