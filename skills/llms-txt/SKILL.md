---
name: llms-txt
description: Check a website's llms.txt against the llms.txt format, or draft a new one from the site's sitemap, and add it to the site's code. Use when someone asks to create, validate, fix or generate an llms.txt or llms-full.txt file.
---

# llms.txt

llms.txt is a Markdown file at the root of a site that gives AI tools a short guide to the site and links to its key pages. It is optional. This skill checks an existing one line by line, or drafts one from the sitemap for you to edit, then puts it in the repository.

## 1. Find the site

Use the address the user gave. Otherwise read the production URL from the repository (`package.json` `homepage`, `site` in `astro.config.*`, `metadataBase` in Next.js, `CNAME`, the README). Ask if unsure.

## 2. Check or draft

The script is in the `scripts` folder next to this file. Node 22 or later, nothing to install.

```sh
# Check the live llms.txt
node <this-skill-folder>/scripts/llms-txt.mjs check example.com

# Draft one from the homepage and sitemap
node <this-skill-folder>/scripts/llms-txt.mjs generate example.com --out llms.draft.txt
```

Add `--json` for the full result. The script reads only public files on that site, identifies itself as KitecraftBot and sends nothing elsewhere. Exit code 0 means no errors, 1 means errors found, 2 means the site could not be read.

If the result says the address redirects, run it again with the final hostname, usually with or without `www.`.

## 3. Read a check

Every finding names a line and a severity:

- **error**: the format is broken there, for example a list item that is not a Markdown link, a relative link, a missing `# Title` or a section with no links. Fix these.
- **warning**: it parses but something is off, for example a missing colon before a link's note or a file over 100 KB.
- **note**: worth knowing, for example a link to another site. Usually no change needed.

The expected shape:

```markdown
# Site name

> One sentence on what the business does and for whom.

Optional paragraphs with context an AI tool needs.

## Section

- [Page title](https://example.com/page): what the page covers
```

## 4. Write it into the repository

Find where static root files are served: `public/` for Next.js, Vite and Astro, `static/` for SvelteKit and Hugo, the theme or a plugin for WordPress. If there is a route that generates `/llms.txt`, edit that instead of adding a file.

Write the draft to a separate file, as above. If the site already has an llms.txt, keep it and merge what the draft adds; never replace a hand-written file without showing the diff.

When drafting from `generate`:

- The draft lists pages from the sitemap with their titles. Replace the summary line with one plain sentence on what the business sells and to whom, taken from the site itself, not invented.
- Group links under a few `##` sections that match how a buyer thinks (product, pricing, docs, guides). Keep the best 10 to 30 pages; drop tag, search and legal pages unless they matter.
- Give each link a short note after a colon.
- Never invent a page. Every link must be a real URL from the sitemap or the site.

Run `check` on the new file once it is deployed. Before deploy, you can paste the file into the browser checker at [kitecraft.ai/tools/llms-txt-checker](https://kitecraft.ai/tools/llms-txt-checker).

## What it does and does not do

An llms.txt is a guide, not a ranking switch. It is cheap to add and keep current, but do not promise the user traffic or citations from it. In a December 2026 study of the top 10,000 sites, 15.4% of live sites had one and 41.2% of those passed this check with zero errors ([study](https://kitecraft.ai/blog/llms-txt-study)).
