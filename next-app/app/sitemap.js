import { getSitemapEntries } from "../lib/server/sitemapPages";

export default async function sitemap() {
    return getSitemapEntries();
}
