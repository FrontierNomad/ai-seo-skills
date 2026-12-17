#!/usr/bin/env node
// src/ai-mentions.ts
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

// ../../src/features/draft-checks/markdown.ts
function stripLinks(text) {
  return text.replace(/!?\[([^[\]]*)\]\([^)]{0,2048}\)/g, "$1");
}
function normalizeText(text) {
  return text.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ");
}

// ../../src/features/draft-checks/links.ts
function siteAddressOrigin(raw) {
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  if (!URL.canParse(candidate))
    return null;
  const url = new URL(candidate);
  const web = url.protocol === "https:" || url.protocol === "http:";
  return web && url.hostname.includes(".") ? url.origin : null;
}

// ../../src/features/visibility/visibility-urls.ts
function normalizeDomain(hostname) {
  const host = hostname.trim().toLowerCase();
  if (!host || host.includes(" "))
    return null;
  return host.startsWith("www.") ? host.slice(4) : host;
}
function safeCitationUrl(value) {
  if (typeof value !== "string")
    return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:" || url.username || url.password)
      return null;
    return url.href;
  } catch {
    return null;
  }
}

// ../../src/features/visibility/visibility-mentions.ts
function excerptAround(text, index, length) {
  const start = Math.max(0, index - 80);
  const end = Math.min(text.length, index + length + 80);
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}
function escapePattern(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function findTerm(text, term) {
  const cleaned = term.trim();
  if (!cleaned)
    return null;
  if (/\s/.test(cleaned)) {
    const index = text.toLowerCase().indexOf(cleaned.toLowerCase());
    return index < 0 ? null : { index, certain: true };
  }
  const bounded = new RegExp(`\\b${escapePattern(cleaned)}\\b`, "i").exec(text);
  if (bounded && bounded.index !== undefined)
    return { index: bounded.index, certain: true };
  const loose = text.toLowerCase().indexOf(cleaned.toLowerCase());
  return loose < 0 ? null : { index: loose, certain: false };
}
function citationMention(url, business) {
  const parsed = URL.parse(url);
  if (!parsed)
    return null;
  const domain = normalizeDomain(parsed.hostname);
  const owns = (candidate) => domain === candidate || Boolean(domain?.endsWith(`.${candidate}`));
  const subject = business.domains.some(owns) ? "business" : business.competitorDomains.some(owns) ? "competitor" : "other";
  return { kind: "citation", subject, matched: domain ?? url, domain, url, excerpt: url };
}
function textMention(answer, term, business) {
  const match = findTerm(answer, term);
  if (!match)
    return null;
  return {
    kind: match.certain && term.length > 4 ? "text" : "uncertain",
    subject: business.competitorDomains.includes(term) ? "competitor" : "business",
    matched: term,
    domain: null,
    url: null,
    excerpt: excerptAround(answer, match.index, term.length)
  };
}
function normalizeMentions(answerText, citationUrls, business) {
  const terms = new Set([...business.names, ...business.domains, ...business.competitorDomains].map((term) => term.trim()).filter(Boolean));
  const citations = citationUrls.map((url) => citationMention(url, business));
  const text = answerText ? [...terms].map((term) => textMention(answerText, term, business)) : [];
  return [...citations, ...text].filter((item) => item !== null);
}
// ../../src/features/visibility/visibility-grounding.ts
function stringField(row, keys) {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim())
      return value;
  }
  return null;
}
function recordOf(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return null;
  const record = {};
  for (const [key, entry] of Object.entries(value))
    record[key] = entry;
  return record;
}
function stringList(value) {
  if (!Array.isArray(value))
    return [];
  const out = [];
  for (const item of value) {
    if (typeof item === "string" && item.trim())
      out.push(item);
    else {
      const url = recordOf(item);
      const link = url ? stringField(url, ["url", "link", "href"]) : null;
      if (link)
        out.push(link);
    }
  }
  return out;
}
function normalizeAnswerRow(row) {
  const record = recordOf(row);
  if (!record)
    return {
      prompt: null,
      country: null,
      answerText: null,
      citations: [],
      providerModel: null,
      uncertainty: "Unrecognized provider row shape; raw retained."
    };
  const answerText = stringField(record, [
    "answerText",
    "answer_text",
    "answer",
    "response_text",
    "response",
    "text",
    "content",
    "output_text",
    "output",
    "completion"
  ]);
  const citations = ["citations", "references", "sources", "links", "urls", "results"].flatMap((key) => stringList(record[key])).map(safeCitationUrl).filter((url) => url !== null);
  return {
    prompt: stringField(record, ["prompt", "question"]),
    country: stringField(record, ["country"]),
    answerText,
    citations: [...new Set(citations)],
    providerModel: stringField(record, [
      "model",
      "model_name",
      "model_id",
      "provider_model",
      "llm"
    ]),
    uncertainty: answerText ? null : "Unrecognized provider row shape; raw retained."
  };
}

