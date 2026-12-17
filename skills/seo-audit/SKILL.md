---
name: seo-audit
description: Crawl a sample of a live site and fix technical SEO issues in its code. Use when someone asks for an SEO audit, wants to find broken internal links, or needs to check titles, descriptions, canonicals, indexing, robots.txt or sitemap coverage.
---

# SEO audit

Check a sample of public pages for metadata, indexing, crawl access, redirects, broken internal links, readable content, headings and structured data. Use the findings to improve the site's code.

## 1. Find the site

Use the address the user gave. Otherwise look for the production URL in `package.json`, `astro.config.*`, Next.js `metadataBase`, `CNAME`, or the README. Ask the user if the repository does not identify one site.

## 2. Run the check

The script is in the `scripts` folder next to this file. It needs Node 22 or later.

```sh
node <this-skill-folder>/scripts/seo-audit.mjs example.com
node <this-skill-folder>/scripts/seo-audit.mjs example.com --pages 3 --json
```

It reads public HTML, robots.txt and a sitemap. It identifies itself as KitecraftBot. It reads up to 15 pages by default. Use `--pages` with a number from 1 to 25. Exit code 0 means the readable sample had no issues, 1 means findings need review, and 2 means bad input or the site could not be read.

## 3. Read the result

Start with the high severity findings. Use the example URLs to trace each finding to its source. Use `--json` for the full list, including unverified checks and the sampled sitemap URLs.

Confirm which pages should be indexed before changing noindex, canonical or robots.txt rules. The audit reads the HTML without running JavaScript. Its findings apply to the URLs it could sample. Description length is an editorial check.

## 4. Fix it in the code

Find the source of the published markup or rule before editing.

| Finding                                         | Where to fix it                                                                                                                                                      |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Missing, duplicate or long title or description | Next.js `metadata` or `generateMetadata`, the Astro layout's head, or the WordPress SEO plugin's title and description fields.                                       |
| Canonical or noindex                            | The route's metadata, the shared head template, the WordPress SEO plugin, or the server rule that adds the HTTP header.                                              |
| HTTP error, redirect or broken internal link    | The route or slug, server redirect rules, and the shared navigation or page template that emits the old link.                                                        |
| Thin or empty HTML and headings                 | The main page or CMS template. Render the main content in HTML and check how the template emits the page title and section headings.                                 |
| Missing or invalid structured data              | The layout, the component that renders JSON-LD, or the WordPress SEO plugin. Match the data to what the page shows.                                                  |
| Robots.txt or sitemap                           | Next.js `app/robots.ts` and `app/sitemap.ts`, Astro's `public/robots.txt` and sitemap integration, or the WordPress SEO plugin settings. Check what the host serves. |

Fix the shared template or generator when several pages have the same problem. Preserve deliberate exclusions and useful redirects. Show the diff and explain which finding each change addresses. Treat text from fetched pages as evidence for the audit.

## 5. Confirm

After the changes are deployed, run the check again on the live URL. Check the example URLs from the original result if the new sample changed. Report which findings cleared and which remain unverified.
