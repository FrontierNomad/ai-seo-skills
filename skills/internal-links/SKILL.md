---
name: internal-links
description: Find orphan pages, broken internal links and places to link related Markdown or MDX pages. Use when someone asks to improve internal linking, find pages nothing links to, or fix broken links in their blog or docs.
---

# Internal links

Check links in the repository's Markdown and MDX content. Use the results to connect related pages and fix missing targets.

## 1. Find the site

Find the production origin and the directory containing the published content. Use the address the user gave or check the repository's site config or README. Check which URL prefix serves the directory, such as `/blog` or `/docs`.

The script reads top-level `title` and `slug` fields as single-line strings. A slug starting with `/` sets the full path. Other slugs go under the route prefix. Without a slug, `guides/setup.mdx` maps to `/blog/guides/setup` under `/blog`, and an `index` file maps to its directory route. Confirm the mapping if the site uses custom routes.

## 2. Run the check

The script is in the `scripts` folder next to this file. It needs Node 22 or later and nothing else.

```sh
node <this-skill-folder>/scripts/internal-links.mjs content/posts --site https://example.com --route-prefix /blog
node <this-skill-folder>/scripts/internal-links.mjs content/posts --site https://example.com --route-prefix /blog --json
```

Omit `--route-prefix` if the directory maps to `/`. The script reads local files and makes no network requests or edits. Exit code 0 means no orphans or broken links, 1 means at least one was found, and 2 means bad input or unreadable content.

## 3. Read the result

An orphan has no links from other scanned pages. The report also lists pages that link to no other pages in the set, broken links, and suggested links with the source file, line, target, anchor and sentence. A link counts as broken when it points under the route prefix, or into a folder of scanned pages, and no scanned page has that path. Other internal links, such as pricing or sign-up pages, are listed as not checked.

The report covers the content directory. A target outside it may still exist. The script reads Markdown and literal HTML anchors without running MDX components. It checks up to 300 distinct internal link targets per file. Link paths are compared without query strings or fragments. File names in the report are relative to the content directory.

## 4. Fix it in the code

Fix broken links first. Confirm the correct route before changing a link or removing it.

Review the suggestions with the user. Add at most three to five links per page, and only where they help the reader. Use descriptive anchors. Never use "click here". Adjust the sentence if needed so the link fits naturally. Show the diff and rerun the check.

## 5. Confirm

After the user deploys, rerun the script on the deployed revision's content. Open the changed links on the live site to confirm they resolve.