// src/ai-mentions-provider.ts
var engines = {
  openai: {
    model: "gpt-6-luna",
    key: "OPENAI_API_KEY",
    endpoint: "https://api.openai.com/v1/responses",
    pricing: "https://developers.openai.com/api/docs/pricing"
  },
  perplexity: {
    model: "sonar",
    key: "PERPLEXITY_API_KEY",
    endpoint: "https://api.perplexity.ai/chat/completions",
    pricing: "https://docs.perplexity.ai/docs/getting-started/pricing"
  }
};
var OUTPUT_TOKENS = 1500;
var TIMEOUT_MS = 60000;
var BRAND_LABEL = "BRANDS_JSON:";
var INSTRUCTIONS = `Use web search and answer the buyer's question directly and concisely. Cite your sources. After the answer, end with exactly one line starting with ${BRAND_LABEL} followed by a JSON array of strings. List the brand names used in the answer prose. Copy each name exactly as written. Omit publishers that only appear as sources. Use [] if the answer names no brands.`;
function estimate(engine, model, count) {
  const pricingUrl = engines[engine].pricing;
  if (model !== engines[engine].model)
    return { pricingUrl, usd: null, assumptions: null };
  const [low, high, assumptions] = engine === "openai" ? [
    0.0102,
    0.0228,
    "1 to 2 searches, 1,000 to 20,000 input tokens and 200 to 1,500 output tokens per question"
  ] : [
    0.0054,
    0.0085,
    "legacy low-context Sonar rates, 200 to 2,000 input tokens and 200 to 1,500 output tokens per question"
  ];
  return { pricingUrl, usd: { low: count * low, high: count * high }, assumptions };
}
function requestBody(engine, model, question) {
  return engine === "openai" ? {
    model,
    instructions: INSTRUCTIONS,
    input: question,
    tools: [{ type: "web_search", search_context_size: "low" }],
    tool_choice: "required",
    max_tool_calls: 2,
    max_output_tokens: OUTPUT_TOKENS,
    ...model === engines.openai.model ? { reasoning: { effort: "low" } } : {},
    store: false
  } : {
    model,
    messages: [
      { role: "system", content: INSTRUCTIONS },
      { role: "user", content: question }
    ],
    web_search_options: { search_context_size: "low" },
    max_tokens: OUTPUT_TOKENS
  };
}
function fields(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : {};
}
function items(value) {
  return Array.isArray(value) ? value : [];
}
function responsesRow(body) {
  const output = items(body.output).map(fields);
  if (body.status !== "completed" || !output.some(({ type, status }) => type === "web_search_call" && status === "completed")) {
    return null;
  }
  const content = output.filter(({ type, role }) => type === "message" && role === "assistant").flatMap(({ content }) => items(content).map(fields)).filter(({ type }) => type === "output_text");
  return {
    model: body.model,
    answer: content.map(({ text }) => text).join(`
`),
    citations: content.flatMap(({ annotations }) => items(annotations).map(fields).filter(({ type }) => type === "url_citation"))
  };
}
function sonarRow(body) {
  const choice = fields(items(body.choices)[0]);
  if (choice.finish_reason !== "stop")
    return null;
  return {
    model: body.model,
    answer: fields(choice.message).content,
    citations: body.citations
  };
}
function answerAndBrands(text) {
  const marker = `
${BRAND_LABEL}`;
  const index = text.lastIndexOf(marker);
  if (index < 1)
    throw new Error("Provider answer is missing its brand list.");
  const answer = text.slice(0, index).trim();
  if (!answer)
    throw new Error("Provider returned no readable answer.");
  try {
    const parsed = JSON.parse(text.slice(index + marker.length));
    if (Array.isArray(parsed) && parsed.every((name) => typeof name === "string")) {
      return { answer, brands: parsed.map((name) => name.trim()).filter(Boolean) };
    }
  } catch {}
  throw new Error("Provider returned an invalid brand list.");
}
async function ask(fetch, engine, model, key, question) {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let data;
  try {
    const response = await fetch(engines[engine].endpoint, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify(requestBody(engine, model, question)),
      redirect: "error",
      signal
    });
    if (!response.ok)
      return { error: `Provider returned HTTP ${response.status}.` };
    data = await response.json();
  } catch {
    return {
      error: signal.aborted ? "Provider request timed out." : "Could not read the provider response."
    };
  }
  const body = fields(data);
  const row = normalizeAnswerRow(engine === "openai" ? responsesRow(body) : sonarRow(body));
  if (!row.answerText)
    return { error: "Provider returned no complete answer with search." };
  if ([row.answerText, row.providerModel, ...row.citations].some((text) => text?.includes(key))) {
    return { error: "Provider returned unexpected credential data." };
  }
  try {
    return {
      ...answerAndBrands(row.answerText),
      citations: row.citations,
      model: row.providerModel
    };
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "Provider answer was unreadable." };
  }
}

