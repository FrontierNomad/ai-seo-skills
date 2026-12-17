---
name: draft-check
description: Check a Markdown blog post or article draft for stock AI phrases, hype words, template headings, weak openings, heading problems, dashes and broken links before it is published. Use when someone asks to check, lint, proofread or tighten a draft, or to remove AI-sounding phrasing from an article.
---

# Draft check

Runs fixed, repeatable checks on a Markdown draft and points at the lines worth a second look. It never rewrites text by itself. Use it before publishing, and again after each edit.

## 1. Run it

The script is in the `scripts` folder next to this file. Node 22 or later, no network, nothing to install.

```sh
node <this-skill-folder>/scripts/draft-check.mjs content/blog/my-post.md
node <this-skill-folder>/scripts/draft-check.mjs content/blog/my-post.md --json
node <this-skill-folder>/scripts/draft-check.mjs my-post.md --site example.com
```

`--site` lists the links that point at the user's own site so you can confirm each page exists in the repository. The site is never fetched. Exit code 0 means nothing marked fix, 1 means at least one finding to fix, 2 means the file could not be read.

## 2. What it flags

- Stock phrases, hype words, chatbot phrases and stacked transitions, such as "in today's fast-paced world", "leverage", "let's dive in", "Moreover,".
- Empty "not just X, it's Y" contrasts.
- Template headings such as "Conclusion" or "Key takeaways".
- A missing title, more than one top level heading, a title outside 30 to 60 characters, skipped heading levels, no question heading.
- An introduction over 120 words, or an opening 40 words that do not answer the title.
- Dashes used as punctuation in prose.
- Malformed links and "in this guide" links to headings that do not exist.
- Comparison items missing a verdict, best for or trade-off line.

Code blocks, blockquotes and quoted passages are not checked for wording.

## 3. Act on the findings

Each finding is `fix` (a clear problem) or `consider` (often fine in context). For each one:

- Fix every `fix` finding.
- For `consider`, change it only if the sentence gets clearer. Say plainly and specifically what the stock phrase was gesturing at, or cut it. Do not swap one stock phrase for a synonym.
- Keep the author's meaning, facts, numbers and quotes. Never add a claim, statistic or source to make a passage sound stronger.
- Show each change as a short before and after, then run the check again until no `fix` finding is left.

## 4. What it is not

It is not an AI detector and not a quality score. A clean result says nothing about who wrote the text or whether it is accurate. Checking facts against sources is a separate job.

## In a browser

The same check runs without an agent at [kitecraft.ai/tools/draft-check](https://kitecraft.ai/tools/draft-check).
