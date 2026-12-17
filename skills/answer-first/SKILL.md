---
name: answer-first
description: Rewrite a page or article so search engines and AI answers can quote it, with the answer in the first two sentences, question headings and specific facts in the HTML. Use when someone asks for answer engine optimization (AEO), generative engine optimization (GEO), how to get cited by ChatGPT or Perplexity, or to make a page more quotable.
---

# Answer first

AI answers and featured snippets quote short, self-contained passages that answer a question directly. This skill reworks one page so each question it covers gets that kind of passage, without changing what the page says or inventing anything.

## 1. Pick the page and its questions

Work on one page at a time. Find its source in the repository: a Markdown or MDX file, a page component, or CMS content the user pastes in.

Write down the questions the page should answer, in the words a buyer would type or ask. Start with the page's title and headings. If the user has Search Console data, the queries the page already gets impressions for are the best list. Aim for one main question and three to six supporting ones.

## 2. Check what is there

For each question, find where the page answers it now. Note when:

- the answer is buried after background, a story or a sales pitch;
- the answer depends on the paragraph before it ("as mentioned above", "this", "it");
- the answer is vague where a fact exists: "affordable" instead of the price, "fast" instead of the time;
- the fact lives only in an image, a tab, an accordion that loads later, or client-side JavaScript.

If the `draft-check` skill is installed, run it on the Markdown file too. Its opening and heading checks catch the most common problems.

## 3. Rewrite

Apply these to the page, one section at a time:

1. **Lead with the answer.** The first two sentences of the page answer the main question completely, with the key fact. Context comes after.
2. **One question per section.** Use the question, or a close statement of it, as the heading. The first sentence under it answers it.
3. **Make each answer stand alone.** Name the subject instead of "it" or "this", so a quoted passage still makes sense without the rest of the page.
4. **Use the specific fact.** Prices with currency and period, numbers with units, dates, names of products and versions. Take every fact from the page, the repository or the user. If a fact is missing, ask; never invent one.
5. **Lists and tables for comparisons and steps.** Numbered steps for a process, a table when options differ on the same attributes.
6. **Facts in the HTML.** Text that matters must be in the server-rendered HTML, not only in images or behind clicks.
7. **Keep the voice.** Keep the author's meaning, claims and tone. Cut filler; do not add hype.

Show the changes as before and after for each section, then apply them.

## 4. Add the supporting markup

If the page has a visible FAQ, add FAQPage markup with the `faq-schema` skill, and Article or Product markup with `schema-markup` if those skills are installed. Make sure the page has a clear title tag and meta description that state the main answer.

## 5. Confirm

After deploy, read the live page with JavaScript off, or run `ai-search-check`, to confirm the text is in the HTML. Rankings and citations take weeks to change and depend on much more than one page. Do not promise the user a result; tell them what changed and why.
