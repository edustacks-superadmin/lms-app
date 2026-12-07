import { getSitemapEntries } from "../../lib/server/sitemapPages";

function escapeXml(str) {
    return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

export async function GET() {
    const entries = await getSitemapEntries();

    const urlsXml = entries
        .map((entry) => {
            const lastMod = entry.lastModified
                ? new Date(entry.lastModified).toISOString()
                : null;
            return [
                "  <url>",
                `    <loc>${escapeXml(entry.url)}</loc>`,
                lastMod ? `    <lastmod>${lastMod}</lastmod>` : null,
                entry.changeFrequency
                    ? `    <changefreq>${escapeXml(entry.changeFrequency)}</changefreq>`
                    : null,
                entry.priority != null
                    ? `    <priority>${entry.priority}</priority>`
                    : null,
                "  </url>",
            ]
                .filter(Boolean)
                .join("\n");
        })
        .join("\n");

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>`;

    return new Response(xml, {
        status: 200,
        headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
        },
    });
}
