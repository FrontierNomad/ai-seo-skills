#!/usr/bin/env node

// ../draft-check/src/cli.ts
import { readFile } from "node:fs/promises";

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

// ../../src/features/draft-checks/markdown.ts
function classifyLine(text, index, state) {
  if (index === 0 && text.trim() === "---") {
    state.frontMatter = true;
    return false;
  }
  if (state.frontMatter) {
    if (text.trim() === "---")
      state.frontMatter = false;
    return false;
  }
  const marker = /^\s*(`{3,}|~{3,})/.exec(text)?.[1];
  const closes = marker && state.fence && marker[0] === state.fence[0] && marker.length >= state.fence.length;
  if (marker && (state.fence === null || closes)) {
    state.fence = state.fence === null ? marker : null;
    return false;
  }
  return state.fence === null;
}
function splitLines(markdown) {
  const state = { fence: null, frontMatter: false };
  return markdown.split(/\r?\n/).map((text, index) => ({
    number: index + 1,
    text,
    prose: classifyLine(text, index, state)
  }));
}
function excerptAround(text, index, length) {
  const start = Math.max(0, index - 30);
  const end = Math.min(text.length, index + length + 30);
  const prefix = start > 0 ? "..." : "";
  const suffix = end < text.length ? "..." : "";
  return `${prefix}${text.slice(start, end).trim()}${suffix}`;
}
function finding(rule, severity, line, excerpt, message) {
  return { rule, severity, line, excerpt: excerpt.slice(0, 240), message };
}
function stripLinks(text) {
  return text.replace(/!?\[([^[\]]*)\]\([^)]{0,2048}\)/g, "$1");
}
function normalizeText(text) {
  return text.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ");
}
var ATX_HEADING = /^ {0,3}(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/;
var HTML_HEADING = /^\s*<h([1-6])\b[^>]*>(.*?)<\/h\1>/i;
var SETEXT_RULE = /^ {0,3}(=+|-+)\s*$/;
function isHeading(text) {
  return /^ {0,3}#{1,6}\s|^\s*<h[1-6][\s>]/i.test(text);
}
function singleLineHeading(line) {
  const atx = ATX_HEADING.exec(line.text);
  if (atx?.[1] && atx[2])
    return { level: atx[1].length, text: atx[2].trim(), line: line.number, end: line.number };
  const html = HTML_HEADING.exec(line.text);
  const text = html?.[2]?.replace(/<[^>]*>/g, "").trim();
  return html?.[1] && text ? { level: Number(html[1]), text, line: line.number, end: line.number } : null;
}
function setextHeading(line, next) {
  const rule = next?.prose ? SETEXT_RULE.exec(next.text)?.[1] : undefined;
  if (!next || !rule || !line.text.trim() || /^\s*(?:[-*+>|]|\d+[.)])\s?/.test(line.text))
    return null;
  return {
    level: rule.startsWith("=") ? 1 : 2,
    text: line.text.trim(),
    line: line.number,
    end: next.number
  };
}
function headingsOf(lines) {
  const headings = [];
  lines.forEach((line, index) => {
    if (!line.prose || headings.at(-1)?.end === line.number)
      return;
    const heading = singleLineHeading(line) ?? setextHeading(line, lines[index + 1]);
    if (heading)
      headings.push(heading);
  });
  return headings;
}
function headingMarkdown(heading) {
  return `${"#".repeat(heading.level)} ${heading.text}`;
}
function countWords(text) {
  return text.split(/\s+/).filter(Boolean).length;
}

// ../../src/features/draft-checks/units.ts
var CURRENCY_SIGN = { $: "usd", "€": "eur", "£": "gbp" };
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
function unitOf(word) {
  const value = word.trim().toLowerCase();
  if (CURRENCY_SIGN[value])
    return CURRENCY_SIGN[value] ?? null;
  for (const [pattern, key] of UNIT_KEYS)
    if (pattern.test(value))
      return value.replace(pattern, key);
  return null;
}
function unitKey(unit) {
  if (!unit?.trim())
    return null;
  return unitOf(unit) ?? unit.trim().toLowerCase();
}
function stem(word) {
  const value = word.toLowerCase();
  if (/^(?:people|persons?)$/.test(value))
    return "person";
  if (value.endsWith("ies") && value.length > 4)
    return `${value.slice(0, -3)}y`;
  if (/(?:ss|x|ch|sh)es$/.test(value))
    return value.slice(0, -2);
  return value.length > 3 && value.endsWith("s") && !value.endsWith("ss") ? value.slice(0, -1) : value;
}
function numberValue(raw) {
  const text = raw.trim().toLowerCase().replace(/[\u00a0\u202f]/g, " ");
  const suffix = /\s?(k|million|bn|billion)$/.exec(text)?.[1];
  const multiplier = suffix === "million" ? 1e6 : suffix === "bn" || suffix === "billion" ? 1e9 : suffix ? 1000 : 1;
  const digits = suffix ? text.slice(0, text.length - suffix.length).trim() : text;
  const grouped = /^(\d{1,3}(?:([ .,])\d{3})+)(?:([.,])(\d+))?$/.exec(digits);
  const plain = grouped && grouped[3] !== grouped[2] ? `${(grouped[1] ?? "").replaceAll(grouped[2] ?? ",", "")}${grouped[4] ? `.${grouped[4]}` : ""}` : /^\d+(?:[.,]\d+)?$/.test(digits) ? digits.replace(",", ".") : "";
  if (!plain)
    return null;
  const value = Number(plain);
  return Number.isFinite(value) ? value * multiplier : null;
}
function isYear(raw) {
  return /^(?:19|20)\d{2}$/.test(raw.trim());
}
function isMoney(unit) {
  return unit !== null && MONEY.has(unit);
}
function sameAmount(left, right, unit) {
  if (isMoney(unit))
    return Math.abs(left - right) < 0.005;
  return Math.abs(left - right) <= Math.max(Math.abs(left), Math.abs(right)) * 0.005;
}

// ../../src/features/draft-checks/claims.ts
var SHORT_UNITS = /^(?:m|h|l|km|cm|mm|mi|ft|kg|lbs?|kn|gb|mb|tb|°\s?[cf])$/;
var GROUPED = "\\d{1,3}(?:[ \\u00a0\\u202f.,]\\d{3})+(?:[.,]\\d+)?";
var NUMBER = new RegExp(`(?<![\\w.,])(${GROUPED}|\\d+(?:[.,]\\d+)?)(?![\\d])(?:\\s?(k|million|bn|billion)\\b)?`, "giu");
var PREFIX = new RegExp(`(?:([$€£])|\\b(${CURRENCY_CODES})\\b)\\s?$`, "iu");
var TOKEN = /^[\s-]*(per cent|%|°\s?[cf]|[\p{L}$]+)/iu;
var NOT_ADJECTIVE = new Set("and or of in on at to for from per a an the by with than is are was were be".split(" "));
var PROOF_MARKER = /\[needs proof:?([^\]]*)\]/gi;
var LIST_MARKER = /^\s*(?:[-*+]\s+)?(?:\d{1,3}[.)]\s+)?/;
function claimLineText(text) {
  return stripLinks(text).replace(/^ {0,3}#{1,6}\s+/, "").replace(/<[^>]*>/g, " ");
}
function claimBody(text) {
  return text.replace(/^\s*>\s?/, "").replace(LIST_MARKER, (marker) => " ".repeat(marker.length)).replace(PROOF_MARKER, (marker) => " ".repeat(marker.length));
}
function sentences(text) {
  const out = [];
  for (const match of text.matchAll(/(?:[^.!?]|[.!?](?=\S))+[.!?]*/g)) {
    const value = match[0].trim();
    if (value)
      out.push({ text: value, index: match.index + match[0].indexOf(value) });
  }
  return out;
}
function unitSuffix(word, adjectives, length, extraCounts) {
  const unit = unitOf(word) ?? (extraCounts?.has(stem(word)) ? "count" : null);
  if (!unit)
    return null;
  if (adjectives > 0 && SHORT_UNITS.test(word.toLowerCase()))
    return null;
  return { unit, noun: unit === "people" || unit === "count" ? stem(word) : null, length };
}
function isAdjective(word) {
  return word.length >= 3 && !NOT_ADJECTIVE.has(word.toLowerCase()) && /^\p{L}+$/u.test(word);
}
function suffixUnit(after, extraCounts) {
  const sign = /^\+?\s?([€$£])/.exec(after);
  if (sign?.[1])
    return { unit: CURRENCY_SIGN[sign[1]] ?? "usd", noun: null, length: sign[0].length };
  let offset = after.startsWith("+") ? 1 : 0;
  for (let adjectives = 0;adjectives <= 3; adjectives += 1) {
    const token = TOKEN.exec(after.slice(offset));
    const word = token?.[1];
    if (!token || !word)
      return null;
    const unit = unitSuffix(word, adjectives, offset + token[0].length, extraCounts);
    if (unit)
      return unit;
    if (!isAdjective(word))
      return null;
    offset += token[0].length;
  }
  return null;
}
function prefixUnit(before) {
  const match = PREFIX.exec(before);
  if (!match)
    return null;
  const unit = match[1] ? CURRENCY_SIGN[match[1]] : match[2]?.toLowerCase();
  return unit ? { unit, length: match[0].length } : null;
}
function numericClaims(text, extraCounts) {
  const claims = [];
  for (const match of text.matchAll(NUMBER)) {
    const raw = match[0];
    const value = numberValue(raw);
    const prefix = prefixUnit(text.slice(Math.max(0, match.index - 5), match.index));
    const suffix = prefix ? null : suffixUnit(text.slice(match.index + raw.length), extraCounts);
    const unit = prefix?.unit ?? suffix?.unit;
    if (value === null || !unit)
      continue;
    if (isYear(raw) && !isMoney(unit) && unit !== "percent")
      continue;
    const start = match.index - (prefix?.length ?? 0);
    const end = match.index + raw.length + (suffix?.length ?? 0);
    const noun = suffix?.noun ?? null;
    claims.push({ index: start, end, raw: text.slice(start, end).trim(), value, unit, noun });
  }
  return claims;
}
function coverKey(line, text) {
  return `${line}:${text.replace(/[^\d.]/g, "").replace(/\.$/, "")}`;
}
var STOP = new Set("about above after again also always because been before being both could does doing done each even every from have having here into just more most much never only other over same some such than that their them then there these they this those through very were what when where which while with would your yours ours mine and are but can for has its not now our per the was you who how why".split(" "));
function plainWords(text) {
  return normalizeText(text).replace(/[^\p{L}\p{N}\s]/gu, " ").split(" ").filter(Boolean);
}
function contentWords(text) {
  return plainWords(text).filter((word) => word.length >= 4 && !STOP.has(word));
}
function metricWords(text) {
  return new Set(plainWords(text).filter((word) => word.length >= 3 && !STOP.has(word) && !/\d/.test(word)).map(stem));
}
var CONTEXT_WORDS = 8;
function claimContext(text, claim) {
  const before = text.slice(0, claim.index).split(/\s+/).slice(-CONTEXT_WORDS).join(" ");
  const after = text.slice(claim.end).split(/\s+/).slice(0, CONTEXT_WORDS + 1).join(" ");
  return metricWords(`${before} ${after}`);
}
function overlaps(left, right) {
  for (const word of left)
    if (right.has(word))
      return true;
  return false;
}
function haystackOf(text, haystacks) {
  const known = haystacks.get(text);
  if (known !== undefined)
    return known;
  const value = ` ${plainWords(text).join(" ")} `;
  haystacks.set(text, value);
  return value;
}
function inText(passage, text, haystacks) {
  const words = plainWords(passage);
  const haystack = haystackOf(text, haystacks);
  if (words.length <= 6)
    return words.length > 0 && haystack.includes(` ${words.join(" ")} `);
  for (let start = 0;start + 6 <= words.length; start += 1)
    if (haystack.includes(` ${words.slice(start, start + 6).join(" ")} `))
      return true;
  return false;
}

// ../../src/features/draft-checks/links.ts
var LINK = /(?<!!)\[([^[\]]+)\]\(\s*([^)\s]{1,2048})(?:\s+"[^"]*")?\s*\)/g;
function linkTarget(match) {
  const target = match[2] ?? "";
  return /^<[^<>]+>$/.test(target) ? target.slice(1, -1) : target;
}
function canonicalUrl(raw, origin) {
  try {
    const url = new URL(raw, origin);
    url.hash = "";
    url.search = "";
    if (url.pathname.length > 1)
      url.pathname = url.pathname.replace(/\/+$/, "");
    url.hostname = url.hostname.replace(/^www\./, "");
    return url;
  } catch {
    return null;
  }
}
function siteAddressOrigin(raw) {
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  if (!URL.canParse(candidate))
    return null;
  const url = new URL(candidate);
  const web = url.protocol === "https:" || url.protocol === "http:";
  return web && url.hostname.includes(".") ? url.origin : null;
}
function parseOrigin(siteOrigin) {
  if (!siteOrigin || !URL.canParse(siteOrigin))
    return null;
  return new URL(siteOrigin);
}
function siteIndex(siteOrigin, knownUrls) {
  const origin = parseOrigin(siteOrigin);
  if (!origin)
    return null;
  const known = new Set;
  for (const raw of knownUrls) {
    const url = canonicalUrl(raw, origin);
    if (url)
      known.add(url.href);
  }
  return { origin, hostname: origin.hostname.replace(/^www\./, ""), known };
}
function malformedReason(target) {
  const absolute = /^https?:\/\//i.test(target);
  if (!absolute && !target.startsWith("/"))
    return "Link target is neither an absolute http(s) URL nor a site path.";
  if (absolute && !URL.canParse(target))
    return "This URL cannot be parsed. Check it for typos.";
  return null;
}
function isUnknownSiteLink(target, site) {
  if (!site || site.known.size === 0)
    return false;
  const url = canonicalUrl(target, site.origin);
  return Boolean(url && url.hostname === site.hostname && !site.known.has(url.href));
}
function linkFinding(target, raw, line, site) {
  if (/^(?:mailto:|tel:|#)/i.test(target))
    return null;
  const malformed = malformedReason(target);
  if (malformed)
    return finding("link_malformed", "fix", line, raw, malformed);
  if (!isUnknownSiteLink(target, site))
    return null;
  return finding("internal_link_unknown", "consider", line, raw, "This site link is not in the saved inventory. Check that the page exists, or refresh the inventory.");
}
function linkChecks(lines, siteOrigin, knownUrls) {
  const site = siteIndex(siteOrigin, knownUrls);
  const findings = [];
  for (const line of lines.filter((entry) => entry.prose))
    for (const match of line.text.matchAll(LINK)) {
      const result = linkFinding(linkTarget(match), match[0], line.number, site);
      if (result)
        findings.push(result);
    }
  return findings;
}
function siteLinks(markdown, siteOrigin) {
  const origin = parseOrigin(siteOrigin);
  if (!origin)
    return [];
  const hostname = origin.hostname.replace(/^www\./, "");
  const links = [];
  const seen = new Set;
  for (const line of splitLines(markdown).filter((entry) => entry.prose))
    for (const match of line.text.matchAll(LINK)) {
      const target = linkTarget(match);
      if (malformedReason(target))
        continue;
      const url = canonicalUrl(target, origin);
      const key = `${line.number}:${target}`;
      if (!url || url.hostname !== hostname || seen.has(key))
        continue;
      seen.add(key);
      links.push({ line: line.number, target });
    }
  return links;
}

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

// ../../src/features/draft-checks/business-figures.ts
var COUNT_UNITS = new Set("article brief check credit domain export file item keyword lookup member page project report request seat search site slot source task user workspace".split(" "));
var PRICE_PERIOD = /^\s*(?:\/\s*|(?:per|a|each)\s+)?(days?|daily|weeks?|weekly|months?|monthly|years?|yearly|annually|annual|mo|yr)\b/i;
var SUBSCRIPTION_UNIT = /^\s*(?:\/\s*|per\s+)(seats?|members?|users?|projects?|licenses?|articles?|credits?)\b/i;
function periodOf(text) {
  const period = PRICE_PERIOD.exec(text)?.[1]?.toLowerCase();
  if (!period) {
    const unit = SUBSCRIPTION_UNIT.exec(text)?.[1];
    return unit ? unit.toLowerCase().replace(/s$/, "") : null;
  }
  if (period.startsWith("mo"))
    return "month";
  if (period.startsWith("y") || period.startsWith("annua"))
    return "year";
  return period.startsWith("w") ? "week" : "day";
}
function figuresIn(text) {
  return numericClaims(text, COUNT_UNITS).map((claim) => ({
    ...claim,
    period: isMoney(claim.unit) ? periodOf(text.slice(claim.end)) : null
  }));
}
function clauses(text) {
  const parts = [];
  let start = 0;
  for (const match of text.matchAll(/,(?!\d)|;|\b(?:but|while|whereas|versus|unlike|compared with|compared to)\b|\band\s+(?=\p{Lu})/gu)) {
    parts.push({ text: text.slice(start, match.index), index: start });
    start = match.index + match[0].length;
  }
  parts.push({ text: text.slice(start), index: start });
  return parts;
}
function figureSubject(text, figure, mentions) {
  const mention = mentions.findLast((match) => match.end <= figure.index);
  if (!mention)
    return null;
  const between = text.slice(Math.max(mention.end, figure.index - 160), figure.index);
  if (OTHER_NAMED_SUBJECT.test(between))
    return null;
  const nextOffer = isMoney(figure.unit) && /\bmembers?\b/i.test(between) ? mentions.find(({ start }) => start >= figure.end) : undefined;
  if (nextOffer && /^\s+for\s+(?:the\s+)?$/i.test(text.slice(figure.end, nextOffer.start)))
    return nextOffer.name;
  return mention.name;
}
function namedFigures(text, names) {
  return clauses(text).flatMap((clause) => {
    const mentions = mentionsOf(clause.text, names);
    if (!mentions.length)
      return [];
    return figuresIn(clause.text).flatMap((figure) => {
      const name = figureSubject(clause.text, figure, mentions);
      return name === null ? [] : [{ name, figure, index: clause.index + figure.index }];
    });
  });
}

// ../../src/features/draft-checks/business-fact-evidence.ts
function indexKeptFigures(facts, names) {
  const byName = new Map;
  for (const fact of facts) {
    const figures = sentences(fact.text).flatMap(({ text }) => namedFigures(text, names));
    for (const { name, figure } of figures) {
      const entries = byName.get(name) ?? [];
      entries.push({ figure, text: fact.text });
      byName.set(name, entries);
    }
  }
  return byName;
}
function comparable(claim, fact) {
  if (isMoney(claim.unit) && isMoney(fact.unit))
    return claim.period === null || fact.period === null || claim.period === fact.period;
  return claim.unit === fact.unit && claim.noun === fact.noun;
}
function keptFigureVerdict(claim, kept) {
  const { name, figure } = claim;
  const alternatives = kept.get(name)?.filter((entry) => comparable(figure, entry.figure)) ?? [];
  const first = alternatives[0];
  if (!first)
    return { kind: "unmatched" };
  if (alternatives.some(({ figure: fact }) => fact.unit === figure.unit && fact.value === figure.value))
    return { kind: "supported" };
  return { kind: "conflict", text: first.text };
}

// ../../src/features/draft-checks/business-facts.ts
function draftFigures(line, names) {
  return sentences(claimBody(claimLineText(line.text))).filter(({ text }) => !text.endsWith("?")).flatMap((sentence) => namedFigures(sentence.text, names).map((claim) => ({
    ...claim,
    index: sentence.index + claim.index,
    excerpt: sentence.text
  })));
}
function reviewLine(line, names, kept) {
  const findings = [];
  const positions = new Set;
  const covered = [];
  for (const claim of draftFigures(line, names)) {
    const verdict = keptFigureVerdict(claim, kept);
    if (verdict.kind === "unmatched")
      continue;
    positions.add(claim.index);
    covered.push(coverKey(line.number, claim.figure.raw));
    if (verdict.kind === "conflict")
      findings.push(finding("business_facts", "fix", line.number, claim.excerpt, `"${claim.figure.raw}" does not match the business facts, which say: "${verdict.text}"`));
  }
  return { line: line.number, findings, positions, covered };
}
function businessFactChecks(lines, context, site) {
  const names = context?.facts.length ? namesOf(context.name, context.facts, site) : null;
  if (!context || !names)
    return {
      findings: [],
      reviewed: new Map,
      covered: new Set,
      unnamedFacts: []
    };
  const kept = indexKeptFigures(context.facts, names);
  const unnamedFacts = context.facts.map(({ text }) => text).filter((text) => !mentionsOf(text, names).length);
  const reviews = lines.filter((line) => line.prose).map((line) => reviewLine(line, names, kept));
  return {
    findings: reviews.flatMap((review) => review.findings),
    reviewed: new Map(reviews.filter(({ positions }) => positions.size).map(({ line, positions }) => [line, positions])),
    covered: new Set(reviews.flatMap((review) => review.covered)),
    unnamedFacts
  };
}

// ../../src/features/draft-checks/evidence.ts
var NUMBER2 = /(?:[$€£]\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|m|bn|million|billion))?|\b\d[\d,]*(?:\.\d+)?\s?(?:%|percent\b)|\b\d{2,}(?:\.\d+)?\s?(?:metres?|meters?|m|feet|ft|km|miles?|kg|lbs?|knots|degrees|°\s?[cf]|hours?|minutes?|years?)\b|\b\d{1,3}(?:,\d{3})+\b|\b\d{3,}(?:\.\d+)?\b|\b\d+\.\d+\b)/gi;
var QUOTE = /["“]([^"”]{40,400})["”]/g;
function digitsOnly(value) {
  return value.replace(/[^\d.]/g, "").replace(/\.$/, "");
}
function buildCorpus(passages) {
  const text = normalizeText(passages.join(`
`));
  const digits = new Set([...text.matchAll(/\d[\d,.]*/g)].map((match) => digitsOnly(match[0])).filter(Boolean));
  return { text, digits };
}
function numberFindings(text, line, corpus, covered) {
  const findings = [];
  for (const match of text.matchAll(NUMBER2)) {
    const digits = digitsOnly(match[0]);
    if (!digits || /^(?:19|20)\d{2}$/.test(digits) || corpus.digits.has(digits))
      continue;
    if (covered.has(coverKey(line, match[0])))
      continue;
    findings.push(finding("unsupported_number", "consider", line, excerptAround(text, match.index, match[0].length), `"${match[0].trim()}" does not appear in the supplied sources or kept business facts. Verify it, attribute it, or remove it.`));
  }
  return findings;
}
function quoteFindings(text, line, corpus) {
  const findings = [];
  for (const match of text.matchAll(QUOTE)) {
    const quoted = normalizeText(match[1] ?? "").trim();
    if (quoted.split(" ").length < 8 || corpus.text.includes(quoted))
      continue;
    findings.push(finding("unsupported_quote", "fix", line, excerptAround(text, match.index, match[0].length), "Quotation not found in the supplied sources or kept business facts. Quote exactly or paraphrase with attribution."));
  }
  return findings;
}
function evidenceChecks(lines, passages, covered = new Set) {
  const corpus = buildCorpus(passages);
  return lines.filter((line) => line.prose && !isHeading(line.text)).flatMap((line) => {
    const text = stripLinks(line.text);
    return [
      ...numberFindings(text, line.number, corpus, covered),
      ...quoteFindings(text, line.number, corpus)
    ];
  });
}

// ../../src/features/draft-checks/learned.ts
function escape(term) {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function matcher(rule) {
  if (rule.kind === "exclamation")
    return {
      pattern: /!(?!\[)/,
      severity: "consider",
      message: "You remove exclamation marks from published articles. Use a full stop."
    };
  const term = rule.term?.trim();
  if (!term)
    return null;
  const words = escape(term).replace(/'/g, "['’]").replace(/\s+/g, "[^\\p{L}\\p{N}'’]+");
  if (rule.kind === "replaced_word")
    return {
      pattern: new RegExp(`(?<![\\p{L}\\p{N}])${words}(?![\\p{L}\\p{N}])`, "iu"),
      severity: "fix",
      message: `Your published edits replace "${term}" with "${rule.replacement ?? ""}".`
    };
  if (rule.kind === "removed_opener")
    return {
      pattern: new RegExp(`(?:^|[.!?]\\s+)${words}(?![\\p{L}\\p{N}])`, "iu"),
      severity: "fix",
      message: `Your published edits cut sentences that open with "${term}".`
    };
  return {
    pattern: new RegExp(`(?<![\\p{L}\\p{N}])${words}(?![\\p{L}\\p{N}])`, "iu"),
    severity: "fix",
    message: `Your published edits cut "${term}".`
  };
}
function learnedChecks(lines, rules) {
  const matchers = rules.flatMap((rule) => matcher(rule) ?? []);
  if (!matchers.length)
    return [];
  return lines.filter((line) => line.prose && line.text.trim()).flatMap((line) => matchers.flatMap(({ pattern, severity, message }) => {
    const match = pattern.exec(line.text);
    if (!match)
      return [];
    const offset = match[0].length - match[0].trimStart().length;
    return [
      finding("avoided_term", severity, line.number, excerptAround(line.text, match.index + offset, match[0].length), message)
    ];
  }));
}

// ../../src/features/draft-checks/comparison.ts
var COMPARISON_CHECK_RULES = {
  minSourcedFacts: 5,
  verdictWords: 50,
  claimFindings: 8
};
var CLAIM = /\d|[$€£]|\b(?:costs?|charges?|price[sd]?|pricing|plans?|offers?|supports?|includes?|lacks?|doesn'?t|does not|can'?t|cannot|requires?|limits?|only|free|integrat\w*|launched|has|have|allows?|lets|provides?|works|syncs?|exports?|imports?|stores?)\b/i;
var WINS = /\b(?:wins?|is better|better choice|better for|better if|strengths?|good at|does well|excels?|(?:choose|pick) \S+ (?:if|when))\b/i;
var LINK2 = /\[[^[\]]*\]\((https?:\/\/[^)\s]{1,2048})\)|<(https?:\/\/[^>\s]{1,2048})>/g;
function escape2(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function namePattern(names) {
  const usable = names.map((name) => name.trim()).filter((name) => name.length >= 2);
  return usable.length ? new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${usable.map(escape2).join("|")})(?:$|[^\\p{L}\\p{N}])`, "iu") : null;
}
function hostOf(url) {
  return (URL.parse(url)?.hostname ?? "").toLowerCase().replace(/^www\./, "");
}
function sourceLinks(text, siteHost) {
  return [...text.matchAll(LINK2)].flatMap((match) => {
    const url = match[1] ?? match[2] ?? "";
    const host = hostOf(url);
    return host && host !== siteHost && !host.endsWith(`.${siteHost}`) ? [url] : [];
  });
}
function sentences2(text) {
  return text.split(/(?<=[.!?])\s+/).filter((sentence) => sentence.trim());
}
function proseLines(lines) {
  return lines.filter((line) => line.prose && line.text.trim() && !isHeading(line.text) && !/^\s*>/.test(line.text));
}
function whereTheyWin(lines, scope) {
  const headings = headingsOf(lines);
  const found = headings.some((heading) => WINS.test(heading.text) && (scope.mentions.test(heading.text) || /\bthey\b/i.test(heading.text)));
  if (found)
    return [];
  return [
    finding("comparison_where_they_win", "fix", headings[0]?.line ?? 1, headings[0]?.text ?? "", `Add a "Where ${scope.name} wins" section with at least three honest points. A comparison that never says when the competitor is the better choice is not credible.`)
  ];
}
function verdictFirst(prose, scope) {
  const limit = COMPARISON_CHECK_RULES.verdictWords;
  const opening = [];
  let words = 0;
  for (const line of prose) {
    if (words >= limit)
      break;
    const text = stripLinks(line.text).trim();
    opening.push(text.split(/\s+/).slice(0, limit - words).join(" "));
    words += countWords(text);
  }
  const first = prose[0];
  if (!first || scope.mentions.test(opening.join(" ")))
    return [];
  return [
    finding("comparison_verdict", "fix", first.number, opening.join(" "), `The first ${limit} words do not give the verdict. Open with who should pick ${scope.name} and who should pick you, naming ${scope.name}'s real strength first.`)
  ];
}
function competitorClaims(prose, scope) {
  const sourced = new Set;
  const unsourced = [];
  for (const line of prose)
    for (const sentence of sentences2(line.text)) {
      const plain = stripLinks(sentence).trim();
      if (!scope.mentions.test(plain) || !CLAIM.test(plain) || plain.endsWith("?"))
        continue;
      if (sourceLinks(sentence, scope.siteHost).length)
        sourced.add(plain.toLowerCase());
      else
        unsourced.push(finding("comparison_unsourced_claim", "fix", line.number, plain, `This ${scope.name} claim has no source. Link the page it comes from and the date it was checked, or remove it.`));
    }
  const minimum = COMPARISON_CHECK_RULES.minSourcedFacts;
  const thin = sourced.size < minimum ? [
    finding("comparison_sourced_facts", "fix", prose[0]?.number ?? 1, "", `Only ${sourced.size} sourced ${scope.name} facts. A comparison needs at least ${minimum}, each linked to the page it came from.`)
  ] : [];
  return [...unsourced.slice(0, COMPARISON_CHECK_RULES.claimFindings), ...thin];
}
var IMAGE = /!\[([^[\]]*)\]\(([^)\s]{0,2048})[^)]*\)|<img\b[^>]*>/gi;
function attribute(tag, name) {
  return new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i").exec(tag)?.[1] ?? "";
}
function imageLabel(match) {
  const [whole, markdownAlt, markdownSrc] = match;
  const alt = markdownAlt ?? attribute(whole, "alt");
  const src = markdownSrc ?? attribute(whole, "src");
  const file = src.split(/[?#]/)[0]?.split("/").at(-1) ?? "";
  return `${alt} ${file}`;
}
function competitorImages(lines, scope) {
  return lines.flatMap((line) => line.prose ? [...line.text.matchAll(IMAGE)].filter((match) => scope.mentions.test(imageLabel(match))).map((match) => finding("comparison_image", "fix", line.number, match[0], `Remove competitor logos and screenshots. Describe what ${scope.name} offers in words with a source instead.`)) : []);
}
function comparisonChecks(lines, context) {
  const mentions = namePattern(context.names);
  if (!mentions)
    return [];
  const scope = {
    name: context.names[0] ?? "the competitor",
    mentions,
    siteHost: context.siteOrigin ? hostOf(context.siteOrigin) : ""
  };
  const prose = proseLines(lines);
  return [
    ...whereTheyWin(lines, scope),
    ...verdictFirst(prose, scope),
    ...competitorClaims(prose, scope),
    ...competitorImages(lines, scope)
  ];
}

// ../../src/features/draft-checks/overlap.ts
var WINDOW = 8;
var MIN_WORDS = 18;
function draftWords(lines) {
  return lines.filter((line) => line.prose).flatMap((line) => (normalizeText(stripLinks(line.text)).match(/[a-z0-9']+/g) ?? []).map((word) => ({
    word,
    line: line.number
  })));
}
function shingleIndex(words) {
  const index = new Map;
  for (let start = 0;start + WINDOW <= words.length; start++) {
    const key = words.slice(start, start + WINDOW).join(" ");
    const positions = index.get(key);
    if (positions)
      positions.push(start);
    else
      index.set(key, [start]);
  }
  return index;
}
function runFinding(run, draft, source) {
  const length = run.end - run.start;
  const excerpt = draft.slice(run.start, Math.min(run.end, run.start + 30)).map((entry) => entry.word).join(" ");
  const research = source.kind === "research";
  return finding("verbatim_overlap", research ? "fix" : "consider", draft[run.start]?.line ?? 1, excerpt, research ? `${length} words repeat ${source.label} verbatim. Rewrite in your own words and cite it.` : `${length} words repeat your existing page ${source.label}. Link to it instead of duplicating it.`);
}
function continueRun(run, index, positions) {
  if (!run || run.end !== index + WINDOW - 1)
    return null;
  const next = positions.filter((position) => run.positions.has(position - 1));
  return next.length ? { ...run, end: index + WINDOW, positions: new Set(next) } : null;
}
function sourceRuns(draft, index) {
  const runs = [];
  let run = null;
  for (let start = 0;start + WINDOW <= draft.length; start++) {
    const key = draft.slice(start, start + WINDOW).map((entry) => entry.word).join(" ");
    const positions = index.get(key) ?? [];
    const continued = continueRun(run, start, positions);
    if (continued) {
      run = continued;
      continue;
    }
    if (run)
      runs.push(run);
    run = positions.length ? { start, end: start + WINDOW, positions: new Set(positions) } : null;
  }
  if (run)
    runs.push(run);
  return runs.filter((entry) => entry.end - entry.start >= MIN_WORDS);
}
function overlapChecks(lines, sources) {
  const draft = draftWords(lines);
  if (draft.length < WINDOW)
    return [];
  return sources.filter((source) => source.kind === "research" || source.kind === "own_site").flatMap((source) => {
    const words = normalizeText(source.text).match(/[a-z0-9']+/g) ?? [];
    if (words.length < WINDOW)
      return [];
    return sourceRuns(draft, shingleIndex(words)).map((run) => runFinding(run, draft, source));
  });
}

// ../../src/lib/monthly-extras.ts
var item = /(?:^|\s)([\p{L}][\p{L}\p{N} &'-]{1,55}?)\s*\+\s*([$€£])\s*(\d{1,4}(?:\.\d{1,2})?)\s*\/\s*month\b/gu;
var conditional = /\b(?:per|each|billed|annual(?:ly)?|from|minimum|starting|requires?|only|tier|discount|excluding|first month)\b/i;
function monthlyExtras(text) {
  const heading = /\b(?:optional (?:extras|features)|add-ons)\s*:\s*/i.exec(text);
  if (!heading)
    return [];
  const block = text.slice(heading.index + heading[0].length, heading.index + heading[0].length + 1200);
  const options = [];
  let cursor = 0;
  for (const match of block.matchAll(item)) {
    if (block.slice(cursor, match.index).trim())
      break;
    const [, name, currency, amount] = match;
    if (!name || !currency || !amount || conditional.test(name))
      return [];
    const monthly = Number(amount);
    if (!monthly || options.some((option) => option.name === name || option.currency !== currency))
      return [];
    options.push({ name: name.trim(), currency, monthly });
    cursor = match.index + match[0].length;
  }
  if (/^\s*(?:per\b|each\b|billed\b|when\b|annually\b|for the first\b|if\b|(?:to|or)\s*[$€£\d]|[-\u2013\u2014]\s*[$€£\d]|and up\b|\/|\()/i.test(block.slice(cursor)))
    return [];
  return options;
}
var term = /^([\p{L}][\p{L} &'-]{1,55}) \(\$(\d{1,4}(?:\.\d{2})?) × ([1-9]|1[0-2]) (month|months)\)$/u;
function readTerm(text) {
  const [, name, amount, count, unit] = term.exec(text) ?? [];
  if (!name || !amount || !count || count === "1" !== (unit === "month"))
    return null;
  return { name, cents: Math.round(Number(amount) * 100), months: Number(count) };
}
function monthlyTotalError(text, sources) {
  const line = text.trim();
  if (!line.includes(" × ") || !line.includes("month") || !line.includes(" = $"))
    return;
  const [a, b, extra] = line.split(" + ");
  const [right, amount, tail] = b?.split(" = ") ?? [];
  const left = a && readTerm(a);
  const other = right && readTerm(right);
  const result = amount?.match(/^\$(\d{1,7}(?:\.\d{2})?)\.?$/)?.[1];
  if (extra !== undefined || tail !== undefined)
    return "Use just two monthly fees and a single total.";
  if (!left || !other || !result || left.name === other.name)
    return "Show two distinct monthly add-ons and just their total on this line.";
  if (left.cents * left.months + other.cents * other.months !== Math.round(Number(result) * 100))
    return "The add-on total does not match the monthly fees and durations.";
  const lists = sources.map((s) => monthlyExtras(s.text));
  const matches = (options, part) => options.find((option) => option.name === part.name);
  for (const options of lists) {
    for (const part of [left, other]) {
      const rate = matches(options, part);
      if (rate && (rate.currency !== "$" || Math.round(rate.monthly * 100) !== part.cents))
        return "Resolve the conflicting monthly fee against the pricing page.";
    }
  }
  return lists.some((options) => matches(options, left) && matches(options, other)) ? null : "Cite both named monthly add-ons and their rates together on the same pricing page.";
}

// ../../src/features/draft-checks/proof-evidence.ts
function proofEvidence(context, facts, unnamedFacts) {
  const texts = [...context.cited.map((source) => source.text), context.currentPage ?? ""].filter(Boolean);
  return { context, texts, facts, unnamedFacts, states: new Map, haystacks: new Map };
}
function statesIn(text, run) {
  const known = run.states.get(text);
  if (known)
    return known;
  const found = numericClaims(text).map((claim) => ({
    ...claim,
    context: claimContext(text, claim)
  }));
  run.states.set(text, found);
  return found;
}
function recordStates(record, run) {
  const context = metricWords(record.claim);
  const unit = unitKey(record.unit);
  const noun = record.unit && (unit === "people" || unit === "count") ? stem(record.unit) : null;
  const own = record.value === null ? [] : [{ value: record.value, unit, noun, context }];
  return [...own, ...statesIn(record.claim, run).map((state) => ({ ...state, context }))];
}
function sameClaim(claim, context, state) {
  if (!sameAmount(claim.value, state.value, claim.unit))
    return false;
  if (state.unit !== null && state.unit !== claim.unit)
    return false;
  return claim.noun !== null && claim.noun === state.noun || overlaps(context, state.context);
}
function unnamedFactHolds(claim, context, run) {
  return run.unnamedFacts.some((text) => statesIn(text, run).some((state) => state.value === claim.value && state.unit === claim.unit && state.noun === claim.noun && sameClaim(claim, context, state)));
}
var SPANS = new Set(["second", "minute", "hour", "day", "night", "week", "month", "year"]);
function sameSpan(claim, state) {
  return claim.unit !== null && SPANS.has(claim.unit) && state.unit === claim.unit && sameAmount(claim.value, state.value, claim.unit);
}
function assignedHolds(claim, run) {
  return (run.context.assigned ?? []).some((text) => statesIn(text, run).some((state) => sameSpan(claim, state)));
}
function numericVerdict(claim, context, run, allowAssigned) {
  if (unnamedFactHolds(claim, context, run))
    return { kind: "proven" };
  const matching = run.context.records.filter((record) => recordStates(record, run).some((state) => sameClaim(claim, context, state)));
  if (matching.some((record) => record.verified && !record.supersededBy))
    return { kind: "proven" };
  if (run.texts.some((text) => statesIn(text, run).some((state) => sameClaim(claim, context, state))))
    return { kind: "proven" };
  if (allowAssigned && matching.length === 0 && assignedHolds(claim, run))
    return { kind: "proven" };
  const superseded = matching.find((record) => record.supersededBy);
  if (superseded?.supersededBy)
    return { kind: "superseded", replacement: superseded.supersededBy.claim };
  return matching.length ? { kind: "unverified" } : { kind: "missing" };
}
var AMOUNT = /^\$(?:\d{1,10}|\d{1,3}(?:,\d{3}){1,3})(?:\.\d{2})?$/;
function calculationError(text, claims, run) {
  const monthly = monthlyTotalError(text, run.context.cited);
  if (monthly !== undefined) {
    if (monthly === null && run.context.records.some((record) => (!record.verified || record.supersededBy !== null) && recordStates(record, run).some((state) => state.unit === "usd" && claims.some((claim) => claim.value === state.value))))
      return "Check the conflicting monthly fee against your proof records.";
    return monthly;
  }
  return quoteCalculationError(text, claims, run);
}
function quoteCalculationError(text, claims, run) {
  const match = /^(Quote|Cost|Price) (difference|total): (.+?)\.?$/i.exec(text.trim());
  if (!match || !match[3]?.includes("="))
    return;
  const metric = match[1]?.toLowerCase();
  const total = match[2]?.toLowerCase() === "total";
  const [expression, result, ...rest] = match[3].split(" = ");
  const parts = expression?.split(total ? " + " : " - ") ?? [];
  if (!metric || !result || rest.length)
    return "Show one complete equation with a single result.";
  if (parts.length < 2 || parts.length > 3)
    return "Use two or three dollar amounts and show the full addition or subtraction.";
  const values = [...parts, result];
  if (values.length !== claims.length || !values.every((part, i) => AMOUNT.test(part) && claims[i]?.raw === part))
    return "Write each dollar amount in full, without extra claims on the calculation line.";
  const inputs = claims.slice(0, -1);
  const output = claims.at(-1);
  const cents = (value) => Math.round(value * 100);
  const computed = inputs.reduce((sum, input, index) => sum + (index === 0 || total ? 1 : -1) * cents(input.value), 0);
  if (!output || computed !== cents(output.value))
    return "The calculation does not match its result.";
  return calculationSourceError(metric, claims, run);
}
function calculationSourceError(metric, claims, run) {
  const inputs = claims.slice(0, -1);
  const context = new Set([metric]);
  const conflict = run.context.records.some((record) => (!record.verified || record.supersededBy !== null) && recordStates(record, run).some((state) => claims.some((claim) => sameClaim(claim, context, state))));
  if (conflict)
    return "Check the conflicting amount against your proof records.";
  const supported = run.context.cited.some(({ text: source }) => {
    const amounts = statesIn(source, run).filter((state) => state.unit === "usd" && state.context.has(metric));
    return inputs.every((claim) => {
      const index = amounts.findIndex((state) => state.value === claim.value);
      if (index < 0)
        return false;
      amounts.splice(index, 1);
      return true;
    });
  });
  return supported ? null : "Cite one source that supports each amount for the same measure.";
}
function recordCovers(passage, record, run) {
  const words = new Set(contentWords(passage));
  if (words.size === 0)
    return false;
  const claim = new Set(contentWords(record.claim));
  const shared = [...words].filter((word) => claim.has(word)).length;
  return shared >= 3 && shared / words.size >= 0.5 || inText(passage, record.claim, run.haystacks);
}
function passageVerdict(passage, run) {
  const normalized = normalizeText(passage).trim();
  const quoted = /^(?:[^"]*\b(?:says?|said|writes?|wrote|explains?|explained)\s+)?"([^"]+)"[.!?]?$/.exec(normalized)?.[1] ?? normalized;
  if (quoted && run.facts.some((text) => normalizeText(text).includes(quoted)))
    return { kind: "proven" };
  const matching = run.context.records.filter((record) => recordCovers(passage, record, run));
  if (matching.some((record) => record.verified && !record.supersededBy))
    return { kind: "proven" };
  if (run.texts.some((text) => inText(passage, text, run.haystacks)))
    return { kind: "proven" };
  return matching.length ? { kind: "unverified" } : { kind: "missing" };
}

// ../../src/features/draft-checks/proof.ts
var FIRST_PERSON = /\b(?:we|our|us|my|i)\b/i;
var OUTCOME = /\b(?:helped|increased|reduced|cut|grew|saved|doubled|tripled|halved|improved|boosted|raised|lowered|won|achieved|delivered|generated|served|trained|certified|guided|taught|booked|sold|ranked)\b/i;
var QUOTED_VOICE = /\b(?:i|we)\b|["“”]/i;
function message(subject, verdict, fix = "Add a proof record on Experience") {
  if (verdict.kind === "superseded")
    return `Needs proof: ${subject} states a value the owner replaced. The current record says: "${verdict.replacement.slice(0, 160)}".`;
  if (verdict.kind === "unverified")
    return `Needs proof: ${subject} matches only an unverified proof record. The owner must verify it on Experience before the draft uses it.`;
  return `Needs proof: ${subject} is not in a verified proof record, a source cited in the brief or the page being updated. ${fix}, cite a source, or remove it.`;
}
function blockquoteLine(line, text, run) {
  const quote = text.replace(/^\s*>\s?/, "").trim();
  if (quote.split(/\s+/).length < 8)
    return proseLine(line, text, run);
  const covered = numericClaims(quote).map((claim) => coverKey(line.number, claim.raw));
  const verdict = passageVerdict(quote, run);
  if (verdict.kind === "proven")
    return { findings: [], covered };
  const fix = "Quote the owner's story exactly from its proof record, add one on Experience";
  return {
    covered,
    findings: [
      finding("needs_proof", "fix", line.number, quote, message("this quoted story", verdict, fix))
    ]
  };
}
function markerFindings(line, text) {
  return [...text.matchAll(PROOF_MARKER)].map((marker) => finding("needs_proof", "fix", line.number, excerptAround(text, marker.index, marker[0].length), `Needs proof: the writer could not support "${(marker[1] ?? "").trim() || "this passage"}". Add a proof record on Experience or answer the owner questions, then replace the marker.`));
}
function firstPersonOutcomes(body) {
  return sentences(body).filter(({ text }) => FIRST_PERSON.test(text) && OUTCOME.test(text));
}
function recommendedWindows(body) {
  return sentences(body).filter(({ text }) => /^(?:for [^,]{1,65},\s*)?(?:use|record|track|save|wait|compare|review|measure|check|monitor|allow|collect|look at|start with)\b/i.test(text) && !/^save\s+\d/i.test(text) && !OUTCOME.test(text) && !/\b(?:will|was|were|takes?|took|lasts?|guarantee\w*|within|rose|fell|saves|faster|more than|than before|shipped|can deliver)\b/i.test(text));
}
function numericFindings(line, body, claims, run) {
  const findings = [];
  const error = calculationError(line.text, claims, run);
  if (error !== undefined)
    return error ? [finding("needs_proof", "fix", line.number, body, error)] : [];
  const reviewed = run.reviewed.get(line.number);
  const windows = run.context.assigned?.length ? recommendedWindows(body) : [];
  for (const claim of claims) {
    if (reviewed?.has(claim.index))
      continue;
    const allowAssigned = windows.some(({ index, text }) => claim.index >= index && claim.index < index + text.length);
    const verdict = numericVerdict(claim, claimContext(body, claim), run, allowAssigned);
    if (verdict.kind === "proven")
      continue;
    const excerpt = excerptAround(body, claim.index, claim.raw.length);
    findings.push(finding("needs_proof", "fix", line.number, excerpt, message(`"${claim.raw}"`, verdict)));
  }
  return findings;
}
function outcomeFindings(line, body, claims, run) {
  const findings = [];
  for (const sentence of firstPersonOutcomes(body)) {
    const end = sentence.index + sentence.text.length;
    const numeric = claims.some((claim) => claim.index >= sentence.index && claim.index < end);
    if (numeric)
      continue;
    const verdict = passageVerdict(sentence.text, run);
    if (verdict.kind === "proven")
      continue;
    findings.push(finding("needs_proof", "fix", line.number, sentence.text, message("this first-person outcome", verdict)));
  }
  return findings;
}
function proseLine(line, text, run, outcomes = true) {
  const body = claimBody(text);
  const claims = numericClaims(body);
  const findings = [
    ...markerFindings(line, text),
    ...numericFindings(line, body, claims, run),
    ...outcomes ? outcomeFindings(line, body, claims, run) : []
  ];
  return { findings, covered: claims.map((claim) => coverKey(line.number, claim.raw)) };
}
function proofChecks(lines, context, business) {
  const run = {
    ...proofEvidence(context, business?.facts ?? [], business?.unnamedFacts ?? []),
    reviewed: business?.reviewed ?? new Map
  };
  const results = lines.filter((line) => line.prose && line.text.trim()).map((line) => {
    const text = claimLineText(line.text);
    if (/^\s*>/.test(text) && QUOTED_VOICE.test(text))
      return blockquoteLine(line, text, run);
    return proseLine(line, text, run, !/^\s*>/.test(text));
  });
  return {
    findings: results.flatMap((result) => result.findings),
    covered: new Set(results.flatMap((result) => result.covered))
  };
}

// ../../src/features/draft-checks/prose.ts
var DASH_CLASS = `[${String.fromCharCode(8212, 8211, 8210, 8213, 65112, 11834, 11835)}]`;
var DASHES = new RegExp(`(?<!\\p{N}\\s?)${DASH_CLASS}|${DASH_CLASS}(?!\\s?\\p{N})`, "u");
var ASCII_DASH = /(?<=[\p{L}\p{N},)"'’”])(?: - | -- |--)(?=[\p{L}"'‘“(])|(?<=\p{L}) - (?=\p{N})/u;
var STOCK_PHRASES = [
  {
    pattern: /\bin today'?s (?:fast[- ]paced|digital|modern|ever[- ]changing|competitive) (?:world|age|landscape|era|market)\b/i,
    severity: "fix",
    message: "Stock opener. Start with the reader's actual problem or the answer."
  },
  {
    pattern: /\bever[- ]evolving\b/i,
    severity: "consider",
    message: "Filler. Say what changed and when."
  },
  {
    pattern: /\bdelv(?:e|es|ing)\b/i,
    severity: "consider",
    message: "An overused stock word. Use a plain verb such as look at or explain."
  },
  { pattern: /\btapestry\b/i, severity: "consider", message: "Inflated image. Be literal." },
  {
    pattern: /\btestament\b/i,
    severity: "consider",
    message: "Inflated word. State the evidence instead."
  },
  {
    pattern: /\bpivotal\b/i,
    severity: "consider",
    message: 'Stock word. Use "important" or say what it decides.'
  },
  {
    pattern: /\blandscapes?\b/i,
    severity: "consider",
    message: "Vague metaphor. Name the market, field or options you mean."
  },
  {
    pattern: /\brobust(?:ly|ness)?\b/i,
    severity: "consider",
    message: "Unearned claim. Say what it withstands or how well it works."
  },
  {
    pattern: /\bleverag(?:e|es|ed|ing)\b/i,
    severity: "consider",
    message: 'Jargon. Use "use".'
  },
  {
    pattern: /\butili[sz](?:e|es|ed|ing|ation)\b/i,
    severity: "consider",
    message: 'Inflated verb. Use "use".'
  },
  {
    pattern: /\b(?:realm|multifaceted|holistic|synergy|meticulous(?:ly)?)\b/i,
    severity: "consider",
    message: "Stock vocabulary. Replace it with the concrete thing you mean."
  },
  {
    pattern: /\bunlock(?:ing)? (?:the|your) (?:full )?(?:power|potential|secrets)\b/i,
    severity: "fix",
    message: "Marketing cliche. Name the concrete result."
  },
  {
    pattern: /\bgame[- ]chang(?:er|ing)\b/i,
    severity: "consider",
    message: "Hype word. Show the difference instead."
  },
  {
    pattern: /\blook no further\b/i,
    severity: "fix",
    message: "Ad copy. Cut it."
  },
  {
    pattern: /\bit(?:'s| is) (?:important|worth|crucial) (?:to note|noting|to remember)\b/i,
    severity: "consider",
    message: "Throat-clearing. State the point directly."
  },
  {
    pattern: /\bin conclusion\b/i,
    severity: "consider",
    message: "Signposted ending. End on the consequence or next decision."
  },
  {
    pattern: /\bnavigat(?:e|ing) the (?:complexities|intricacies|world)\b/i,
    severity: "consider",
    message: "Vague metaphor. Name the specific difficulty."
  },
  {
    pattern: /\bseamless(?:ly)?\b/i,
    severity: "consider",
    message: "Unearned claim. Describe what actually happens."
  },
  {
    pattern: /\belevate your\b/i,
    severity: "consider",
    message: "Marketing phrase. Say what improves and by how much."
  },
  {
    pattern: /\bembark on\b/i,
    severity: "consider",
    message: "Inflated verb. Use start or begin."
  },
  {
    pattern: /\b(?:revolutioniz|revolutionis)(?:e|es|ing)\b/i,
    severity: "consider",
    message: "Hype word. Show the change."
  },
  {
    pattern: /\bcutting[- ]edge\b/i,
    severity: "consider",
    message: "Empty modifier. Name the capability."
  },
  {
    pattern: /\bwhether you'?re an? .{1,40}? or an? .{1,40}?,/i,
    severity: "consider",
    message: "Generic audience hedge. Write for the one reader this page serves."
  },
  {
    pattern: /\b(?:let'?s|we'?ll) (?:explore|take a (?:closer|deep) look|unpack)\b/i,
    severity: "consider",
    message: "Narrated transition. Go straight to the content."
  },
  {
    pattern: /\bin this (?:article|blog post|post)\b/i,
    severity: "consider",
    message: "Chatbot phrase. Cut it and state the point."
  },
  {
    pattern: /\blet'?s (?:dive|jump|get) (?:right )?(?:in|into it|started)\b/i,
    severity: "consider",
    message: "Chatbot phrase. Cut it; the next sentence can start the content."
  },
  {
    pattern: /\b(?:without further ado|i hope this helps|great question|feel free to)\b/i,
    severity: "consider",
    message: "Chatbot phrase. Cut it."
  },
  {
    pattern: /(?:^|[.!?]\s+)(?:moreover|furthermore|additionally),/i,
    severity: "consider",
    message: "Stacked transition. Cut the connector; the sentence follows on its own."
  },
  {
    pattern: /\bat the end of the day\b/i,
    severity: "consider",
    message: "Filler idiom."
  }
];
var EMPTY_CONTRAST = /\b(?:(?:it'?s|this is|that'?s|they'?re) not|isn'?t|is not|aren'?t|are not) (?:just|only|merely) (?:about )?[^.?!]{1,60}?[,;:] (?:it'?s|they'?re|but|it is)\b/i;
var NOT_JUST_BUT = /\bnot (?:just|only|merely|simply) [^.?!]{1,80}?\bbut(?: also)?\b/i;
var TEMPLATE_HEADINGS = /^(?:conclusion|final thoughts|in summary|summary|wrapping up|key takeaways|the bottom line|closing thoughts|introduction)$/i;
var dashRule = ({ text, scan, line }) => {
  const at = scan.search(DASHES);
  if (at >= 0)
    return [
      finding("em_dash", "fix", line, excerptAround(text, at, 1), "Replace the dash with a comma, colon or separate sentence.")
    ];
  const ascii = /^\s*\|/.test(text) ? null : ASCII_DASH.exec(scan);
  return ascii ? [
    finding("em_dash", "consider", line, excerptAround(text, ascii.index, ascii[0].length), "A hyphen used as a dash. Replace it with a comma, colon or separate sentence.")
  ] : [];
};
var headingRule = ({ text, line }) => {
  const heading = /^#{1,6}\s+(.+?)\s*#*$/.exec(text)?.[1];
  if (!heading || !TEMPLATE_HEADINGS.test(heading.replace(/[:.!]$/, "").trim()))
    return [];
  return [
    finding("template_heading", "consider", line, text.trim(), "Template heading. Name what this section actually tells the reader.")
  ];
};
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function wholeWord(term) {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`, "iu");
}
function phraseRule(allow) {
  const allowed = allow.map((term) => term.trim()).filter(Boolean).map(wholeWord);
  return ({ text, scan, line }) => STOCK_PHRASES.flatMap((phrase) => {
    const match = phrase.pattern.exec(scan);
    if (!match || allowed.some((pattern) => pattern.test(match[0])))
      return [];
    const offset = match[0].length - match[0].replace(/^[.!?\s]+/, "").length;
    return [
      finding("stock_phrase", phrase.severity, line, excerptAround(text, match.index + offset, match[0].length - offset), phrase.message)
    ];
  });
}
var contrastRule = ({ text, scan, line }) => {
  const empty = EMPTY_CONTRAST.exec(scan);
  if (empty)
    return [
      finding("empty_contrast", "consider", line, excerptAround(text, empty.index, empty[0].length), "Not-just-X-it's-Y framing. State the actual claim once.")
    ];
  const notJust = NOT_JUST_BUT.exec(scan);
  return notJust ? [
    finding("empty_contrast", "consider", line, excerptAround(text, notJust.index, notJust[0].length), 'Not-just-X-but-Y framing. Cut "not just ... but" and state the second part as the claim.')
  ] : [];
};
function avoidedTerms(avoid) {
  return avoid.flatMap((entry) => [...entry.matchAll(/["“']([^"”']{2,40})["”']/g)].flatMap((match) => match[1] ? [match[1].trim()] : []));
}
function avoidRule(terms) {
  const patterns = terms.map((term) => ({ term, pattern: wholeWord(term) }));
  return ({ text, line }) => patterns.flatMap(({ term, pattern }) => {
    const match = pattern.exec(text);
    return match ? [
      finding("avoided_term", "fix", line, excerptAround(text, match.index, match[0].length), `The business profile asks to avoid "${term}".`)
    ] : [];
  });
}
function maskQuotes(text) {
  return text.replace(/"[^"\n]{1,600}"|“[^”\n]{1,600}”/g, (quoted) => " ".repeat(quoted.length));
}
function proseChecks(lines, avoid, allow = []) {
  const rules = [dashRule, headingRule, phraseRule(allow), contrastRule];
  const avoided = avoidRule(avoidedTerms(avoid));
  return lines.filter((line) => line.prose && line.text.trim() && !/^\s*>/.test(line.text)).flatMap((line) => {
    const entry = { text: line.text, scan: maskQuotes(line.text), line: line.number };
    return [...rules.flatMap((rule) => rule(entry)), ...avoided(entry)];
  });
}

// ../../src/features/draft-checks/answer-first.ts
var ANSWER_WORDS = 40;
var STOP_WORDS = new Set("the and for with your you are how what why when who which best guide from into that this does can should".split(" "));
function stems(text) {
  return new Set((text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).filter((word) => !STOP_WORDS.has(word)).map((word) => word.slice(0, 5)));
}
var ROADMAP = /\b(?:in this (?:guide|article|post)|we(?:'ll| will) (?:cover|look|explore|walk|show)|let'?s|read on|keep reading|below,? (?:we|you'll))\b/i;
function sentencesOf(text) {
  return text.split(/(?<=[.!?])\s+(?=[\p{Lu}\p{N}"“(])/u).filter((sentence) => sentence.trim());
}
function isStatement(sentence) {
  return !sentence.trim().endsWith("?") && !ROADMAP.test(sentence);
}
function splitAtAnswerWindow(sentences) {
  let position = 0;
  const opening = [];
  const later = [];
  for (const sentence of sentences) {
    (position < ANSWER_WORDS ? opening : later).push(sentence);
    position += countWords(sentence);
  }
  return { opening, later };
}
var COUNTED_TITLE = /^\s*(?:the\s+)?\d{1,3}\s|\b(?:top|best)\b/i;
var NAMED_PICK = /\b(?:top pick|best overall|our pick|the winner|is the best|comes out on top|number one)\b|\*\*[^*]+\*\*|\s\p{Lu}[\p{L}\p{N}]+/u;
function answerFirst(intro, title) {
  const [first] = intro;
  const wanted = stems(title ?? "");
  if (!first || wanted.size === 0)
    return [];
  const shared = (sentence) => [...stems(sentence)].filter((stem) => wanted.has(stem)).length;
  const { opening, later } = splitAtAnswerWindow(sentencesOf(stripLinks(intro.map((line) => line.text).join(" "))));
  const answers = opening.filter(isStatement);
  const listicle = COUNTED_TITLE.test(title ?? "");
  if (listicle && answers.some((sentence) => NAMED_PICK.test(sentence)))
    return [];
  const candidate = wanted.size >= 2 ? later.find((sentence) => isStatement(sentence) && shared(sentence) >= 2) : undefined;
  const offTopic = !listicle && answers.every((sentence) => shared(sentence) === 0) && candidate;
  if (answers.length > 0 && !offTopic)
    return [];
  return [
    finding("answer_first", "consider", first.number, (opening[0] ?? "").slice(0, 200), candidate ? `The first 40 words do not answer the question. Move this sentence up: "${candidate.trim().slice(0, 200)}"` : "The first 40 words ask a question or describe the article instead of answering it. Open with the answer in one sentence.")
  ];
}

// ../../src/features/draft-checks/sections.ts
function looseSlug(text) {
  return text.toLowerCase().replace(/\{#[^}]*\}/g, "").replace(/[^\p{L}\p{N}]+/gu, "");
}
function anchorTargets(headings) {
  const targets = new Set;
  for (const heading of headings) {
    targets.add(looseSlug(heading.text));
    const custom = /\{#([^}]+)\}/.exec(heading.text)?.[1];
    if (custom)
      targets.add(looseSlug(custom));
  }
  return targets;
}
function wordsOf(text) {
  return text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}
function closestHeading(anchor, headings) {
  const wanted = new Set(wordsOf(anchor));
  let best;
  let bestScore = 0;
  for (const heading of headings.filter((entry) => entry.level >= 2)) {
    const score = wordsOf(heading.text).filter((word) => wanted.has(word)).length;
    if (score > bestScore) {
      best = heading;
      bestScore = score;
    }
  }
  return best;
}
function githubSlug(text) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").trim().replace(/\s+/g, "-");
}
function decodedAnchor(raw) {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
var ANCHOR_LINK = /(?<!!)\[([^[\]]{1,300})\]\(\s*#([^)\s]{1,300})\s*\)/g;
function roadmapFix(anchor, headings) {
  const closest = closestHeading(anchor, headings);
  return closest ? `Point it at "#${githubSlug(closest.text)}" for the heading "${closest.text}", or remove it.` : "Link to a heading that exists, or remove it.";
}
var CHROME_ANCHORS = new Set([
  "top",
  "main",
  "content",
  "contents",
  "maincontent",
  "toc",
  "tableofcontents"
]);
function roadmapLinks(intro, headings) {
  const targets = anchorTargets(headings);
  return intro.filter((line) => line.prose && !/^\s*>/.test(line.text)).flatMap((line) => [...line.text.matchAll(ANCHOR_LINK)].flatMap((match) => {
    const anchor = decodedAnchor(match[2] ?? "");
    const slug = looseSlug(anchor);
    if (targets.has(slug) || CHROME_ANCHORS.has(slug))
      return [];
    return [
      finding("roadmap_link", "fix", line.number, match[0], `This link points to "#${anchor}", but no heading in the draft has that anchor. ${roadmapFix(anchor, headings)}`)
    ];
  }));
}
var FIELD_LABEL = /^\s*(?:[-+]\s+)?(verdict|best for|trade-?offs?|price|pricing|cost)\s*:/i;
var REQUIRED_FIELDS = [
  { key: "verdict", label: "Verdict" },
  { key: "best for", label: "Best for" },
  { key: "trade-off", label: "Trade-off" }
];
function fieldKey(raw) {
  const label = raw.toLowerCase();
  return label.startsWith("trade") ? "trade-off" : label;
}
function sectionBodies(lines, headings) {
  return headings.filter((heading) => heading.level >= 2).map((heading) => {
    const end = headings.find((next) => next.line > heading.line && next.level <= heading.level)?.line ?? Infinity;
    const body = lines.filter((line) => line.prose && line.number > heading.end && line.number < end);
    const fields = new Set(body.flatMap((line) => FIELD_LABEL.exec(line.text.replace(/[*_]/g, ""))?.[1] ?? []).map(fieldKey));
    return { heading, fields };
  });
}
function comparisonFields(lines, headings) {
  const sections = sectionBodies(lines, headings);
  const levels = new Set(sections.filter((section) => section.fields.size > 0).map((section) => section.heading.level));
  return sections.filter((section) => levels.has(section.heading.level) && (section.fields.size > 0 || /^\d{1,3}[.)]\s/.test(section.heading.text))).flatMap(({ heading, fields }) => {
    const missing = REQUIRED_FIELDS.filter((field) => !fields.has(field.key));
    if (!missing.length)
      return [];
    return [
      finding("comparison_field", "consider", heading.line, headingMarkdown(heading), `This comparison item has no ${missing.map((field) => `"${field.label}"`).join(" or ")} line. Add ${missing.map((field) => `"${field.label}: ..."`).join(" and ")} so the block stands on its own.`)
    ];
  });
}

// ../../src/features/draft-checks/structure.ts
var INTRO_WORDS = 120;
var TITLE_MIN = 30;
var TITLE_MAX = 60;
function frontMatter(lines) {
  if (lines[0]?.text.trim() !== "---")
    return { title: null, end: 0 };
  let title = null;
  for (const line of lines.slice(1)) {
    if (line.text.trim() === "---")
      return { title, end: line.number };
    const value = /^title:\s*(.+?)\s*$/i.exec(line.text)?.[1]?.replace(/^["']|["']$/g, "");
    if (value && !title)
      title = { text: value, line: line.number };
  }
  return { title: null, end: 0 };
}
function titleFindings(lines, titles, front) {
  if (titles.length === 0 && front.title)
    return [];
  if (titles.length === 0)
    return [
      finding("heading_structure", "consider", 1, lines.find((line) => line.text.trim())?.text.trim() ?? "", "No H1 title found. Start the article with one '# ' title unless the CMS supplies it.")
    ];
  return titles.slice(1).map((extra) => finding("heading_structure", "fix", extra.line, headingMarkdown(extra), "More than one H1. Use '## ' for sections."));
}
function titleLength(title) {
  const length = title?.text.length ?? 0;
  if (!title || length >= TITLE_MIN && length <= TITLE_MAX)
    return [];
  return [
    finding("title_length", "consider", title.line, title.text, `The title is ${length} characters. Rewrite it to about 40 to 55 characters with the main keyword first.`)
  ];
}
function headingSkips(headings) {
  const findings = [];
  let previous = headings[0]?.level ?? 0;
  for (const heading of headings.slice(1)) {
    if (heading.level > previous + 1)
      findings.push(finding("heading_skip", "consider", heading.line, headingMarkdown(heading), `This H${heading.level} follows an H${previous}. Make it "${"#".repeat(previous + 1)} ${heading.text}" or add the missing H${previous + 1} above it.`));
    previous = heading.level;
  }
  return findings;
}
var QUESTION_START = /^(?:how|what|why|when|where|which|who|can|should|is|are|do|does|will|could|would)\b/i;
function questionHeading(headings) {
  const sections = headings.filter((heading) => heading.level >= 2);
  const asks = sections.some((heading) => heading.text.endsWith("?") || QUESTION_START.test(heading.text));
  const [first] = sections;
  if (!first || asks)
    return [];
  return [
    finding("question_heading", "consider", first.line, headingMarkdown(first), `No heading asks the reader's question. Rename a section such as "${first.text}" as the question a searcher types, ending in "?", and answer it in the first one or two sentences below.`)
  ];
}
function isIntroText(line) {
  return line.prose && line.text.trim() !== "" && !/^\s*(?:>|!\[|\||<)/.test(line.text);
}
function introLines(lines, headings, start) {
  const stop = headings.find((heading) => heading.line > start)?.line ?? Infinity;
  return lines.filter((line) => line.number > start && line.number < stop).filter(isIntroText);
}
function longIntro(intro) {
  const text = stripLinks(intro.map((line) => line.text).join(" "));
  const words = countWords(text);
  const [first] = intro;
  if (!first || words <= INTRO_WORDS)
    return [];
  return [
    finding("slow_opening", "consider", first.number, text.slice(0, 160), `The introduction runs ${words} words before the first section. Cut it to 80 to 120 words: keep the answer and the reason to read, and move background into a section.`)
  ];
}
function structureChecks(lines) {
  const headings = headingsOf(lines);
  const titles = headings.filter((heading) => heading.level === 1);
  const front = frontMatter(lines);
  const title = front.title ?? (titles[0] ? { text: titles[0].text, line: titles[0].line } : null);
  const intro = introLines(lines, headings, titles[0]?.end ?? front.end);
  return [
    ...titleFindings(lines, titles, front),
    ...titleLength(title),
    ...headingSkips(headings),
    ...questionHeading(headings),
    ...longIntro(intro),
    ...answerFirst(intro, title?.text ?? null),
    ...roadmapLinks(intro, headings),
    ...comparisonFields(lines, headings)
  ];
}

// ../../src/features/draft-checks/coverage-deadlines.ts
var LIMIT = /\b(?:cannot|can['’]t|does not|do not|will not|won['’]t|never)\s+(?:retroactively\s+)?(?:include|cover|fill|capture|recover|restore|retrieve|reconstruct|contain)\b/i;
var ONLY_COVERED = /\b(?:(?:can\s+)?only\s+(?:include|cover|capture|recover|restore|retrieve|contain)|(?:includes?|covers?|captures?|retrieves?|contains?)\s+only)\b/i;
var TIMING = /\bbefore\b/i;
var REQUIRED = /\b(?:must|have to|needs? to|required|should|can only|deadline|due)\b/i;
var OPTIONAL = /\b(?:can|could|may|might|optionally)\b/i;
var DIRECTIVE = /\b(?:must|have to|needs? to|required to|can only)\s+(?:be\s+)?([\p{L}]+)/iu;
var COMPLETION = /^(?:complete|completed|finish|finished|perform|performed)$/i;
var NEGATED = /\b(?:do not|don't|must not|need not|does not|no need|never|cannot|can't)\b/i;
var RECORD_SCOPE = /\b(?:from|collected|recorded|created|dated|captured|logged|measured|(?:only|just)\s+(?:the\s+)?(?:records?|entries|data|history|files?|results?|events?|transactions?))\s*$/i;
var SUBJECT_END = /\b(?:depend\w*|is|are|was|were|that|which|at|from|of|via)\b/i;
function before(statement) {
  const parts = statement.split(TIMING, 2);
  const [first = "", rest] = parts;
  if (!rest)
    return;
  if (first.trim())
    return { action: first.trim(), event: rest.split(/[,:;.!?]/, 1)[0] ?? "" };
  const [event, action] = rest.split(/[,;]/, 2);
  return event && action ? { action: action.trim(), event } : undefined;
}
function normalizedEvent(text) {
  return [...metricWords(text)].map((word) => word.replace(/^(?:beginning|began|begun)$/, "begin")).map((word) => word.replace(/^(?:stopping|stopped)$/, "stop").replace(/(?:ing|ed)$/, "")).filter((word) => !/^(?:start|begin|began|begun|commenc|your|already)$/.test(word));
}
function sameEvent(left, right) {
  const dates = (event) => event.match(/\d+/g)?.join(" ") ?? "";
  if (dates(left) !== dates(right))
    return false;
  const a = normalizedEvent(left);
  const b = normalizedEvent(right);
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  const ending = (words) => words.some((word) => /^(?:stop|end|close)$/.test(word));
  if (ending(a) !== ending(b))
    return false;
  const vocabulary = new Set(longer);
  return shorter.length >= Math.min(2, longer.length) && shorter.length > 0 && shorter.every((word) => vocabulary.has(word));
}
function coverageLimit(statement) {
  const after = LIMIT.exec(statement);
  const limit = after ?? ONLY_COVERED.exec(statement);
  if (!limit)
    return;
  const tail = statement.slice(limit.index + limit[0].length);
  const event = (after ? /\bafter\s+([^,;.!?]+)/i : /\bbefore\s+([^,;.!?]+)/i).exec(tail)?.[1];
  const subject = statement.slice(0, limit.index).split(SUBJECT_END, 1)[0] ?? "";
  const action = [...actionTerms(subject)].at(-1);
  return action && event ? { action, event } : undefined;
}
function actionTerms(action) {
  return metricWords(action.replace(/\b(?:data|history|record|records|result|results)\b/gi, ""));
}
function sameAction(left, right) {
  const rightTerms = actionTerms(right);
  return [...actionTerms(left)].some((word) => rightTerms.has(word));
}
function explicitlySupports(source, draft, bounded) {
  if (!sameEvent(source.event, draft.event) || !sameAction(source.action, bounded.action))
    return false;
  const action = normalizeText(source.action);
  if (NEGATED.test(action) || LIMIT.test(action) || ONLY_COVERED.test(action) || RECORD_SCOPE.test(action))
    return false;
  const firstWord = action.match(/^\s*(?:please\s+)?([\p{L}]+)/u)?.[1] ?? "";
  const operation = actionTerms(bounded.action);
  const verb = DIRECTIVE.exec(action)?.[1] ?? "";
  const requiredVerb = verb.replace(/(?:ing|ed)$/, "");
  return operation.has(firstWord) || operation.has(requiredVerb) || COMPLETION.test(verb) || /\b(?:deadline|due)\b/i.test(action);
}
function inspectEvidence(passages) {
  const text = new Set(passages);
  const statements = [...text].flatMap((passage) => sentences(passage).map(({ text }) => text));
  return {
    limits: statements.map(coverageLimit).filter((limit) => limit !== undefined),
    timing: statements.map(before).filter((relation) => relation !== undefined)
  };
}
function unsupported(text, evidence) {
  return sentences(text).flatMap(({ text: statement }) => {
    const draft = before(statement);
    if (!draft || NEGATED.test(draft.action) || RECORD_SCOPE.test(draft.action) || ONLY_COVERED.test(draft.action))
      return [];
    if (OPTIONAL.test(draft.action) && !REQUIRED.test(draft.action))
      return [];
    const bounded = evidence.limits.find((limit) => sameAction(limit.action, draft.action) && sameEvent(limit.event, draft.event));
    if (!bounded || evidence.timing.some((source) => explicitlySupports(source, draft, bounded)))
      return [];
    return [statement];
  });
}
function coverageDeadlineChecks(lines, citedPassages) {
  if (!citedPassages.length)
    return [];
  const candidates = lines.filter(({ prose, text }) => prose && TIMING.test(text));
  if (!candidates.length)
    return [];
  const evidence = inspectEvidence(citedPassages);
  return candidates.flatMap(({ number, text }) => unsupported(claimBody(claimLineText(text)), evidence).map((passage) => finding("unsupported_action_deadline", "fix", number, passage, "The sources describe what the action can cover. Verify a source that states when to take the action, or describe the coverage limit separately.")));
}

// ../../src/features/draft-checks/version.ts
var DRAFT_CHECKS_VERSION = "draft-checks/2";

// ../../src/features/draft-checks/checks.ts
var FINDING_LIMIT = 60;
function coverage(context) {
  const checked = ["prose", "structure", "link_format"];
  const skipped = [];
  if (context.siteOrigin && (context.knownUrls?.length ?? 0) > 0)
    checked.push("internal_links");
  else
    skipped.push({
      check: "internal_links",
      reason: "No saved site inventory, so site links were not compared with known pages."
    });
  if ((context.learned?.length ?? 0) > 0)
    checked.push("learned_voice");
  if (context.comparison)
    checked.push("comparison");
  if (context.proof)
    checked.push("needs_proof");
  else
    skipped.push({
      check: "needs_proof",
      reason: "No proof records, brief sources or current page were available to trace claims to."
    });
  const hasSources = (context.sources?.length ?? 0) > 0;
  const hasFacts = (context.business?.facts.length ?? 0) > 0;
  if (hasFacts)
    checked.push("business_facts");
  else
    skipped.push({
      check: "business_facts",
      reason: context.business ? "This project has no kept business facts yet." : "A saved project is needed to check against its business facts."
    });
  if (hasSources)
    checked.push("numbers_and_quotes");
  else
    skipped.push({
      check: "numbers_and_quotes",
      reason: "No brief, source, material or site text was available to compare against."
    });
  if (hasSources)
    checked.push("verbatim_overlap");
  else
    skipped.push({
      check: "verbatim_overlap",
      reason: "No research or site text was available to compare against."
    });
  return { checked, skipped };
}
function bySeverityThenLine(left, right) {
  return Number(left.severity === "consider") - Number(right.severity === "consider") || left.line - right.line;
}
function checkDraft(markdown, context = {}) {
  const lines = splitLines(markdown);
  const sources = context.sources ?? [];
  const facts = context.business?.facts.map((fact) => fact.text) ?? [];
  const business = businessFactChecks(lines, context.business, context.siteOrigin);
  const proof = context.proof ? proofChecks(lines, context.proof, {
    facts,
    unnamedFacts: business.unnamedFacts,
    reviewed: business.reviewed
  }) : null;
  const passages = [...sources.map((source) => source.text), ...facts];
  const deadlineEvidence = sources.filter(({ kind }) => kind === "own_site" || kind === "research").map(({ text }) => text);
  const covered = new Set([...business.covered, ...proof?.covered ?? []]);
  const findings = [
    ...structureChecks(lines),
    ...proseChecks(lines, context.avoid ?? [], context.allow ?? []),
    ...learnedChecks(lines, context.learned ?? []),
    ...linkChecks(lines, context.siteOrigin, context.knownUrls ?? []),
    ...proof?.findings ?? [],
    ...business.findings,
    ...coverageDeadlineChecks(lines, deadlineEvidence),
    ...context.comparison ? comparisonChecks(lines, { ...context.comparison, siteOrigin: context.siteOrigin ?? null }) : [],
    ...sources.length ? [...evidenceChecks(lines, passages, covered), ...overlapChecks(lines, sources)] : []
  ].sort(bySeverityThenLine);
  const kept = findings.slice(0, FINDING_LIMIT);
  return {
    version: DRAFT_CHECKS_VERSION,
    counts: {
      fix: findings.filter((entry) => entry.severity === "fix").length,
      consider: findings.filter((entry) => entry.severity === "consider").length
    },
    findings: kept,
    truncated: kept.length < findings.length,
    ...coverage(context)
  };
}
// ../draft-check/package.json
var package_default = {
  name: "@kitecraft/draft-check",
  version: "0.1.0",
  description: "Deterministic checks for Markdown drafts: stock phrases, empty contrasts, template headings, heading structure, slow openings, dashes and malformed links.",
  keywords: [
    "content",
    "editing",
    "lint",
    "markdown",
    "writing"
  ],
  license: "MIT",
  bin: {
    "draft-check": "dist/bin.js"
  },
  files: [
    "dist",
    "README.md",
    "LICENSE"
  ],
  type: "module",
  exports: {
    ".": "./dist/index.js"
  },
  scripts: {
    build: "bun build ./src/bin.ts --target=node --format=esm --outfile=dist/bin.js && bun build ./src/index.ts --target=node --format=esm --outfile=dist/index.js"
  },
  engines: {
    node: ">=20"
  }
};

// ../draft-check/src/cli.ts
var USAGE = `Usage: draft-check [file] [--json] [--site <url>]

Checks a Markdown draft for stock phrases, empty contrasts, template headings,
heading structure, slow openings, dashes and malformed links.
Reads the file, or standard input when the file is omitted or is "-".

Options:
  --json         Print the full report as JSON.
  --site <url>   Your site address. Lists links that point at it.
  -h, --help     Show this help.
  -v, --version  Show the version.

Exit codes: 0 no findings to fix, 1 at least one finding to fix, 2 usage or input error.
It is not an AI detector and not a quality score.`;
function siteAddress(value) {
  if (!value || value.startsWith("-"))
    return { error: "--site needs a value, for example --site example.com" };
  return siteAddressOrigin(value) ?? { error: `Invalid site address: ${value}` };
}
function parseArgs(argv) {
  if (argv.some((arg) => arg === "-h" || arg === "--help"))
    return { kind: "help" };
  if (argv.some((arg) => arg === "-v" || arg === "--version"))
    return { kind: "version" };
  const files = [];
  let site = null;
  for (let index = 0;index < argv.length; index++) {
    const arg = argv[index] ?? "";
    if (arg === "--json")
      continue;
    if (arg === "--site" || arg.startsWith("--site=")) {
      const parsed = siteAddress(arg === "--site" ? argv[++index] : arg.slice("--site=".length));
      if (typeof parsed !== "string")
        return { kind: "error", message: parsed.error };
      site = parsed;
    } else if (arg.startsWith("-") && arg !== "-")
      return { kind: "error", message: `Unknown option: ${arg}` };
    else
      files.push(arg);
  }
  if (files.length > 1)
    return { kind: "error", message: "Pass at most one file." };
  const file = files[0] ?? "-";
  return { kind: "run", file: file === "-" ? null : file, json: argv.includes("--json"), site };
}
function formatText(source, markdown, site) {
  const report = checkDraft(markdown, site ? { siteOrigin: site } : {});
  const lines = [source];
  for (const entry of report.findings) {
    lines.push(`  ${source}:${entry.line}  ${entry.severity.padEnd(8)} ${entry.rule}`);
    lines.push(`    ${entry.message}`);
    if (entry.excerpt)
      lines.push(`    > ${entry.excerpt}`);
  }
  if (report.truncated)
    lines.push(`  Showing the first ${report.findings.length} findings.`);
  const links = site ? siteLinks(markdown, site) : [];
  if (links.length > 0) {
    lines.push("  Links to your site, confirm each page exists:");
    for (const link of links)
      lines.push(`    ${source}:${link.line}  ${link.target}`);
  }
  if (report.skipped.length > 0)
    lines.push(`  Skipped, needs page inventory or sources: ${report.skipped.map((entry) => entry.check).join(", ")}`);
  lines.push(`  ${report.counts.fix} to fix, ${report.counts.consider} to consider.`);
  return { report, text: lines.join(`
`), links };
}
async function runCli(argv, io) {
  const args = parseArgs(argv);
  if (args.kind === "help") {
    io.stdout(USAGE);
    return 0;
  }
  if (args.kind === "version") {
    io.stdout(package_default.version);
    return 0;
  }
  if (args.kind === "error") {
    io.stderr(`${args.message}

${USAGE}`);
    return 2;
  }
  if (args.file === null && io.stdinIsTerminal) {
    io.stderr(`No input. Pass a file or pipe Markdown on standard input.

${USAGE}`);
    return 2;
  }
  let markdown;
  try {
    markdown = args.file === null ? await io.readStdin() : await io.readFile(args.file);
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    io.stderr(`Could not read ${args.file ?? "standard input"}: ${reason}`);
    return 2;
  }
  const { report, text, links } = formatText(args.file ?? "stdin", markdown, args.site);
  io.stdout(args.json ? JSON.stringify({ ...report, siteLinks: links }, null, 2) : text);
  return report.counts.fix > 0 ? 1 : 0;
}
async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin)
    chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}
async function main() {
  process.exitCode = await runCli(process.argv.slice(2), {
    readFile: (path) => readFile(path, "utf8"),
    readStdin,
    stdinIsTerminal: process.stdin.isTTY === true,
    stdout: (text) => console.log(text),
    stderr: (text) => console.error(text)
  });
}

// ../draft-check/src/bin.ts
main();