// ../../src/features/comparisons/demand.ts
var SECOND_LEVEL = new Set(["co", "com", "org", "net", "gov", "ac", "edu"]);
function domainName(domain) {
  const parts = domain.toLowerCase().replace(/^www\./, "").split(".").filter(Boolean);
  if (parts.length < 2)
    return parts[0] ?? "";
  const last = parts.at(-1) ?? "";
  const second = parts.at(-2) ?? "";
  const label = last.length === 2 && SECOND_LEVEL.has(second) ? parts.at(-3) : second;
  return label ?? second;
}

// ../../src/features/draft-checks/units.ts
var CURRENCY_CODES = "eur|usd|gbp|aud|cad|chf|nzd|sek|nok|dkk|jpy|inr|zar|aed";
var MONEY = new Set(CURRENCY_CODES.split("|"));
var UNIT_KEYS = [
  [/^(?:%|percent|per cent)$/, "percent"],
  [/^(?:eur|euros?)$/, "eur"],
  [/^(?:usd|dollars?|us\$)$/, "usd"],
  [/^(?:gbp|pounds?|sterling|pounds sterling)$/, "gbp"],
  [new RegExp(`^(${CURRENCY_CODES})$`), "$1"],
  [/^(?:m|metres?|meters?)$/, "metre"],
  [/^(?:km|kilometres?|kilometers?)$/, "km"],
  [/^(?:cm|centimetres?|centimeters?)$/, "cm"],
  [/^(?:mm|millimetres?|millimeters?)$/, "mm"],
  [/^(?:mi|miles?)$/, "mile"],
  [/^(?:ft|feet|foot)$/, "foot"],
  [/^(?:kg|kilos?|kilograms?)$/, "kg"],
  [/^(?:lbs?)$/, "lb"],
  [/^(?:knots?|kn)$/, "knot"],
  [/^(?:°\s?[cf]|degrees?)$/, "degree"],
  [/^(?:l|litres?|liters?)$/, "litre"],
  [/^bar$/, "bar"],
  [/^psi$/, "psi"],
  [/^(?:seconds?|secs?)$/, "second"],
  [/^(?:minutes?|mins?)$/, "minute"],
  [/^(?:hours?|hrs?|h)$/, "hour"],
  [/^days?$/, "day"],
  [/^nights?$/, "night"],
  [/^weeks?$/, "week"],
  [/^months?$/, "month"],
  [/^(?:years?|yrs?)$/, "year"],
  [/^(?:gb|mb|tb)$/, "$&"],
  [
    /^(?:customers?|clients?|users?|divers?|students?|guests?|members?|people|persons?|travell?ers?|visitors?|subscribers?|businesses|companies|teams?|brands?|families|patients?|readers?|buyers?|owners?|agencies|stores?|shops?)$/,
    "people"
  ],
  [/^(?:trips?|dives?|bookings?|reviews?|orders?|projects?|courses?|sessions?|tours?)$/, "count"]
];
// ../../src/features/draft-checks/claims.ts
var GROUPED = "\\d{1,3}(?:[ \\u00a0\\u202f.,]\\d{3})+(?:[.,]\\d+)?";
var NUMBER = new RegExp(`(?<![\\w.,])(${GROUPED}|\\d+(?:[.,]\\d+)?)(?![\\d])(?:\\s?(k|million|bn|billion)\\b)?`, "giu");
var PREFIX = new RegExp(`(?:([$€£])|\\b(${CURRENCY_CODES})\\b)\\s?$`, "iu");
var NOT_ADJECTIVE = new Set("and or of in on at to for from per a an the by with than is are was were be".split(" "));
function sentences(text) {
  const out = [];
  for (const match of text.matchAll(/(?:[^.!?]|[.!?](?=\S))+[.!?]*/g)) {
    const value = match[0].trim();
    if (value)
      out.push({ text: value, index: match.index + match[0].indexOf(value) });
  }
  return out;
}
var STOP = new Set("about above after again also always because been before being both could does doing done each even every from have having here into just more most much never only other over same some such than that their them then there these they this those through very were what when where which while with would your yours ours mine and are but can for has its not now our per the was you who how why".split(" "));

