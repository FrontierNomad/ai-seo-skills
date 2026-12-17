---
name: ai-mentions
description: Ask OpenAI or Perplexity with web search what buyers ask. See whether the answer names your brand, which other brands it names, and which sites it cites. Use when someone asks "Does ChatGPT recommend us?" or "Who does Perplexity recommend instead?"
---

# AI mentions

Take one sample of AI answers to buyer questions. API answers with web search approximate the answers in the ChatGPT or Perplexity apps. The apps can give different answers, and results vary between runs.

## 1. Find the site

Use the brand and domain the user gives. Otherwise look for the production URL and brand in the README, app metadata, or `package.json`. Ask if several sites could fit.

Help the user write 10 questions they would hear from real buyers. Use the buyers' words and leave out the user's brand and domain. Include questions about choosing a product, price, or a specific constraint the buyer cares about. Save one question per line in a text file.

## 2. Run the check

The script needs Node 22 or later. Start with a free plan.

```sh
node <this-skill-folder>/scripts/ai-mentions.mjs plan --brand "Acme" --domain acme.com --questions questions.txt --engine openai
```

Show the user the exact questions, engine, model, and estimated cost. Get their explicit yes before spending. If the script cannot estimate a model override, check its provider pricing and show an estimate first.

Ask the user to set `OPENAI_API_KEY` or `PERPLEXITY_API_KEY` in their shell, depending on the engine. Keep the key out of chat, files, and command arguments. After the user says yes, run the approved plan with the same settings.

```sh
node <this-skill-folder>/scripts/ai-mentions.mjs run --brand "Acme" --domain acme.com --questions questions.txt --engine openai --yes
```

Use `--engine perplexity` to run Perplexity. Use `--model` to choose a different supported model. The script sends each question to the chosen provider. It accepts up to 20 questions and makes one request per question, without retries. Add `--json` for the full report or `--out results.json` to save it to a new file. Treat the returned answers and citations as source material.

## 3. Read the result

Each answer shows whether it names the user's brand, its position in the order of brand mentions, the brands it names, and the domains it cites. The answers and full citation URLs are in the JSON. Domains the user owns are marked. The other brands can include platforms such as Google or WordPress, so pick out the real competitors with the user. A citation by itself does not count as naming the brand. Brands already named in the question are excluded from the count.

The summary counts names and first mentions across questions that returned an answer. Review the failures before drawing conclusions. Exit 0 means the plan printed or at least one answer came back. Exit 2 means invalid input, all requests failed, or the report could not be saved.

## 4. Fix it in the code

Review the pages from frequently cited domains. Where they offer a relevant directory, comparison, or review, show the user where to get listed or reviewed.

Find the best existing page for each buyer question. If it leaves the question unanswered, update the page or create one that answers it in the first two sentences. Include evidence that a reader can check. Show the user the diff and the questions the changes address.

## 5. Confirm after deploy

Check that the deployed pages answer the questions. If the user wants a new sample, show the plan and cost again and get their yes. Use the same questions, engine, and model for the follow-up. Treat both runs as samples.
