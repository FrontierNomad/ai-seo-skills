---
name: faq-schema
description: Turn the questions and answers on a page into FAQPage JSON-LD structured data and add it to that page's code. Use when someone asks for FAQ schema, FAQ structured data, FAQPage markup or JSON-LD for an FAQ section.
---

# FAQ schema

Builds valid FAQPage JSON-LD from a page's questions and answers and adds it to the page in this repository.

## 1. Collect the questions from the page

Find the page's FAQ in the code: a component, a Markdown section, a CMS field or a data file. Use the exact questions and answers a reader sees on that page. Structured data must match the visible text; never add questions that are not on the page, and never write new answers for the markup.

If the page has no FAQ yet, say so. Writing one is a content decision for the user, not part of this skill.

## 2. Generate the markup

Write the pairs to a temporary file, one `Q:` line then one or more `A:` lines each:

```text
Q: How long does shipping take?
A: Orders ship in 2 business days.
Q: Can I return an item?
A: Yes, within 30 days.
```

Run the script from the `scripts` folder next to this file (Node 22 or later, no network):

```sh
node <this-skill-folder>/scripts/faq-schema.mjs faq.txt
node <this-skill-folder>/scripts/faq-schema.mjs faq.txt --json
cat faq.txt | node <this-skill-folder>/scripts/faq-schema.mjs
```

It prints a `<script type="application/ld+json">` block, or the raw JSON with `--json`, plus tips for long answers or HTML in answers. It takes up to 30 pairs. Exit code 0 means generated, 2 means the input needs fixing; the message says which line.

## 3. Add it to the page

Put the markup where the page's HTML is built, so it is in the server response:

- **Next.js App Router**: render `<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />` in the page component, with `data` from the `--json` output. The replace stops a `<` in an answer from closing the script tag early. If the FAQ already lives in a data array, build the object from that array so the markup and the visible text cannot drift.
- **Astro, Hugo, Jekyll, plain HTML**: paste the script block into the page template or layout for that page.
- **WordPress, Webflow, Shopify**: the page's custom code field, or the SEO plugin's schema setting.

Add it only to the page that shows the FAQ, once. If the page already has FAQPage markup, replace it rather than adding a second block. Show the diff.

## 4. Confirm

After deploy, test the live URL in Google's Rich Results Test or the Schema Markup Validator. Google stopped showing FAQ rich results in May 2026, so do not promise a visual change in Google results. The markup still labels each answer for other search engines and AI systems that read structured data.

## In a browser

The same generator runs without an agent at [kitecraft.ai/tools/faq-schema-generator](https://kitecraft.ai/tools/faq-schema-generator).
