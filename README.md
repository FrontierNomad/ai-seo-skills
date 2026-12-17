<h1 align="center">AI SEO skills</h1>

<p align="center">
  Free skills that let Claude Code, Codex, Cursor and other coding agents check how search engines and AI answers read your site, then fix it in your code.
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#the-skills">The skills</a> ·
  <a href="#what-leaves-your-machine">Privacy</a> ·
  <a href="LICENSE">MIT license</a>
</p>

---

Most SEO tools hand you a report. These skills hand the report to your agent, which already has your code open. It finds the template that sets the broken canonical, the robots.txt rule that blocks ChatGPT, the sitemap generator writing bad dates, and fixes them where they live.

- **Real checks, not prompts.** Each check runs a bundled script against your live site and returns exact findings, so the agent works from facts.
- **Nothing to sign up for.** No account and no API key, except `ai-mentions`, which uses your own OpenAI or Perplexity key.
- **Works in any agent that reads skills.** Claude Code, Codex, Cursor, Cline, Amp and more.

## Install

In the repository of the site you want to improve, with Node.js 22 or later:

```bash
npx skills add FrontierNomad/ai-seo-skills
```

Then ask your agent in plain words:

```text
Can ChatGPT and Perplexity read our site? Fix what you find.
```

<details>
<summary>Other ways to install</summary>

As a Claude Code plugin:

```text
/plugin marketplace add FrontierNomad/ai-seo-skills
/plugin install ai-seo-skills@frontiernomad
```

Without installing: clone this repository and tell your agent to follow `/path/to/ai-seo-skills/skills/<skill>/SKILL.md`. Keep each skill folder and its `scripts` folder together.

</details>

## The skills

### Find out what is wrong

| Skill                                              | Ask your agent                                | What it does                                                                                                                                                         |
| -------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ai-search-check](skills/ai-search-check/SKILL.md) | "Can ChatGPT and Perplexity read our site?"   | Checks robots.txt for every AI search and training crawler, Googlebot and Bingbot, plus homepage text, indexing signals, structured data, llms.txt and the sitemap.  |
| [seo-audit](skills/seo-audit/SKILL.md)             | "Run an SEO audit and fix what you can."      | Crawls a sample of the site and finds broken links, missing or duplicate titles, bad canonicals, stray noindex tags and thin pages.                                  |
| [ai-mentions](skills/ai-mentions/SKILL.md)         | "Does ChatGPT recommend us for our category?" | Asks an AI model with web search the questions your buyers ask, using your own API key. Shows whether you are named, who is named instead and which sites get cited. |
| [sitemap-check](skills/sitemap-check/SKILL.md)     | "Why are pages missing from Google?"          | Reads your sitemaps and robots.txt with Google's limits, checks every entry and loads a sample of pages.                                                             |
| [schema-markup](skills/schema-markup/SKILL.md)     | "Is our structured data valid?"               | Checks every JSON-LD block on a page against the properties Google documents, and writes missing markup from facts on the page.                                      |

### Fix and improve

| Skill                                            | Ask your agent                                  | What it does                                                                                                      |
| ------------------------------------------------ | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| [answer-first](skills/answer-first/SKILL.md)     | "Make this page easy for AI answers to quote."  | Reworks a page so each question gets a direct, self-contained answer with the specific facts, in the server HTML. |
| [llms-txt](skills/llms-txt/SKILL.md)             | "Write an llms.txt for this site."              | Checks an llms.txt line by line, or drafts one from your sitemap.                                                 |
| [faq-schema](skills/faq-schema/SKILL.md)         | "Add FAQ schema to the pricing page."           | Builds FAQPage JSON-LD from the questions already on the page.                                                    |
| [internal-links](skills/internal-links/SKILL.md) | "Which of our posts should link to each other?" | Reads your Markdown and MDX content, finds orphan pages and broken links, and suggests links with anchor text.    |
| [draft-check](skills/draft-check/SKILL.md)       | "Check this post before we publish."            | Flags stock AI phrases, template headings, slow openings, heading problems and broken links in a Markdown draft.  |

### Ship

| Skill                                | Ask your agent                                | What it does                                                                              |
| ------------------------------------ | --------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [indexnow](skills/indexnow/SKILL.md) | "Tell Bing about the pages we just deployed." | Sets up an IndexNow key and submits new and changed pages after each deploy. Works in CI. |

### Connect

| Skill                                  | Ask your agent               | What it does                                                                                                                                       |
| -------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| [kitecraft](skills/kitecraft/SKILL.md) | "What should we write next?" | Connects your agent to a [Kitecraft](https://kitecraft.ai) account for a content plan, researched briefs and rankings. Optional, needs an account. |

## What leaves your machine

The scripts run locally with Node. The site checks read public pages and files on the site you name and identify themselves as KitecraftBot. They send nothing anywhere else. `faq-schema`, `draft-check` and `internal-links` make no network requests. `indexnow submit` sends your page addresses to api.indexnow.org, which is the point of it. `ai-mentions` sends your questions to OpenAI or Perplexity with your key, after showing you the plan and cost. Your agent provider handles your conversation and code under its own terms.

## Exit codes

Every script prints a short readable report, or the full result with `--json`.

| Code | Meaning                                  |
| ---- | ---------------------------------------- |
| 0    | Nothing that needs fixing                |
| 1    | At least one problem to fix              |
| 2    | Bad input, or the site could not be read |

Use them to stop a CI job before a broken sitemap, llms.txt or schema ships.

## Want this on autopilot?

These skills fix how search engines and AI tools read your site. They work on their own, with no account. Getting named in AI answers also takes pages that answer what your buyers ask, every week.

[Kitecraft](https://kitecraft.ai) does that part: it tracks the questions buyers ask ChatGPT and Google AI Mode, shows who gets named instead of you, then plans, researches and writes the articles to close the gap. Write them in your own agent with the `kitecraft` skill, or let Kitecraft write and publish them.

## Contributing

Issues and pull requests are welcome. Each skill is a folder with a `SKILL.md` and, where it needs one, a bundled script in `scripts/`. Keep findings factual and checkable, and never have a skill invent facts about a business.

## License

MIT, from [Frontier Nomad](https://github.com/FrontierNomad).
