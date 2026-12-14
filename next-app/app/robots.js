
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
                "/admin/",
                "/api/",
                "/student/",
                "/batches/",
                "/batches",
                "/members/",
                "/settings/",
                "/exams/",
                "/questions/",
                "/courses/",
                "/checkout",
                "/cart",
                "/delete-account",
            ],
        },
        sitemap: [
            `${baseUrl}/sitemap-pages.xml`,
            `${baseUrl}/question-answer-sitemap.xml`,
        ],
    };
}
