---
name: ai-search-check
description: Check whether ChatGPT, Claude, Perplexity, Google and Bing can reach and read a website, then fix robots.txt, page markup and sitemap problems in the site's code. Use when someone asks why AI answers do not mention their site, whether AI crawlers are blocked, or how to get cited by ChatGPT.
---

# AI search check

Checks one site the way an AI search engine reaches it: robots.txt rules for each AI search and training crawler, whether the homepage is readable text, indexing signals, structured data, llms.txt and the sitemap. Then fix what it finds in this repository.

## 1. Find the site

Use the address the user gave. Otherwise look in the repository for the production URL: `package.json` `homepage`, `site` in `astro.config.*`, `metadataBase` or `siteUrl` in a Next.js app, `CNAME`, `vercel.json`, `netlify.toml`, or the README. Ask the user if you find none or several.

## 2. Run the check

The script is in the `scripts` folder next to this file. It needs Node 22 or later and nothing else.

```sh
node <this-skill-folder>/scripts/ai-search-check.mjs example.com
node <this-skill-folder>/scripts/ai-search-check.mjs example.com --json
```

It only reads public files on that site: the homepage, robots.txt, llms.txt and the sitemap. It identifies itself as KitecraftBot, sends nothing anywhere else and costs nothing. It reads public addresses only, so point it at the deployed site, not localhost. Exit code 0 means no warnings, 1 means at least one warning, 2 means the site could not be read.

If the result says the address redirects, run it again with the final hostname, usually with or without `www.`.

## 3. Read the result

Each finding has a status (`pass`, `warning`, `tip` or `unknown`), what was found and how to fix it. The crawler table lists every crawler with allowed or blocked and the robots.txt rule that decided it.

Two groups of crawlers matter differently:

- **Search crawlers** (OAI-SearchBot, Claude-SearchBot, PerplexityBot, Googlebot and Bingbot) build the indexes AI answers draw from. Blocking these keeps the site out of those answers. Google AI Mode draws on Google's index.
- **ChatGPT-User** is listed with them but works differently: it fetches a page when a person asks ChatGPT to open it, and OpenAI says robots.txt rules may not apply to those requests. Whether ChatGPT search can show the site is decided by OAI-SearchBot.
- **Training crawlers** (GPTBot, ClaudeBot, Google-Extended, CCBot) collect pages for model training. Blocking them is a choice and does not remove the site from AI search. Do not unblock these unless the user asks.

## 4. Fix it in the code

Find where each file comes from before editing it. Common places:

| File            | Where it usually lives                                                                        |
| --------------- | --------------------------------------------------------------------------------------------- |
| robots.txt      | `public/robots.txt`, `static/robots.txt`, `app/robots.ts` (Next.js), a CMS or hosting setting |
| sitemap         | `app/sitemap.ts` (Next.js), `@astrojs/sitemap`, a plugin, `public/sitemap.xml`                |
| homepage markup | the home route or template                                                                    |
| llms.txt        | `public/llms.txt` (use the `llms-txt` skill to write one)                                     |

Rules for the fix:

- Change only the rules that block a crawler the user wants. Keep every other rule.
- A homepage that renders its text only in the browser reads as empty to most crawlers. Say so and point at the component; moving content to server rendering is the user's call.
- If robots.txt is served by a CDN, CMS or host setting rather than a file in this repository, say where to change it instead of creating a second file.
- Show the diff and explain each change in one line.

## 5. Confirm

The live site does not change until the fix is deployed. Say that plainly. After the user deploys, run the check again and report the new result. Never call a problem fixed from the code change alone.

## In a browser

The same check runs without an agent at [kitecraft.ai/tools/ai-visibility-checker](https://kitecraft.ai/tools/ai-visibility-checker).
