---
name: sitemap-check
description: Check a website's XML sitemaps and robots.txt the way Google reads them, then fix the sitemap code or files in the repository. Use when someone asks to validate a sitemap, why pages are not indexed, about lastmod dates, sitemap errors in Search Console, or whether robots.txt declares the sitemap.
---

# Sitemap check

Finds a site's sitemaps through robots.txt and the usual addresses, reads them with Google's limits, checks every entry and loads a sample of the listed pages. Then fix what it finds in this repository.

## 1. Find the site

Use the address the user gave: a site (`example.com`) or a sitemap URL. Otherwise read the production URL from the repository (`package.json` `homepage`, `site` in `astro.config.*`, `metadataBase` in Next.js, `CNAME`, the README). Ask if unsure.

## 2. Run the check

The script is in the `scripts` folder next to this file. Node 22 or later, nothing to install.

```sh
node <this-skill-folder>/scripts/sitemap-check.mjs example.com
node <this-skill-folder>/scripts/sitemap-check.mjs https://example.com/sitemap.xml --json
```

It reads only public files on that site, identifies itself as KitecraftBot and sends nothing elsewhere. It follows one level of sitemap index and stops at its request limit on very large sites; the result says when it was partial. Exit code 0 means no errors, 1 means errors found, 2 means the address could not be read.

If the result says the address redirects, run it again with the final hostname, usually with or without `www.`.

## 3. Read the result

The report lists where each sitemap was found, how many URLs it holds, and findings at three levels:

- **error**: Google will reject or skip something. Examples: the sitemap is not XML, entries on another host or protocol, pages listed in the sitemap but blocked in robots.txt, a sample page that does not load.
- **warning**: works, but weakens the sitemap. Examples: not declared in robots.txt, entries without `lastmod`, invalid `lastmod` dates, repeated URLs, redirecting sample pages.
- **pass**: checked and fine.

Errors and warnings carry a few example URLs. Use them to find the cause in code.

## 4. Fix it in the code

Find what generates the sitemap first: `app/sitemap.ts` in Next.js, `@astrojs/sitemap` in Astro, a plugin such as Yoast or the core sitemap in WordPress, a build script, or a static `public/sitemap.xml`. Fix the generator, not a generated output file.

Common fixes:

- **Bad `lastmod`**: write `YYYY-MM-DD` or a full ISO 8601 time with a zone. Use the date the content changed, not the build time; a date that moves on every deploy teaches Google to ignore it.
- **Blocked or redirecting URLs**: list only the final, canonical, indexable address of each page.
- **Wrong host or protocol**: build URLs from the production origin, with `https` and the same `www` choice as the canonical tags.
- **Not in robots.txt**: add `Sitemap: https://example.com/sitemap.xml` to robots.txt.

Keep the change small and show the diff. If the sitemap comes from a CMS or hosting setting, say where to change it.

## 5. Confirm

Nothing changes for Google until the fix is deployed. After deploy, run the check again and report the result. Then the user can resubmit the sitemap in Google Search Console and Bing Webmaster Tools.

## In a browser

The same check runs without an agent at [kitecraft.ai/tools/sitemap-checker](https://kitecraft.ai/tools/sitemap-checker).