// ../../src/features/draft-checks/business-names.ts
var OFFER_CATEGORIES = new Set([
  "offer_and_prices",
  "products_and_services",
  "policies_and_terms"
]);
var NAME = /(?<![\p{L}\p{N}])\p{Lu}[\p{L}\p{N}]*(?:[ -]+\p{Lu}[\p{L}\p{N}]*)*/gu;
var DOMAIN = /^(?:[\p{L}\p{N}-]+\.)+[\p{L}]{2,}\.?$/u;
var PREFIX_WORD = /(?<![\p{L}\p{N}])(\p{Lu}[\p{L}\p{N}]*)[ -]+$/u;
var ARTICLE = /^(?:A|An|The)$/;
var OTHER_NAMED_SUBJECT = new RegExp(`${NAME.source}\\s+(?:(?:that|which)\\s+)?(?:costs?|charges?|has|have|includes?|offers?|requires?|supports?)\\b`, "u");
function patternFor(names) {
  const alternatives = names.toSorted((left, right) => right.length - left.length).map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll(" ", "\\s+"));
  return `(?<![\\p{L}\\p{N}])(?:${alternatives.join("|")})(?![\\p{L}\\p{N}])`;
}
function projectBrand(name, site) {
  const project = normalizeText(name).trim();
  const origin = site ? siteAddressOrigin(site) : null;
  const host = origin ? new URL(origin).hostname : "";
  const aliases = [
    project,
    DOMAIN.test(project) ? domainName(project) : "",
    DOMAIN.test(host) ? domainName(host) : ""
  ].filter(Boolean);
  const primary = aliases[0];
  return primary ? { aliases, primary, pattern: new RegExp(patternFor(aliases), "iu") } : null;
}
function addOfferName(names, brand, raw, before) {
  const brandInRun = brand?.pattern.exec(raw);
  if (brand && brandInRun) {
    const run = raw.slice(brandInRun.index);
    const offer = normalizeText(run.slice(brandInRun[0].length)).trim();
    const name = offer ? `${brand.primary} ${offer}` : brand.primary;
    names.branded.set(normalizeText(run), name);
    if (offer)
      names.brandedOffers.set(offer, name);
    return;
  }
  const run = raw.replace(/^The\s+/, "");
  if (ARTICLE.test(run) || run === raw && !/[\p{L}\p{N}]/u.test(before))
    return;
  names.standalone.add(run.replace(/\s+/g, " "));
}
function collectOfferNames(facts, brand) {
  const names = {
    branded: new Map,
    brandedOffers: new Map,
    standalone: new Set
  };
  if (brand)
    for (const alias of brand.aliases)
      names.branded.set(alias, brand.primary);
  const offerSentences = facts.filter(({ category }) => OFFER_CATEGORIES.has(category)).flatMap(({ text }) => sentences(text));
  for (const { text } of offerSentences)
    for (const match of text.matchAll(NAME))
      addOfferName(names, brand, match[0], text.slice(0, match.index));
  return names;
}
function namesOf(projectName, facts, site) {
  const { branded, brandedOffers, standalone } = collectOfferNames(facts, projectBrand(projectName, site));
  const names = [...new Set([...branded.keys(), ...[...standalone].map(normalizeText)])];
  if (!names.length)
    return null;
  const offers = new Map([...standalone].map((offer) => {
    const name = normalizeText(offer);
    return [offer, brandedOffers.get(name) ?? name];
  }));
  return { pattern: new RegExp(patternFor(names), "giu"), branded, offers };
}
function mentionsOf(text, names) {
  return [...text.matchAll(names.pattern)].flatMap((match) => {
    const brand = names.branded.get(normalizeText(match[0]));
    const end = match.index + match[0].length;
    if (brand)
      return [{ name: brand, start: match.index, end }];
    const offer = names.offers.get(match[0].replace(/\s+/g, " "));
    if (!offer)
      return [];
    const prefix = PREFIX_WORD.exec(text.slice(Math.max(0, match.index - 100), match.index))?.[1];
    return !prefix || ARTICLE.test(prefix) ? [{ name: offer, start: match.index, end }] : [];
  });
}

