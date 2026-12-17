---
name: schema-markup
description: Check a page for broken JSON-LD, missing structured data fields, and relative URLs. Use when someone asks to fix schema markup, add product or article schema, or find out why their page fails a rich results test.
---

# Schema markup

Check the structured data in one deployed page. Fix existing markup or generate markup from facts already visible on the page.

## 1. Find the site

Use the exact page URL the user gave. Otherwise find the production domain in the repository and match the route to the page the user wants checked. Ask for the URL if the page is unclear.

## 2. Run the check

The script needs Node 22 or later.

```sh
node <this-skill-folder>/scripts/schema-markup.mjs check https://example.com/products/widget
node <this-skill-folder>/scripts/schema-markup.mjs check https://example.com/products/widget --json
```

It reads the public page as KitecraftBot. It checks the HTML served by the site, before browser JavaScript runs. It reports whether it detected Microdata or RDFa attributes. The property checks cover JSON-LD.

## 3. Read the result

The report lists the JSON-LD types and points to each problem by block and property. Fix parse errors and missing required properties first. Review warnings about recommended fields, relative URLs and names or headlines that differ from the page title. A warning that a software app has no rating means Google will not show its software rich result. Leave it unless real ratings or reviews already appear on the page.

Exit code 0 means no errors were found. Exit code 1 means a JSON-LD block could not be parsed or a required field was missing. Exit code 2 means bad input or the page could not be read. Google has retired HowTo and FAQ rich results.

## 4. Fix it in the code

1. Find the page template, SEO component or CMS setting that emits the markup. Edit it there.
2. To add markup, choose the schema type that describes the page. Read the facts from the page and repository. Never invent prices, ratings, reviews or addresses.
3. Build the JSON-LD from those facts. Use absolute URLs for pages and images. Keep names, claims and prices in sync with the visible page. Marking up reviews that users cannot see on the page violates [Google's structured data guidelines](https://developers.google.com/search/docs/appearance/structured-data/sd-policies).
4. Add the JSON-LD to the page template. In Next.js, render the object as a script tag and escape `<` in the serialized string.

```tsx
<script
  type="application/ld+json"
  dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
/>
```

## 5. Confirm

After deploy, run the check again on the deployed URL and report the result. Use [Google's Rich Results Test](https://search.google.com/test/rich-results) for supported Google features and the [Schema Markup Validator](https://validator.schema.org/) to check Schema.org markup.
