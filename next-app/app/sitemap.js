import { getSitemapEntries } from "../lib/server/sitemapPages";

export const dynamic = 'force-dynamic';

export default async function sitemap() {
    return getSitemapEntries();
}