// src/ai-mentions-report.ts
function brandIndex(text, brand, site) {
  const match = namesOf(brand, [], site);
  return match ? mentionsOf(text, match)[0]?.start ?? -1 : -1;
}
function questionResult(question, evidence, brand, domain) {
  const business = { names: [brand], domains: [domain], competitorDomains: [] };
  const answer = stripLinks(evidence.answer).replace(/https?:\/\/\S+/gi, "");
  const citations = new Map;
  const mentions = normalizeMentions(answer, evidence.citations, business);
  for (const mention of mentions) {
    if (mention.kind === "citation" && mention.domain) {
      citations.set(mention.domain, mention.subject === "business");
    }
  }
  const site = `https://${domain}`;
  const names = new Map;
  for (const name of evidence.brands) {
    const index = brandIndex(answer, name);
    if (index === -1 || brandIndex(question, name) !== -1)
      continue;
    const own = brandIndex(name, brand, site) === 0;
    if (own && brandIndex(question, brand, site) !== -1)
      continue;
    names.set(normalizeText(own ? brand : name), { name: own ? brand : name, index, own });
  }
  const ownIndex = brandIndex(answer, brand, site);
  const canonical = normalizeText(brand);
  if (ownIndex !== -1 && brandIndex(question, brand, site) === -1 && (names.has(canonical) || mentions.some(({ kind, subject }) => kind === "text" && subject === "business"))) {
    names.set(canonical, { name: brand, index: ownIndex, own: true });
  }
  const ordered = [...names.values()].sort((a, b) => a.index - b.index);
  const position = ordered.findIndex(({ own }) => own) + 1 || null;
  return {
    question,
    model: evidence.model,
    named: position !== null,
    position,
    brands: ordered.map(({ name }) => name),
    rivals: ordered.filter(({ own }) => !own).map(({ name }) => name),
    citedDomains: [...citations].map(([domain, own]) => ({ domain, own })),
    citations: evidence.citations,
    answer: evidence.answer
  };
}
function mostFrequent(values) {
  const counts = new Map;
  for (const name of values) {
    const key = normalizeText(name);
    const current = counts.get(key);
    if (current)
      current.count += 1;
    else
      counts.set(key, { name, count: 1 });
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
function summarize(results) {
  const answers = results.filter((result) => !("error" in result));
  return {
    attempted: results.length,
    answered: answers.length,
    failed: results.length - answers.length,
    named: answers.filter(({ named }) => named).length,
    namedFirst: answers.filter(({ position }) => position === 1).length,
    mostNamedRivals: mostFrequent(answers.flatMap(({ rivals }) => rivals)),
    mostCitedDomains: mostFrequent(answers.flatMap(({ citedDomains }) => citedDomains.map(({ domain }) => domain)))
  };
}
function countText(counts) {
  return counts.map(({ name, count }) => `${name} (${count})`).join(", ") || "None";
}
function reportText(heading, results, summary) {
  const lines = results.map((result, index) => {
    const question = `${index + 1}. ${result.question}`;
    if ("error" in result)
      return `${question}
   Failed: ${result.error}`;
    const domains = result.citedDomains.map(({ domain, own }) => own ? `${domain} (yours)` : domain);
    return [
      question,
      `   Named: ${result.named ? "Yes" : "No"} | Position: ${result.position ?? "None"} | Model: ${result.model ?? "Not reported"}`,
      `   Brands: ${result.brands.join(", ") || "None"}`,
      `   Cited domains: ${domains.join(", ") || "None"}`
    ].join(`
`);
  });
  return [
    heading,
    ...lines,
    "",
    `Named in ${summary.named} of ${summary.answered} answered questions. Named first in ${summary.namedFirst}.`,
    `Answered ${summary.answered} of ${summary.attempted}. Failed: ${summary.failed}.`,
    `Most named other brands: ${countText(summary.mostNamedRivals)}`,
    `Most cited domains: ${countText(summary.mostCitedDomains)}`
  ].join(`
`);
}

// src/cli.ts
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
var stdio = {
  stdout: (text) => {
    process.stdout.write(text.endsWith(`
`) ? text : `${text}
`);
  },
  stderr: (text) => {
    process.stderr.write(`${text}
`);
  }
};
function isMain(meta) {
  if (typeof meta.main === "boolean")
    return meta.main;
  const entry = process.argv[1];
  if (!entry)
    return false;
  try {
    return realpathSync(entry) === fileURLToPath(meta.url);
  } catch {
    return false;
  }
}
function usageError(io, usage, message) {
  io.stderr(`${message}

${usage}`);
  return 2;
}
function printResult(io, json, result, text) {
  io.stdout(json ? JSON.stringify(result, null, 2) : text);
}

// src/ai-mentions.ts
var USAGE = `Usage: ai-mentions [plan|run] --brand "Acme" --domain acme.com --questions questions.txt
       [--engine openai|perplexity] [--model M] [--json] [--help]
       run additionally accepts --yes and --out results.json.

Use one buyer question per line, up to 20. Only run --yes makes paid requests.`;
var MAX_QUESTIONS = 20;
var MAX_QUESTION_LENGTH = 1000;
var DELAY_MS = 300;
var runtime = {
  readFile: (file) => readFile(file, "utf8"),
  reserveFile: (file) => writeFile(file, "", { flag: "wx", mode: 384 }),
  writeFile: (file, text) => writeFile(file, text, { mode: 384 }),
  fetch: globalThis.fetch,
  key: (variable) => process.env[variable],
  delay: (ms) => new Promise((resolve) => setTimeout(resolve, ms))
};
function domainFrom(input) {
  const url = URL.parse(/^https?:\/\//i.test(input) ? input : `https://${input}`);
  if (!url || url.username || url.password || !siteAddressOrigin(url.href))
    return null;
  return normalizeDomain(url.hostname.replace(/\.$/, ""));
}
function argumentsFor(argv, io) {
  try {
    const { values, positionals } = parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        help: { type: "boolean", short: "h" },
        brand: { type: "string" },
        domain: { type: "string" },
        questions: { type: "string" },
        engine: { type: "string", default: "openai" },
        model: { type: "string" },
        yes: { type: "boolean" },
        json: { type: "boolean" },
        out: { type: "string" }
      }
    });
    if (values.help) {
      io.stdout(USAGE);
      return { code: 0 };
    }
    const [command = "plan"] = positionals;
    const { engine } = values;
    if (positionals.length > 1 || command !== "plan" && command !== "run")
      return { code: usageError(io, USAGE, "Use plan or run.") };
    if (engine !== "openai" && engine !== "perplexity")
      return { code: usageError(io, USAGE, "Use openai or perplexity for --engine.") };
    const brand = values.brand?.trim();
    const domain = values.domain?.trim() ? domainFrom(values.domain.trim()) : null;
    const file = values.questions;
    const model = values.model?.trim() ?? engines[engine].model;
    if (!brand || !domain || !file?.trim() || !model || values.out?.trim() === "")
      return {
        code: usageError(io, USAGE, "Pass a brand, a valid domain, and a question file. Model and output path cannot be blank.")
      };
    return {
      run: command === "run" && values.yes === true,
      brand,
      domain,
      file,
      engine,
      model,
      json: values.json === true,
      out: values.out
    };
  } catch {
    return { code: usageError(io, USAGE, "Check the option names and values.") };
  }
}
async function readQuestions(io, file) {
  try {
    const text = await io.readFile(file);
    const questions = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (questions.length < 1 || questions.length > MAX_QUESTIONS) {
      io.stderr(`Provide 1 to ${MAX_QUESTIONS} questions, one per line.`);
    } else if (questions.some((question) => question.length > MAX_QUESTION_LENGTH)) {
      io.stderr(`Keep each question to ${MAX_QUESTION_LENGTH} characters or fewer.`);
    } else {
      return questions;
    }
  } catch {
    io.stderr("Could not read the question file.");
  }
  return null;
}
function printPlan(io, json, run) {
  const cost = estimate(run.engine, run.model, run.questions.length);
  const usd = cost.usd ? `Estimated cost (USD): $${cost.usd.low.toFixed(4)} to $${cost.usd.high.toFixed(4)}. Assumes ${cost.assumptions}. Actual cost may vary.` : "Estimated cost (USD): unavailable for this model override. Check provider pricing before running.";
  printResult(io, json, { ...run, estimatedCost: cost }, [
    `Plan for ${run.brand} (${run.domain}) using ${run.engine} / ${run.model}`,
    ...run.questions.map((question, index) => `${index + 1}. ${question}`),
    usd,
    `Pricing: ${cost.pricingUrl}`,
    "Planning is free. Run with --yes after approving the estimate."
  ].join(`
`));
}
async function main(argv, io) {
  const args = argumentsFor(argv, io);
  if ("code" in args)
    return args.code;
  const questions = await readQuestions(io, args.file);
  if (!questions)
    return 2;
  const { brand, domain, engine, model, out, json } = args;
  if (!args.run) {
    printPlan(io, json, { brand, domain, engine, model, questions });
    return 0;
  }
  const variable = engines[engine].key;
  const key = io.key(variable)?.trim();
  if (!key) {
    io.stderr(`Set ${variable} in your environment before running.`);
    return 2;
  }
  if (out) {
    try {
      await io.reserveFile(out);
    } catch {
      io.stderr("Could not create the output file. Use a new, writable path.");
      return 2;
    }
  }
  const results = [];
  for (const [index, question] of questions.entries()) {
    if (index > 0)
      await io.delay(DELAY_MS);
    const evidence = await ask(io.fetch, engine, model, key, question);
    results.push(typeof evidence.error === "string" ? { question, error: evidence.error } : questionResult(question, evidence, brand, domain));
  }
  const summary = summarize(results);
  const report = { brand, domain, engine, requestedModel: model, results, summary };
  printResult(io, json, report, reportText(`${brand} (${domain}) using ${engine} / ${model}`, results, summary));
  if (out) {
    try {
      await io.writeFile(out, `${JSON.stringify(report, null, 2)}
`);
    } catch {
      io.stderr("Could not save the report to the output file.");
      return 2;
    }
  }
  return summary.answered > 0 ? 0 : 2;
}
if (isMain(import.meta))
  process.exitCode = await main(process.argv.slice(2), { ...stdio, ...runtime });
export {
  main
};
