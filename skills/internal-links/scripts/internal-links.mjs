#!/usr/bin/env node
// src/internal-links.ts
import { parseArgs } from "node:util";

// ../../src/features/content-inventory/selection.ts
var ABOUT_SEGMENTS = new Set([
  "about",
  "product",
  "products",
  "features",
  "services",
  "how-it-works"
]);
var BLOG_SEGMENTS = new Set(["article", "articles", "blog", "guides"]);

// ../../src/features/content-inventory/urls.ts
var BLOCKED_SUFFIXES = new Set([
  "localhost",
  "local",
  "internal",
  "test",
  "invalid",
  "example",
  "onion"
]);
var BLOCKED_EXTENSIONS = new Set([
  "xml",
  "json",
  "txt",
  "csv",
  "pdf",
  "zip",
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "svg",
  "ico",
  "bmp",
  "avif",
  "mp4",
  "webm",
  "mov",
  "avi",
  "mkv",
  "mp3",
  "wav",
  "ogg",
  "mpg",
  "mpeg"
]);
var TRACKING_NAMES = new Set(["gclid", "fbclid", "msclkid"]);

// ../../src/features/opportunities/link-graph.ts
var UTILITY_PATH = /^\/(?:tags?|categor(?:y|ies)|authors?|page|search|feed|rss|wp-admin|wp-login\.php|wp-json|login|log-in|signin|sign-in|signup|sign-up|register|cart|checkout|account|my-account|privacy(?:-policy)?|terms(?:-of-service|-of-use|-and-conditions)?|cookies?(?:-policy)?|legal|sitemap|feedback|thank-you|thanks|404|unsubscribe|newsletter|careers|jobs|press)(?:\/|$)/i;
var STOPWORDS = new Set("about above after again also among and any are because been before being below between both but can could does doing down during each every few from further have having here how into its just more most much must only other our ours out over own same should some such than that the their theirs them then there these they this those through too under until very was were what when where which while who whom why will with would you your yours".split(" "));
function isContentPath(url) {
  try {
    const parsed = new URL(url);
    return parsed.pathname !== "/" && parsed.search === "" && !UTILITY_PATH.test(parsed.pathname) && !/\/page\/\d+$/.test(parsed.pathname);
  } catch {
    return false;
  }
}
function words(text) {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => word.length >= 3 && !STOPWORDS.has(word) && !/^\d+$/.test(word)).map((word) => word.length > 4 && word.endsWith("s") ? word.slice(0, -1) : word);
}

// ../../src/features/technical-audit/key-numbers.ts
var UNITS = "projects?|sites?|websites?|seats?|users?|members?|credits?|articles?|pages?|words?|keywords?|briefs?|drafts?|posts?|domains?";
var LIMIT = new RegExp(`(?:\\bup to\\s+(\\d[\\d,]*)\\s+(${UNITS})\\b|\\b(\\d[\\d,]*)\\s+(${UNITS})\\s+(?:per|a|each|\\/)\\s*(?:month|mo)\\b|\\b(\\d[\\d,]*)\\s+(${UNITS})\\s+included\\b)`, "gi");
var MONEY_PATH = /\/(?:pricing|prices?|plans?|products?|shop|store|buy|signup|sign-up|register|get-started|start|trial|free-trial|demo|book|booking|quote|compare|comparison|alternatives?)(?:[/.-]|$)|-vs-|\/vs\//i;
function isMoneyPage(url, owner, key) {
  if (owner.has(key(url)))
    return true;
  const path = URL.parse(url)?.pathname ?? "";
  return MONEY_PATH.test(path);
}

// ../../src/features/technical-audit/urls.ts
function urlKey(url) {
  try {
    const parsed = new URL(url.trim());
    parsed.hash = "";
    return parsed.href.replace(/\/+$/, "").toLowerCase();
  } catch {
    return url.trim().replace(/\/+$/, "").toLowerCase();
  }
}
function pathLabel(url) {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}

// ../../src/features/technical-audit/link-map.ts
var LINK_RULES = {
  moneyMinInbound: 3,
  maxDepth: 3,
  anchorMinWords: 3,
  anchorMaxWords: 7,
  anchorMaxUses: 3,
  placementShare: 0.4,
  sources: 3,
  minSharedTopics: 2
};
var SEPARATOR = /\s+[|\u2013\u2014\u00b7-]\s+|:\s+/;
function subject(title) {
  return title.split(SEPARATOR)[0]?.trim() ?? "";
}
function topicWeights(title, headings) {
  const weights = new Map;
  for (const word of words(headings.join(" ")))
    weights.set(word, 1);
  for (const word of words(subject(title ?? "")))
    weights.set(word, 2);
  return weights;
}
function anchorKey(anchor) {
  return anchor.toLowerCase().replace(/\s+/g, " ").trim();
}
function depths(home, outbound, menu) {
  const depth = new Map;
  if (!home)
    return depth;
  depth.set(home, 0);
  let level = [home];
  for (const key of menu)
    if (!depth.has(key)) {
      depth.set(key, 1);
      level.push(key);
    }
  while (level.length) {
    const next = [];
    for (const key of level)
      for (const target of outbound.get(key) ?? [])
        if (!depth.has(target)) {
          depth.set(target, (depth.get(key) ?? 0) + 1);
          next.push(target);
        }
    level = next;
  }
  return depth;
}
function mapNodes(pages, moneyPages) {
  const alias = new Map;
  const nodes = new Map;
  for (const page of pages) {
    const url = page.finalUrl ?? page.url;
    const key = urlKey(url);
    alias.set(urlKey(page.url), key);
    nodes.set(key, {
      key,
      url,
      title: page.title,
      headings: page.links.headings,
      words: page.links.words,
      clicks: page.clicks,
      impressions: page.impressions,
      money: isMoneyPage(url, moneyPages, urlKey),
      topics: topicWeights(page.title, page.links.headings)
    });
  }
  return { nodes, resolve: (url) => alias.get(urlKey(url)) ?? urlKey(url) };
}
function mapEdges(pages, resolve) {
  const inbound = new Map;
  const outbound = new Map;
  const anchors = new Map;
  for (const page of pages) {
    const from = resolve(page.url);
    const out = new Set;
    for (const link of page.links.links) {
      const to = resolve(link.url);
      if (to === from)
        continue;
      out.add(to);
      inbound.set(to, (inbound.get(to) ?? new Set).add(from));
      const anchor = anchorKey(link.anchor);
      if (anchor)
        anchors.set(anchor, (anchors.get(anchor) ?? 0) + 1);
    }
    outbound.set(from, out);
  }
  return { inbound, outbound, anchors };
}
function buildLinkMap(input) {
  const read = input.pages.flatMap((page) => page.links ? [{ ...page, links: page.links }] : []);
  const { nodes, resolve } = mapNodes(read, input.moneyPages);
  const edges = mapEdges(read, resolve);
  const homeKey = resolve(new URL("/", input.site).href);
  const menu = read.find((page) => resolve(page.url) === homeKey)?.links.navigation ?? [];
  const home = nodes.has(homeKey) ? homeKey : null;
  return {
    week: input.week,
    home,
    nodes,
    ...edges,
    depth: depths(home, edges.outbound, menu.map(resolve))
  };
}
function inboundCount(map, key) {
  return map.inbound.get(key)?.size ?? 0;
}

// ../../src/features/technical-audit/link-suggest.ts
var TRAILING = new Set([
  "a",
  "an",
  "and",
  "the",
  "of",
  "for",
  "to",
  "in",
  "on",
  "with",
  "or",
  "your"
]);
function phrase(text) {
  const first = subject(text);
  const parts = first.replace(/[^\p{L}\p{N}'’&\s-]/gu, " ").split(/\s+/).filter(Boolean);
  const cut = parts.slice(0, LINK_RULES.anchorMaxWords);
  while (cut.length && TRAILING.has((cut.at(-1) ?? "").toLowerCase()))
    cut.pop();
  if (cut.length < LINK_RULES.anchorMinWords)
    return null;
  return cut.join(" ");
}
function anchorChoices(node) {
  const found = [node.headings[0], node.title].flatMap((text) => {
    const value = text ? phrase(text) : null;
    return value ? [value] : [];
  });
  const seen = new Set;
  return found.filter((value) => {
    const key = anchorKey(value);
    if (seen.has(key))
      return false;
    seen.add(key);
    return true;
  });
}
function shared(target, source) {
  const found = [...target.topics].flatMap(([word, weight]) => {
    const other = source.topics.get(word);
    return other ? [{ word, weight: Math.min(weight, other), title: weight === 2 }] : [];
  });
  return {
    words: found.sort((a, b) => b.weight - a.weight || a.word.localeCompare(b.word)).map((item) => item.word),
    score: found.reduce((sum, item) => sum + item.weight, 0),
    titled: found.some((item) => item.title)
  };
}
function suggestLinks(map, target, planned) {
  const choices = anchorChoices(target);
  return [...map.nodes.values()].flatMap((source) => {
    if (source.key === target.key || source.key === map.home || !isContentPath(source.url))
      return [];
    if (map.outbound.get(source.key)?.has(target.key))
      return [];
    const overlap = shared(target, source);
    return overlap.words.length >= LINK_RULES.minSharedTopics && overlap.titled ? [{ source, overlap }] : [];
  }).sort((a, b) => b.source.clicks - a.source.clicks || b.overlap.score - a.overlap.score || b.source.impressions - a.source.impressions || a.source.key.localeCompare(b.source.key)).slice(0, LINK_RULES.sources).map(({ source, overlap }) => {
    const anchor = choices.find((choice) => {
      const key = anchorKey(choice);
      return (map.anchors.get(key) ?? 0) + (planned.get(key) ?? 0) < LINK_RULES.anchorMaxUses;
    }) ?? null;
    if (anchor)
      planned.set(anchorKey(anchor), (planned.get(anchorKey(anchor)) ?? 0) + 1);
    return {
      source,
      shared: overlap.words.slice(0, 4),
      anchor,
      exhausted: anchor === null && choices.length > 0,
      placeWithinWords: Math.max(1, Math.round(source.words * LINK_RULES.placementShare))
    };
  });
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
function reason(cause) {
  return cause instanceof Error ? cause.message : String(cause);
}
function usageError(io, usage, message) {
  io.stderr(`${message}

${usage}`);
  return 2;
}
function printResult(io, json, result, text) {
  io.stdout(json ? JSON.stringify(result, null, 2) : text);
}

// src/internal-links-content.ts
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

// ../../node_modules/.bun/marked@18.1.1/node_modules/marked/lib/marked.esm.js
function B() {
  return { async: false, breaks: false, extensions: null, gfm: true, hooks: null, pedantic: false, renderer: null, silent: false, tokenizer: null, walkTokens: null };
}
var y = B();
function V(a) {
  y = a;
}
var M = { exec: () => null };
function D(a) {
  let e = [];
  return (t) => {
    let n = Math.max(0, Math.min(3, t - 1)), i = e[n];
    return i || (i = a(n), e[n] = i), i;
  };
}
function h(a, e = "") {
  let t = typeof a == "string" ? a : a.source, n = { replace: (i, r) => {
    let o = typeof r == "string" ? r : r.source;
    return o = o.replace(x.caret, "$1"), t = t.replace(i, o), n;
  }, getRegex: () => new RegExp(t, e) };
  return n;
}
var ze = ((a = "") => {
  try {
    return !!new RegExp("(?<=1)(?<!1)" + a);
  } catch {
    return false;
  }
})();
var x = { codeRemoveIndent: /^(?: {0,3}\t| {1,4})/gm, outputLinkReplace: /\\([\[\]])/g, indentCodeCompensation: /^(\s+)(?:```)/, beginningSpace: /^\s+/, endingHash: /#$/, startingSpaceChar: /^ /, endingSpaceChar: / $/, endingSpaceTabChar: /[ \t]$/, nonSpaceChar: /[^ ]/, newLineCharGlobal: /\n/g, tabCharGlobal: /\t/g, leadingSpaceTab: /^[ \t]+/, multipleSpaceGlobal: /\s+/g, blankLine: /^[ \t]*$/, doubleBlankLine: /\n[ \t]*\n[ \t]*$/, blockquoteStart: /^ {0,3}>/, blockquoteSetextReplace: /\n {0,3}((?:=+|-+) *)(?=\n|$)/g, blockquoteSetextReplace2: /^ {0,3}>[ \t]?/gm, listReplaceNesting: /^ {1,4}(?=( {4})*[^ ])/g, listIsTask: /^\[[ xX]\] +\S/, listReplaceTask: /^\[[ xX]\] +/, listTaskCheckbox: /\[[ xX]\]/, anyLine: /\n.*\n/, hrefBrackets: /^<(.*)>$/, tableDelimiter: /[:|]/, tableAlignChars: /^\||\| *$/g, tableRowBlankLine: /\n[ \t]*$/, tableAlignRight: /^ *-+: *$/, tableAlignCenter: /^ *:-+: *$/, tableAlignLeft: /^ *:-+ *$/, startATag: /^<a /i, endATag: /^<\/a>/i, startPreScriptTag: /^<(pre|code|kbd|script)(\s|>)/i, endPreScriptTag: /^<\/(pre|code|kbd|script)(\s|>)/i, startAngleBracket: /^</, endAngleBracket: />$/, pedanticHrefTitle: /^([^'"]*[^\s])\s+(['"])(.*)\2/, unicodeAlphaNumeric: /[\p{L}\p{N}]/u, numericCharacterReference: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));/, numericCharacterReferenceOrAmpersand: /&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g, escapeTest: /[&<>"']/, escapeReplace: /[&<>"']/g, escapeTestNoEncode: /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/, escapeReplaceNoEncode: /[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g, caret: /(^|[^\[])\^/g, percentDecode: /%25/g, findPipe: /\|/g, splitPipe: / \|/, slashPipe: /\\\|/g, carriageReturn: /\r\n|\r/g, spaceLine: /^ +$/gm, notSpaceStart: /^\S*/, endingNewline: /\n$/, listItemRegex: (a) => new RegExp(`^( {0,3}${a})((?:[	 ][^\\n]*)?(?:\\n|$))`), nextBulletRegex: D((a) => new RegExp(`^ {0,${a}}(?:[*+-]|\\d{1,9}[.)])((?:[ 	][^\\n]*)?(?:\\n|$))`)), hrRegex: D((a) => new RegExp(`^ {0,${a}}((?:-[ 	]*){3,}|(?:_[ 	]*){3,}|(?:\\*[ 	]*){3,})(?:\\n+|$)`)), fencesBeginRegex: D((a) => new RegExp(`^ {0,${a}}(?:\`\`\`|~~~)`)), headingBeginRegex: D((a) => new RegExp(`^ {0,${a}}#`)), htmlBeginRegex: D((a) => new RegExp(`^ {0,${a}}(?:</?(?:${Q})(?: +|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`, "i")), blockquoteBeginRegex: D((a) => new RegExp(`^ {0,${a}}>`)) };
var Ee = /^(?:[ \t]*(?:\n|$))+/;
var Me = /^((?: {4}| {0,3}\t)[^\n]+(?:\n(?:[ \t]*(?:\n|$))*)?)+/;
var Ce = /^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\S]*?)(?:\n|$))(?: {0,3}\1[~`]* *(?=\n|$)|$)/;
var N = /^ {0,3}((?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/;
var Ie = /^ {0,3}(#{1,6})(?=\s|$)(.*)(?:\n+|$)/;
var Y = / {0,3}(?:[*+-]|\d{1,9}[.)])/;
var fe = /^(?!bull |blockCode|fences|blockquote|heading|html|table)((?:.|\n(?!\s*?\n|bull |fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+) *(?:\n+|$)/;
var me = h(fe).replace(/bull/g, Y).replace(/blockCode/g, /(?: {4}| {0,3}\t)/).replace(/fences/g, / {0,3}(?:`{3,}|~{3,})/).replace(/blockquote/g, / {0,3}>/).replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/).replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/).replace(/html/g, / {0,3}<[^\n>]+>\n/).replace(/\|table/g, "").getRegex();
var Be = h(fe).replace(/bull/g, Y).replace(/blockCode/g, /(?: {4}| {0,3}\t)/).replace(/fences/g, / {0,3}(?:`{3,}|~{3,})/).replace(/blockquote/g, / {0,3}>/).replace(/heading/g, / {0,3}#{1,6}(?:\s|$)/).replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/).replace(/html/g, / {0,3}<[^\n>]+>\n/).replace(/table/g, / {0,3}\|?(?:[:\- ]*\|)+[\:\- ]*\n/).getRegex();
var ee = /^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/;
var De = /^[^\n]+/;
var te = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\])+/;
var qe = h(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<.*?>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/).replace("label", te).replace("title", /(?:"(?:\\"?|[^"\\])*"|'[^'\n]*(?:\n[^'\n]+)*\n?'|\([^()]*\))/).getRegex();
var Ze = h(/^(bull)([ \t][^\n]*?)?(?:\n|$)/).replace(/bull/g, Y).getRegex();
var Q = "address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul";
var ne = /<!--(?:-?>|[\s\S]*?(?:-->|$))/;
var ve = h("^ {0,3}(?:<(script|pre|style|textarea)[\\s>][\\s\\S]*?(?:</\\1>[^\\n]*\\n*|$)|comment[^\\n]*(\\n+|$)|<\\?[\\s\\S]*?(?:\\?>[^\\n]*\\n*|$)|<![A-Z][\\s\\S]*?(?:>[^\\n]*\\n*|$)|<!\\[CDATA\\[[\\s\\S]*?(?:\\]\\]>[^\\n]*\\n*|$)|</?(tag)(?: +|\\n|/?>)[\\s\\S]*?(?:(?:\\n[ \t]*)+\\n|$)|<(?!(?:script|pre|style|textarea)(?![a-z0-9-]))([a-z][a-z0-9-]*)(?:attribute)*? */?>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ \t]*)+\\n|$)|</[a-z][a-z0-9-]*\\s*>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ \t]*)+\\n|$))", "i").replace("comment", ne).replace("tag", Q).replace("attribute", / +[a-zA-Z:_][\w.:-]*(?: *= *"[^"\n]*"| *= *'[^'\n]*'| *= *[^\s"'=<>`]+)?/).getRegex();
var xe = (a) => h(ee).replace("hr", N).replace("heading", " {0,3}#{1,6}(?:\\s|$)").replace("|lheading", "").replace("|table", "").replace("blockquote", " {0,3}>").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", a).replace("html", " {0,3}(?:</?(?:tag)(?: +|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)").replace("tag", Q).getRegex();
var He = xe(/ {0,3}(?:[*+-]|1[.)])[ \t]+[^ \t\n]/);
var Ge = xe(/ {0,3}(?:[*+-]|\d{1,9}[.)])(?:[ \t]|\n|$)/);
var Ne = h(/^( {0,3}> ?(paragraph|[^\n]*)(?:\n|$))+/).replace("paragraph", Ge).getRegex();
var re = { blockquote: Ne, code: Me, def: qe, fences: Ce, heading: Ie, hr: N, html: ve, lheading: me, list: Ze, newline: Ee, paragraph: He, table: M, text: De };
var de = h("^ *([^\\n ].*)\\n {0,3}((?:\\| *)?:?-+:? *(?:\\| *:?-+:? *)*(?:\\| *)?)(?:\\n((?:(?! *\\n|hr|heading|blockquote|code|fences|list|html).*(?:\\n|$))*)\\n*|$)").replace("hr", N).replace("heading", " {0,3}#{1,6}(?:\\s|$)").replace("blockquote", " {0,3}>").replace("code", "(?: {4}| {0,3}\t)[^\\n]").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", " {0,3}(?:[*+-]|1[.)])[ \\t]").replace("html", " {0,3}(?:</?(?:tag)(?: +|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)").replace("tag", Q).getRegex();
var Qe = { ...re, lheading: Be, table: de, paragraph: h(ee).replace("hr", N).replace("heading", " {0,3}#{1,6}(?:\\s|$)").replace("|lheading", "").replace("table", de).replace("blockquote", " {0,3}>").replace("fences", " {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list", " {0,3}(?:[*+-]|1[.)])[ \\t]+[^ \\t\\n]").replace("html", " {0,3}(?:</?(?:tag)(?: +|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)").replace("tag", Q).getRegex() };
var je = { ...re, html: h(`^ *(?:comment *(?:\\n|\\s*$)|<(tag)[\\s\\S]+?</\\1> *(?:\\n{2,}|\\s*$)|<tag(?:"[^"]*"|'[^']*'|\\s[^'"/>\\s]*)*?/?> *(?:\\n{2,}|\\s*$))`).replace("comment", ne).replace(/tag/g, "(?!(?:a|em|strong|small|s|cite|q|dfn|abbr|data|time|code|var|samp|kbd|sub|sup|i|b|u|mark|ruby|rt|rp|bdi|bdo|span|br|wbr|ins|del|img)\\b)\\w+(?!:|[^\\w\\s@]*@)\\b").getRegex(), def: /^ *\[([^\]]+)\]: *<?([^\s>]+)>?(?: +(["(][^\n]+[")]))? *(?:\n+|$)/, heading: /^(#{1,6})(.*)(?:\n+|$)/, fences: M, lheading: /^(.+?)\n {0,3}(=+|-+) *(?:\n+|$)/, paragraph: h(ee).replace("hr", N).replace("heading", ` *#{1,6} *[^
]`).replace("lheading", me).replace("|table", "").replace("blockquote", " {0,3}>").replace("|fences", "").replace("|list", "").replace("|html", "").replace("|tag", "").getRegex() };
var Fe = /^\\([!"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~])/;
var Ue = /^(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/;
var be = /^( {2,}|\\)\n(?!\s*$)[ \t]*/;
var Ke = /^(`+|[^`])(?:(?= {2,}\n)|[\s\S]*?(?:(?=[\\<!\[`*_]|\b_|$)|[^ ](?= {2,}\n)))/;
var S = /[\p{P}\p{S}]/u;
var q = /[\s\p{P}\p{S}]/u;
var j = /[^\s\p{P}\p{S}]/u;
var Xe = h(/^((?![*_])punctSpace)/, "u").replace(/punctSpace/g, q).getRegex();
var We = /[\p{Pi}\p{Ps}"']/u;
var Re = /(?!~)[\p{P}\p{S}]/u;
var Ve = /(?!~)[\s\p{P}\p{S}]/u;
var Je = /(?:[^\s\p{P}\p{S}]|~)/u;
var Ye = h(/link|precode-code|html/, "g").replace("link", /\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/).replace("precode-", ze ? "(?<!`)()" : "(^^|[^`])").replace("code", /(?<b>`+)[^`]+\k<b>(?!`)/).replace("html", /<(?! )[^<>]*?>/).getRegex();
var Te = /^(?:\*+(?:((?!\*)punct)|([^\s*]))?)|^_+(?:((?!_)punct)|([^\s_]))?/;
var et = h(Te, "u").replace(/punct/g, S).getRegex();
var tt = h(Te, "u").replace(/punct/g, Re).getRegex();
var nt = /^(?:\*+(?:((?!\*)(?!openQuote)punct)|([^\s*]))?)|^_+(?:((?!_)(?!openQuote)punct)|([^\s_]))?/;
var rt = h(nt, "u").replace(/openQuote/g, We).replace(/punct/g, S).getRegex();
var Oe = "^[^_*]*?__[^_*]*?\\*[^_*]*?(?=__)|[^*]+(?=[^*])|(?!\\*)punct(\\*+)(?=[\\s]|$)|notPunctSpace(\\*+)(?!\\*)(?=punctSpace|$)|(?!\\*)punctSpace(\\*+)(?=notPunctSpace)|[\\s](\\*+)(?!\\*)(?=punct)|(?!\\*)punct(\\*+)(?!\\*)(?=punct)|notPunctSpace(\\*+)(?=notPunctSpace)";
var st = h(Oe, "gu").replace(/notPunctSpace/g, j).replace(/punctSpace/g, q).replace(/punct/g, S).getRegex();
var it = h(Oe, "gu").replace(/notPunctSpace/g, Je).replace(/punctSpace/g, Ve).replace(/punct/g, Re).getRegex();
var ot = "^[^_*]*?__[^_*]*?\\*[^_*]*?(?=__)|[^*]+(?=[^*])|(?!\\*)punct(\\*+)(?=[\\s]|$)|notPunctSpace(\\*+)(?!\\*)(?=punctSpace|$)|(?!\\*)[\\s](\\*+)(?=notPunctSpace)|[\\s](\\*+)(?!\\*)(?=punct)|(?!\\*)punct(\\*+)(?!\\*)(?=punct)|(?:(?!\\*)punct|notPunctSpace)(\\*+)(?!\\*)(?=notPunctSpace)";
var at = h(ot, "gu").replace(/notPunctSpace/g, j).replace(/punctSpace/g, q).replace(/punct/g, S).getRegex();
var lt = h("^[^_*]*?\\*\\*[^_*]*?_[^_*]*?(?=\\*\\*)|[^_]+(?=[^_])|(?!_)punct(_+)(?=[\\s]|$)|notPunctSpace(_+)(?!_)(?=punctSpace|$)|(?!_)punctSpace(_+)(?=notPunctSpace)|[\\s](_+)(?!_)(?=punct)|(?!_)punct(_+)(?!_)(?=punct)", "gu").replace(/notPunctSpace/g, j).replace(/punctSpace/g, q).replace(/punct/g, S).getRegex();
var ut = "^[^_*]*?\\*\\*[^_*]*?_[^_*]*?(?=\\*\\*)|[^_]+(?=[^_])|(?!_)punct(_+)(?=[\\s]|$)|notPunctSpace(_+)(?!_)(?=punctSpace|$)|(?!_)[\\s](_+)(?=notPunctSpace)|[\\s](_+)(?!_)(?=punct)|(?!_)punct(_+)(?!_)(?=punct)|(?:(?!_)punct|notPunctSpace)(_+)(?!_)(?=notPunctSpace)";
var pt = h(ut, "gu").replace(/notPunctSpace/g, j).replace(/punctSpace/g, q).replace(/punct/g, S).getRegex();
var ct = h(/^~~?(?:((?!~)punct)|[^\s~])/, "u").replace(/punct/g, S).getRegex();
var ht = "^[^~]+(?=[^~])|(?!~)punct(~~?)(?=[\\s]|$)|notPunctSpace(~~?)(?!~)(?=punctSpace|$)|(?!~)punctSpace(~~?)(?=notPunctSpace)|[\\s](~~?)(?!~)(?=punct)|(?!~)punct(~~?)(?!~)(?=punct)|notPunctSpace(~~?)(?=notPunctSpace)";
var dt = h(ht, "gu").replace(/notPunctSpace/g, j).replace(/punctSpace/g, q).replace(/punct/g, S).getRegex();
var kt = h(/\\(punct)/, "gu").replace(/punct/g, S).getRegex();
var gt = h(/(`+)(?:[^`]|[^`][\s\S]*?[^`])\1(?!`)|`+|\\(punct)/, "gu").replace(/punct/g, S).getRegex();
var ft = h(/^<(scheme:[^\s\x00-\x1f<>]*|email)>/).replace("scheme", /[a-zA-Z][a-zA-Z0-9+.-]{1,31}/).replace("email", /[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+(@)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(?![-_])/).getRegex();
var mt = h(ne).replace("(?:-->|$)", "-->").getRegex();
var xt = h("^comment|^</[a-zA-Z][a-zA-Z0-9-]*\\s*>|^<[a-zA-Z][a-zA-Z0-9-]*(?:attribute)*?\\s*/?>|^<\\?[\\s\\S]*?\\?>|^<![a-zA-Z]+\\s[\\s\\S]*?>|^<!\\[CDATA\\[[\\s\\S]*?\\]\\]>").replace("comment", mt).replace("attribute", /\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?/).getRegex();
var we = /\[(?:\\[\s\S]|[^\[\]\\])*\]/;
var K = h(/(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?!`)[^`]*?`+(?!`)|``+(?=\])|[^\[\]\\`])*?/).replace("brackets", we).getRegex();
var bt = h(/^!?\[(label)\]\([ \t\n]*(href)(?:(?:[ \t]+(?:\n[ \t]*)?|\n[ \t]*)(title))?[ \t\n]*\)/).replace("label", K).replace("href", /<(?:\\.|[^\n<>\\])+>|[^ \t\n\x00-\x1f]+|(?=\))/).replace("title", /"(?:\\"?|[^"\\])*"|'(?:\\'?|[^'\\])*'|\((?:\\\)?|[^)\\])*\)/).getRegex();
var Rt = h(/^!?\[(label)\]\[(ref)\]/).replace("label", K).replace("ref", te).getRegex();
var Tt = h(/^!?\[(ref)\](?:\[\])?/).replace("ref", te).getRegex();
var ke = /(?!\s*\])(?:\\[\s\S]|[^\[\]\\]){1,999}/;
var Ot = h(/(?:[^\[\]\\`]*(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?!`)[^`]*?`+(?!`)|``+(?=\]))){0,999}?[^\[\]\\`]*?/).replace("brackets", we).getRegex();
var wt = h("reflink|nolink(?!\\()", "g").replace("reflink", h(/^!?\[(label)\]\[(ref)\]/).replace("label", Ot).replace("ref", ke).getRegex()).replace("nolink", h(/^!?\[(ref)\](?:\[\])?/).replace("ref", ke).getRegex()).getRegex();
var ge = /[hH][tT][tT][pP][sS]?|[fF][tT][pP]/;
var Pt = /[A-Za-z0-9._+-]+@[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])/;
var yt = h(/(?:mailto:email|xmpp:email(?:\/[A-Za-z0-9@.]+)?)/).replace(/email/g, Pt).getRegex();
var se = { _backpedal: M, anyPunctuation: kt, anyPunctuationOutsideCode: gt, autolink: ft, blockSkip: Ye, br: be, code: Ue, del: M, delLDelim: M, delRDelim: M, emStrongLDelim: et, emStrongRDelimAst: st, emStrongRDelimUnd: lt, escape: Fe, link: bt, nolink: Tt, punctuation: Xe, reflink: Rt, reflinkSearch: wt, tag: xt, text: Ke, url: M };
var St = { ...se, emStrongLDelim: rt, emStrongRDelimAst: at, emStrongRDelimUnd: pt, link: h(/^!?\[(label)\]\((.*?)\)/).replace("label", K).getRegex(), reflink: h(/^!?\[(label)\]\s*\[([^\]]*)\]/).replace("label", K).getRegex() };
var J = { ...se, emStrongRDelimAst: it, emStrongLDelim: tt, delLDelim: ct, delRDelim: dt, url: h(/^emailProtocol|^((?:protocol):\/\/|www\.)(?:[a-zA-Z0-9\-]+\.?)+[^\s<]*|^email/).replace("emailProtocol", yt).replace("protocol", ge).replace("email", /[A-Za-z0-9._+-]+(@)[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])/).getRegex(), _backpedal: /(?:[^?!.,:;*_'"~()&]+|\([^)]*\)|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~)]+(?!$))+/, del: /^(~~?)(?=[^\s~])((?:\\[\s\S]|[^\\])*?(?:\\[\s\S]|[^\s~\\]))\1(?=[^~]|$)/, text: h(/^(?:[^a-zA-Z0-9](?=emailProtocol)|(`+|~+|[^`~])(?:(?=[`~])|(?= {2,}\n)|(?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@)|[\s\S]*?(?:(?=[\\<!\[`*~_]|\b_|protocol:\/\/|www\.|$)|[^ ](?= {2,}\n)|[^a-zA-Z0-9](?=emailProtocol)|[^a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-](?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@))))/).replace("protocol", ge).replace(/emailProtocol/g, /(?:mailto|xmpp):/).getRegex() };
var _t = { ...J, br: h(be).replace("{2,}", "*").getRegex(), text: h(J.text).replace("\\b_", "\\b_| {2,}\\n").replace(/\{2,\}/g, "*").getRegex() };
var F = { normal: re, gfm: Qe, pedantic: je };
var Z = { normal: se, gfm: J, breaks: _t, pedantic: St };
var $t = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
var Pe = (a) => $t[a];
function w(a, e) {
  if (e) {
    if (x.escapeTest.test(a))
      return a.replace(x.escapeReplace, Pe);
  } else if (x.escapeTestNoEncode.test(a))
    return a.replace(x.escapeReplaceNoEncode, Pe);
  return a;
}
function ye(a) {
  return x.numericCharacterReference.test(a) ? a.replace(x.numericCharacterReferenceOrAmpersand, (e, t, n) => {
    if (t === undefined && n === undefined)
      return "&amp;";
    let i = t === undefined ? Number.parseInt(n, 16) : Number.parseInt(t, 10);
    return i === 0 || i > 1114111 || i >= 55296 && i <= 57343 ? "�" : i === 38 ? "&amp;" : String.fromCodePoint(i);
  }) : a;
}
function ie(a) {
  try {
    a = encodeURI(a).replace(x.percentDecode, "%");
  } catch {
    return null;
  }
  return a;
}
function oe(a, e) {
  let t = a.replace(x.findPipe, (r, o, s) => {
    let l = false, u = o;
    for (;--u >= 0 && s[u] === "\\"; )
      l = !l;
    return l ? "|" : " |";
  }), n = t.split(x.splitPipe), i = 0;
  if (n[0].trim() || n.shift(), n.length > 0 && !n.at(-1)?.trim() && n.pop(), e)
    if (n.length > e)
      n.splice(e);
    else
      for (;n.length < e; )
        n.push("");
  for (;i < n.length; i++)
    n[i] = n[i].trim().replace(x.slashPipe, "|");
  return n;
}
function A(a, e, t) {
  let n = a.length;
  if (n === 0)
    return "";
  let i = 0;
  for (;i < n; ) {
    let r = a.charAt(n - i - 1);
    if (r === e && !t)
      i++;
    else if (r !== e && t)
      i++;
    else
      break;
  }
  return a.slice(0, n - i);
}
function ae(a) {
  let e = a.split(`
`), t = e.length - 1;
  for (;t >= 0 && x.blankLine.test(e[t]); )
    t--;
  return e.length - t <= 2 ? a : e.slice(0, t + 1).join(`
`);
}
function v(a) {
  return a.trim().toLowerCase().toUpperCase().toLowerCase();
}
function le(a, e) {
  if (a.indexOf(e[0]) === -1 && a.indexOf(e[1]) === -1)
    return -1;
  let t = 0;
  for (let n = 0;n < a.length; n++)
    if (a[n] === "\\")
      n++;
    else if (a[n] === e[0])
      t++;
    else if (a[n] === e[1] && (t--, t < 0))
      return n;
  return t > 0 ? -2 : -1;
}
function X(a, e = 0) {
  let t = e, n = "";
  for (let i of a)
    if (i === "\t") {
      let r = 4 - t % 4;
      n += " ".repeat(r), t += r;
    } else
      n += i, t++;
  return n;
}
function Se(a, e, t, n, i) {
  let r = e.href, o = e.title || null, s = a[1].replace(i.other.outputLinkReplace, "$1"), l = a[0].charAt(0) === "!", u = n.state.inLink, c = n.state.linkEmitted, p = n.state.inRawBlock;
  n.state.inLink = true, n.state.linkEmitted = false;
  let d = n.inlineTokens(s), g = n.state.linkEmitted;
  if (n.state.linkEmitted = c, n.state.inLink = u, !l) {
    if (g) {
      n.state.inRawBlock = p;
      return;
    }
    n.state.linkEmitted = true;
  }
  return { type: l ? "image" : "link", raw: t, href: r, title: o, text: s, tokens: d };
}
function Lt(a, e, t) {
  let n = a.match(t.other.indentCodeCompensation);
  if (n === null)
    return e;
  let i = n[1];
  return e.split(`
`).map((r) => {
    let o = r.match(t.other.beginningSpace);
    if (o === null)
      return r;
    let [s] = o;
    return r.slice(Math.min(s.length, i.length));
  }).join(`
`);
}
function _e(a, e, t, n) {
  if (!e.includes("<"))
    return false;
  for (let i = 0;i < e.length; i++) {
    if (e[i] === "\\") {
      i++;
      continue;
    }
    if (e[i] === "`") {
      let s = n.inline.code.exec(e.slice(i));
      if (s) {
        i += s[0].length - 1;
        continue;
      }
    }
    if (e[i] !== "<")
      continue;
    let r = a.slice(t + i), o = n.inline.tag.exec(r) || n.inline.autolink.exec(r);
    if (o) {
      if (o[0].length > e.length - i)
        return true;
      i += o[0].length - 1;
    }
  }
  return false;
}
var _ = class {
  options;
  rules;
  lexer;
  constructor(e) {
    this.options = e || y;
  }
  space(e) {
    let t = this.rules.block.newline.exec(e);
    if (t && t[0].length > 0)
      return { type: "space", raw: t[0] };
  }
  code(e) {
    let t = this.rules.block.code.exec(e);
    if (t) {
      let n = this.options.pedantic ? t[0] : ae(t[0]), i = n.replace(this.rules.other.codeRemoveIndent, "");
      return { type: "code", raw: n, codeBlockStyle: "indented", text: i };
    }
  }
  fences(e) {
    let t = this.rules.block.fences.exec(e);
    if (t) {
      let n = t[0], i = Lt(n, t[3] || "", this.rules);
      return { type: "code", raw: n, lang: t[2] ? t[2].trim().replace(this.rules.inline.anyPunctuation, "$1") : t[2], text: i };
    }
  }
  heading(e) {
    let t = this.rules.block.heading.exec(e);
    if (t) {
      let n = t[2].trim();
      if (this.rules.other.endingHash.test(n)) {
        let i = A(n, "#");
        (this.options.pedantic || !i || this.rules.other.endingSpaceTabChar.test(i)) && (n = i.trim());
      }
      return { type: "heading", raw: A(t[0], `
`), depth: t[1].length, text: n, tokens: this.lexer.inline(n) };
    }
  }
  hr(e) {
    let t = this.rules.block.hr.exec(e);
    if (t)
      return { type: "hr", raw: A(t[0], `
`) };
  }
  blockquote(e) {
    let t = this.rules.block.blockquote.exec(e);
    if (t) {
      let n = A(t[0], `
`).split(`
`), i = "", r = "", o = [];
      for (;n.length > 0; ) {
        let s = false, l = [], u;
        for (u = 0;u < n.length; u++)
          if (this.rules.other.blockquoteStart.test(n[u]))
            l.push(n[u]), s = true;
          else if (!s)
            l.push(n[u]);
          else
            break;
        n = n.slice(u);
        let c = l.join(`
`), p = c.replace(this.rules.other.blockquoteSetextReplace, `
    $1`).replace(this.rules.other.blockquoteSetextReplace2, "");
        i = i ? `${i}
${c}` : c, r = r ? `${r}
${p}` : p;
        let d = this.lexer.state.top;
        if (this.lexer.state.top = true, this.lexer.blockTokens(p, o, true), this.lexer.state.top = d, n.length === 0)
          break;
        let g = o.at(-1);
        if (g?.type === "code" || g?.type === "heading" || g?.type === "hr" || g?.type === "html")
          break;
        if (g?.type === "blockquote") {
          let k = g, P = n.join(`
`), R = k.raw + `
` + P.replace(this.rules.other.blockquoteSetextReplace2, ""), m = this.blockquote(R);
          o[o.length - 1] = m;
          let E = R.substring(m.raw.length).replace(/^\n/, ""), b = E ? E.split(`
`).length : 0, H = b ? n.slice(0, -b) : n;
          H.length > 0 && (i = `${i}
${H.join(`
`)}`), r = r.substring(0, r.length - k.text.length) + m.text;
          break;
        } else if (g?.type === "list") {
          let k = g, P = k.raw + `
` + n.join(`
`), R = this.list(P);
          o[o.length - 1] = R, i = i.substring(0, i.length - g.raw.length) + R.raw, r = r.substring(0, r.length - k.raw.length) + R.raw, n = P.substring(o.at(-1).raw.length).split(`
`);
          continue;
        }
      }
      return { type: "blockquote", raw: i, tokens: o, text: r };
    }
  }
  list(e) {
    let t = this.rules.block.list.exec(e);
    if (t) {
      let n = e, i = () => n.length - e.length, r = t[1].trim(), o = r.length > 1, s = { type: "list", raw: "", ordered: o, start: o ? +r.slice(0, -1) : "", loose: false, items: [] };
      r = o ? `\\d{1,9}\\${r.slice(-1)}` : `\\${r}`, this.options.pedantic && (r = o ? r : "[*+-]");
      let l = this.rules.other.listItemRegex(r), u = false;
      for (;e; ) {
        let p = false, d = "";
        if (!(t = l.exec(e)) || this.rules.block.hr.test(e))
          break;
        let g = i();
        e = e.substring(t[0].length);
        let k = t[2].split(`
`, 1)[0], P = t[1].length, R = this.options.pedantic ? X(k, P) : k.replace(this.rules.other.leadingSpaceTab, (W) => X(W, P)), m = e.split(`
`, 1)[0], E = !R.trim(), b = 0;
        if (this.options.pedantic ? (b = 2, d = R.trimStart()) : E ? b = P + 1 : (b = R.search(this.rules.other.nonSpaceChar), b = b > 4 ? 1 : b, d = R.slice(b), b += P), E && this.rules.other.blankLine.test(m) && (e = e.substring(m.length + 1), p = true), !p) {
          let W = this.rules.other.nextBulletRegex(b), ue = this.rules.other.hrRegex(b), pe = this.rules.other.fencesBeginRegex(b), ce = this.rules.other.headingBeginRegex(b), $e = this.rules.other.htmlBeginRegex(b), Le = this.rules.other.blockquoteBeginRegex(b);
          for (;e; ) {
            let he = e.split(`
`, 1)[0], G;
            if (m = he, this.options.pedantic ? (m = m.replace(this.rules.other.listReplaceNesting, "  "), G = m) : G = m.replace(this.rules.other.leadingSpaceTab, (Ae) => X(Ae)), pe.test(m) || ce.test(m) || $e.test(m) || Le.test(m) || W.test(m) || ue.test(m))
              break;
            if (G.search(this.rules.other.nonSpaceChar) >= b || !m.trim())
              d += `
` + G.slice(b);
            else {
              if (E || R.replace(this.rules.other.tabCharGlobal, "    ").search(this.rules.other.nonSpaceChar) >= 4 || pe.test(R) || ce.test(R) || ue.test(R))
                break;
              d += `
` + m;
            }
            E = !m.trim(), e = e.substring(he.length + 1), R = G.slice(b);
          }
        }
        let H = n.slice(g, i());
        s.loose || (u ? s.loose = true : this.rules.other.doubleBlankLine.test(H) && (u = true)), s.items.push({ type: "list_item", raw: H, task: !!this.options.gfm && this.rules.other.listIsTask.test(d), loose: false, text: d, tokens: [] });
      }
      let c = s.items.at(-1);
      if (c)
        c.raw = c.raw.trimEnd(), c.text = c.text.trimEnd();
      else
        return;
      s.raw = n.slice(0, i()).trimEnd();
      for (let p of s.items)
        if (this.lexer.state.top = false, p.tokens = this.lexer.blockTokens(p.text, []), !s.loose) {
          let d = p.tokens.filter((k) => k.type === "space"), g = d.length > 0 && d.some((k) => this.rules.other.anyLine.test(k.raw));
          s.loose = g;
        }
      for (let p of s.items) {
        let d = p.tokens[0];
        if (p.task && (d?.type === "text" || d?.type === "paragraph")) {
          p.text = p.text.replace(this.rules.other.listReplaceTask, ""), d.raw = d.raw.replace(this.rules.other.listReplaceTask, ""), d.text = d.text.replace(this.rules.other.listReplaceTask, "");
          for (let k = this.lexer.inlineQueue.length - 1;k >= 0; k--)
            if (this.rules.other.listIsTask.test(this.lexer.inlineQueue[k].src)) {
              this.lexer.inlineQueue[k].src = this.lexer.inlineQueue[k].src.replace(this.rules.other.listReplaceTask, "");
              break;
            }
          let g = this.rules.other.listTaskCheckbox.exec(p.raw);
          if (g) {
            let k = { type: "checkbox", raw: g[0] + " ", checked: g[0] !== "[ ]" };
            p.checked = k.checked, s.loose ? p.tokens[0] && ["paragraph", "text"].includes(p.tokens[0].type) && "tokens" in p.tokens[0] && p.tokens[0].tokens ? (p.tokens[0].raw = k.raw + p.tokens[0].raw, p.tokens[0].text = k.raw + p.tokens[0].text, p.tokens[0].tokens.unshift(k)) : p.tokens.unshift({ type: "paragraph", raw: k.raw, text: k.raw, tokens: [k] }) : p.tokens.unshift(k);
          }
        } else
          p.task && (p.task = false);
      }
      if (s.loose)
        for (let p of s.items) {
          p.loose = true;
          for (let d of p.tokens)
            d.type === "text" && (d.type = "paragraph");
        }
      return s;
    }
  }
  html(e) {
    let t = this.rules.block.html.exec(e);
    if (t) {
      let n = ae(t[0]);
      return { type: "html", block: true, raw: n, pre: t[1] === "pre" || t[1] === "script" || t[1] === "style", text: n };
    }
  }
  def(e) {
    let t = this.rules.block.def.exec(e);
    if (t) {
      if (!this.rules.other.startAngleBracket.test(t[2]) && le(t[2], "()") !== -1)
        return;
      let n = v(t[1]).replace(this.rules.other.multipleSpaceGlobal, " "), i = t[2] ? t[2].replace(this.rules.other.hrefBrackets, "$1").replace(this.rules.inline.anyPunctuation, "$1") : "", r = t[3] ? t[3].substring(1, t[3].length - 1).replace(this.rules.inline.anyPunctuation, "$1") : t[3];
      return { type: "def", tag: n, raw: A(t[0], `
`), href: i, title: r };
    }
  }
  table(e) {
    let t = this.rules.block.table.exec(e);
    if (!t || !this.rules.other.tableDelimiter.test(t[2]))
      return;
    let n = oe(t[1]), i = t[2].replace(this.rules.other.tableAlignChars, "").split("|"), r = t[3]?.trim() ? t[3].replace(this.rules.other.tableRowBlankLine, "").split(`
`) : [], o = { type: "table", raw: A(t[0], `
`), header: [], align: [], rows: [] };
    if (n.length === i.length) {
      for (let s of i)
        this.rules.other.tableAlignRight.test(s) ? o.align.push("right") : this.rules.other.tableAlignCenter.test(s) ? o.align.push("center") : this.rules.other.tableAlignLeft.test(s) ? o.align.push("left") : o.align.push(null);
      for (let s = 0;s < n.length; s++)
        o.header.push({ text: n[s], tokens: this.lexer.inline(n[s]), header: true, align: o.align[s] });
      for (let s of r)
        o.rows.push(oe(s, o.header.length).map((l, u) => ({ text: l, tokens: this.lexer.inline(l), header: false, align: o.align[u] })));
      return o;
    }
  }
  lheading(e) {
    let t = this.rules.block.lheading.exec(e);
    if (t) {
      let n = t[1].trim();
      return { type: "heading", raw: A(t[0], `
`), depth: t[2].charAt(0) === "=" ? 1 : 2, text: n, tokens: this.lexer.inline(n) };
    }
  }
  paragraph(e) {
    let t = this.rules.block.paragraph.exec(e);
    if (t) {
      let n = t[1].charAt(t[1].length - 1) === `
` ? t[1].slice(0, -1) : t[1];
      return { type: "paragraph", raw: t[0], text: n, tokens: this.lexer.inline(n) };
    }
  }
  text(e) {
    let t = this.rules.block.text.exec(e);
    if (t)
      return { type: "text", raw: t[0], text: t[0], tokens: this.lexer.inline(t[0]) };
  }
  escape(e) {
    let t = this.rules.inline.escape.exec(e);
    if (t)
      return { type: "escape", raw: t[0], text: t[1] };
  }
  tag(e) {
    let t = this.rules.inline.tag.exec(e);
    if (t)
      return !this.lexer.state.inLink && this.rules.other.startATag.test(t[0]) ? this.lexer.state.inLink = true : this.lexer.state.inLink && this.rules.other.endATag.test(t[0]) && (this.lexer.state.inLink = false), !this.lexer.state.inRawBlock && this.rules.other.startPreScriptTag.test(t[0]) ? this.lexer.state.inRawBlock = true : this.lexer.state.inRawBlock && this.rules.other.endPreScriptTag.test(t[0]) && (this.lexer.state.inRawBlock = false), { type: "html", raw: t[0], inLink: this.lexer.state.inLink, inRawBlock: this.lexer.state.inRawBlock, block: false, text: t[0] };
  }
  link(e) {
    if (this.lexer.state.linkParenPossible === false)
      return;
    let t = this.rules.inline.link.exec(e);
    if (t) {
      let n = t[0].charAt(0) === "!" ? 2 : 1;
      if (!this.options.pedantic && _e(e, t[1], n, this.rules))
        return;
      let i = t[2].trim();
      if (!this.options.pedantic && this.rules.other.startAngleBracket.test(i)) {
        if (!this.rules.other.endAngleBracket.test(i))
          return;
        let s = A(i.slice(0, -1), "\\");
        if ((i.length - s.length) % 2 === 0)
          return;
      } else {
        let s = le(t[2], "()");
        if (s === -2)
          return;
        if (s > -1) {
          let u = (t[0].indexOf("!") === 0 ? 5 : 4) + t[1].length + s;
          t[2] = t[2].substring(0, s), t[0] = t[0].substring(0, u).trim(), t[3] = "";
        }
      }
      let r = t[2], o = "";
      if (this.options.pedantic) {
        let s = this.rules.other.pedanticHrefTitle.exec(r);
        s && (r = s[1], o = s[3]);
      } else
        o = t[3] ? t[3].slice(1, -1) : "";
      return r = r.trim(), this.rules.other.startAngleBracket.test(r) && (this.options.pedantic && !this.rules.other.endAngleBracket.test(i) ? r = r.slice(1) : r = r.slice(1, -1)), Se(t, { href: r && r.replace(this.rules.inline.anyPunctuation, "$1"), title: o && o.replace(this.rules.inline.anyPunctuation, "$1") }, t[0], this.lexer, this.rules);
    }
  }
  reflink(e, t) {
    let n;
    if ((n = this.rules.inline.reflink.exec(e)) || (n = this.rules.inline.nolink.exec(e))) {
      let i = n[0].charAt(0) === "!" ? 2 : 1;
      if (!this.options.pedantic && _e(e, n[1], i, this.rules))
        return;
      let r = (n[2] || n[1]).replace(this.rules.other.multipleSpaceGlobal, " "), o = t[v(r)];
      if (!o) {
        let s = n[0].charAt(0);
        return { type: "text", raw: s, text: s };
      }
      return Se(n, o, n[0], this.lexer, this.rules);
    }
  }
  emStrong(e, t, n = "") {
    let i = this.rules.inline.emStrongLDelim.exec(e);
    if (!i || !i[1] && !i[2] && !i[3] && !i[4] || i[4] && n.match(this.rules.other.unicodeAlphaNumeric))
      return;
    if (!(i[1] || i[3] || "") || !n || this.rules.inline.punctuation.exec(n)) {
      let o = [...i[0]].length - 1, s, l, u = o, c = 0, p = i[0][0], d = n === p, g = p === "*" ? this.rules.inline.emStrongRDelimAst : this.rules.inline.emStrongRDelimUnd;
      for (g.lastIndex = 0, t = t.slice(-1 * e.length + o);(i = g.exec(t)) !== null; ) {
        if (s = i[1] || i[2] || i[3] || i[4] || i[5] || i[6], !s)
          continue;
        if (l = [...s].length, i[3] || i[4]) {
          u += l;
          continue;
        } else if (i[5] || i[6]) {
          if (o % 3 && !((o + l) % 3)) {
            c += l;
            continue;
          }
          if (d)
            break;
        }
        if (u -= l, u > 0)
          continue;
        l = Math.min(l, l + u + c);
        let k = [...i[0]][0].length, P = e.slice(0, o + i.index + k + l);
        if (Math.min(o, l) % 2) {
          let m = P.slice(1, -1);
          return { type: "em", raw: P, text: m, tokens: this.lexer.inlineTokens(m) };
        }
        let R = P.slice(2, -2);
        return { type: "strong", raw: P, text: R, tokens: this.lexer.inlineTokens(R) };
      }
    }
  }
  codespan(e) {
    let t = this.rules.inline.code.exec(e);
    if (t) {
      let n = t[2].replace(this.rules.other.newLineCharGlobal, " "), i = this.rules.other.nonSpaceChar.test(n), r = this.rules.other.startingSpaceChar.test(n) && this.rules.other.endingSpaceChar.test(n);
      return i && r && (n = n.substring(1, n.length - 1)), { type: "codespan", raw: t[0], text: n };
    }
  }
  br(e) {
    let t = this.rules.inline.br.exec(e);
    if (t)
      return { type: "br", raw: t[0] };
  }
  del(e, t, n = "") {
    let i = this.rules.inline.delLDelim.exec(e);
    if (!i)
      return;
    if (!(i[1] || "") || !n || this.rules.inline.punctuation.exec(n)) {
      let o = [...i[0]].length - 1, s, l, u = o, c = this.rules.inline.delRDelim;
      for (c.lastIndex = 0, t = t.slice(-1 * e.length + o);(i = c.exec(t)) !== null; ) {
        if (s = i[1] || i[2] || i[3] || i[4] || i[5] || i[6], !s || (l = [...s].length, l !== o))
          continue;
        if (i[3] || i[4]) {
          u += l;
          continue;
        }
        if (u -= l, u > 0)
          continue;
        l = Math.min(l, l + u);
        let p = [...i[0]][0].length, d = e.slice(0, o + i.index + p + l), g = d.slice(o, -o);
        return { type: "del", raw: d, text: g, tokens: this.lexer.inlineTokens(g) };
      }
    }
  }
  autolink(e) {
    let t = this.rules.inline.autolink.exec(e);
    if (t) {
      let n, i;
      return t[2] === "@" ? (n = t[1], i = "mailto:" + n) : (n = t[1], i = n), { type: "link", raw: t[0], text: n, href: i, autolink: true, tokens: [{ type: "text", raw: n, text: n }] };
    }
  }
  url(e) {
    let t;
    if (t = this.rules.inline.url.exec(e)) {
      let n, i;
      if (t[2] === "@")
        n = t[0], i = "mailto:" + n;
      else {
        let r;
        do
          r = t[0], t[0] = this.rules.inline._backpedal.exec(t[0])?.[0] ?? "";
        while (r !== t[0]);
        n = t[0], t[1] === "www." ? i = "http://" + t[0] : i = t[0];
      }
      return { type: "link", raw: t[0], text: n, href: i, autolink: true, tokens: [{ type: "text", raw: n, text: n }] };
    }
  }
  inlineText(e) {
    let t = this.rules.inline.text.exec(e);
    if (t) {
      let n = this.lexer.state.inRawBlock;
      return { type: "text", raw: t[0], text: n ? t[0] : ye(t[0]), escaped: n };
    }
  }
};
var T = class a {
  tokens;
  options;
  state;
  inlineQueue;
  tokenizer;
  constructor(e) {
    this.tokens = [], this.tokens.links = Object.create(null), this.options = e || y, this.options.tokenizer = this.options.tokenizer || new _, this.tokenizer = this.options.tokenizer, this.tokenizer.options = this.options, this.tokenizer.lexer = this, this.inlineQueue = [], this.state = { inLink: false, inRawBlock: false, linkEmitted: false, linkParenPossible: true, top: true };
    let t = { other: x, block: F.normal, inline: Z.normal };
    this.options.pedantic ? (t.block = F.pedantic, t.inline = Z.pedantic) : this.options.gfm && (t.block = F.gfm, this.options.breaks ? t.inline = Z.breaks : t.inline = Z.gfm), this.tokenizer.rules = t;
  }
  static get rules() {
    return { block: F, inline: Z };
  }
  static lex(e, t) {
    return new a(t).lex(e);
  }
  static lexInline(e, t) {
    return new a(t).inlineTokens(e);
  }
  lex(e) {
    e = e.replace(x.carriageReturn, `
`), this.blockTokens(e, this.tokens);
    for (let t = 0;t < this.inlineQueue.length; t++) {
      let n = this.inlineQueue[t];
      this.inlineTokens(n.src, n.tokens);
    }
    return this.inlineQueue = [], this.tokens;
  }
  blockTokens(e, t = [], n = false) {
    this.tokenizer.lexer = this, this.options.pedantic && (e = e.replace(x.tabCharGlobal, "    ").replace(x.spaceLine, ""));
    let i = 1 / 0;
    for (;e; ) {
      if (e.length < i)
        i = e.length;
      else {
        this.infiniteLoopError(e.charCodeAt(0));
        break;
      }
      let r;
      if (this.options.extensions?.block?.some((s) => (r = s.call({ lexer: this }, e, t)) ? (e = e.substring(r.raw.length), t.push(r), true) : false))
        continue;
      if (r = this.tokenizer.space(e)) {
        e = e.substring(r.raw.length);
        let s = t.at(-1);
        r.raw.length === 1 && s !== undefined ? s.raw += `
` : t.push(r);
        continue;
      }
      if (r = this.tokenizer.code(e)) {
        e = e.substring(r.raw.length);
        let s = t.at(-1);
        s?.type === "paragraph" || s?.type === "text" ? (s.raw += (s.raw.endsWith(`
`) ? "" : `
`) + r.raw, s.text += `
` + r.text, this.inlineQueue.at(-1).src = s.text) : t.push(r);
        continue;
      }
      if (r = this.tokenizer.fences(e)) {
        e = e.substring(r.raw.length), t.push(r);
        continue;
      }
      if (r = this.tokenizer.heading(e)) {
        e = e.substring(r.raw.length), t.push(r);
        continue;
      }
      if (r = this.tokenizer.hr(e)) {
        e = e.substring(r.raw.length), t.push(r);
        continue;
      }
      if (r = this.tokenizer.blockquote(e)) {
        e = e.substring(r.raw.length), t.push(r);
        continue;
      }
      if (r = this.tokenizer.list(e)) {
        e = e.substring(r.raw.length), t.push(r);
        continue;
      }
      if (r = this.tokenizer.html(e)) {
        e = e.substring(r.raw.length), t.push(r);
        continue;
      }
      if (r = this.tokenizer.def(e)) {
        e = e.substring(r.raw.length);
        let s = t.at(-1);
        s?.type === "paragraph" || s?.type === "text" ? (s.raw += (s.raw.endsWith(`
`) ? "" : `
`) + r.raw, s.text += `
` + r.raw, this.inlineQueue.at(-1).src = s.text) : this.tokens.links[r.tag] || (this.tokens.links[r.tag] = { href: r.href, title: r.title }, t.push(r));
        continue;
      }
      if (r = this.tokenizer.table(e)) {
        e = e.substring(r.raw.length), t.push(r);
        continue;
      }
      if (r = this.tokenizer.lheading(e)) {
        e = e.substring(r.raw.length), t.push(r);
        continue;
      }
      let o = e;
      if (this.options.extensions?.startBlock) {
        let s = 1 / 0, l = e.slice(1), u;
        this.options.extensions.startBlock.forEach((c) => {
          u = c.call({ lexer: this }, l), typeof u == "number" && u >= 0 && (s = Math.min(s, u));
        }), s < 1 / 0 && s >= 0 && (o = e.substring(0, s + 1));
      }
      if (this.state.top && (r = this.tokenizer.paragraph(o))) {
        let s = t.at(-1);
        n && s?.type === "paragraph" ? (s.raw += (s.raw.endsWith(`
`) ? "" : `
`) + r.raw, s.text += `
` + r.text, this.inlineQueue.pop(), this.inlineQueue.at(-1).src = s.text) : t.push(r), n = o.length !== e.length, e = e.substring(r.raw.length);
        continue;
      }
      if (r = this.tokenizer.text(e)) {
        e = e.substring(r.raw.length);
        let s = t.at(-1);
        s?.type === "text" ? (s.raw += (s.raw.endsWith(`
`) ? "" : `
`) + r.raw, s.text += `
` + r.text, this.inlineQueue.pop(), this.inlineQueue.at(-1).src = s.text) : t.push(r);
        continue;
      }
      if (e) {
        this.infiniteLoopError(e.charCodeAt(0));
        break;
      }
    }
    return this.state.top = true, t;
  }
  inline(e, t = []) {
    return this.inlineQueue.push({ src: e, tokens: t }), t;
  }
  linkInText(e) {
    if (!e.includes("["))
      return false;
    let t = this.tokenizer.rules.inline.link;
    for (let n of e.matchAll(this.tokenizer.rules.inline.blockSkip))
      if (t.test(n[0]) && e.charAt(n.index - 1) !== "!")
        return true;
    for (let n of e.matchAll(this.tokenizer.rules.inline.reflinkSearch)) {
      let i = n[0], r = i.lastIndexOf("[");
      if (!(i.charAt(0) === "!" || !Object.hasOwn(this.tokens.links, v(i.slice(r + 1, -1)))) && !(r > 1 && this.linkInText(i.slice(1, r - 1))))
        return true;
    }
    return false;
  }
  inlineTokens(e, t = []) {
    this.tokenizer.lexer = this;
    let n = this.state.linkParenPossible;
    this.state.linkParenPossible = n && e.includes(")");
    try {
      return this.#e(e, t);
    } finally {
      this.state.linkParenPossible = n;
    }
  }
  #e(e, t) {
    let n = e;
    if (this.tokens.links && e.includes("[")) {
      let s = this.tokenizer.rules.inline.reflinkSearch, l = (u) => {
        let c = u.lastIndexOf("[");
        if (!Object.hasOwn(this.tokens.links, v(u.slice(c + 1, -1))))
          return u;
        if (c > 1 && u.charAt(0) !== "!") {
          let p = u.slice(1, c - 1);
          if (this.linkInText(p))
            return "[" + p.replace(s, l) + "][" + "a".repeat(u.length - c - 2) + "]";
        }
        return "[" + "a".repeat(u.length - 2) + "]";
      };
      n = n.replace(s, l);
    }
    n = n.replace(this.tokenizer.rules.inline.anyPunctuationOutsideCode, (s, l, u) => u ? "+".repeat(s.length) : l ? l + s.slice(l.length, -l.length).replace(/`/g, "+") + l : s), n = n.replace(this.tokenizer.rules.inline.blockSkip, (s, l, u) => {
      let c = u ? u.length : 0;
      return s.slice(0, c) + "[" + "a".repeat(s.length - c - 2) + "]";
    }), n = this.options.hooks?.emStrongMask?.call({ lexer: this }, n) ?? n;
    let i = false, r = "", o = 1 / 0;
    for (;e; ) {
      if (e.length < o)
        o = e.length;
      else {
        this.infiniteLoopError(e.charCodeAt(0));
        break;
      }
      i || (r = ""), i = false;
      let s;
      if (this.options.extensions?.inline?.some((u) => (s = u.call({ lexer: this }, e, t)) ? (e = e.substring(s.raw.length), t.push(s), true) : false))
        continue;
      if (s = this.tokenizer.escape(e)) {
        e = e.substring(s.raw.length), t.push(s);
        continue;
      }
      if (s = this.tokenizer.tag(e)) {
        e = e.substring(s.raw.length), t.push(s);
        continue;
      }
      if (s = this.tokenizer.link(e)) {
        e = e.substring(s.raw.length), t.push(s);
        continue;
      }
      if (s = this.tokenizer.reflink(e, this.tokens.links)) {
        e = e.substring(s.raw.length);
        let u = t.at(-1);
        s.type === "text" && u?.type === "text" ? (u.raw += s.raw, u.text += s.text) : t.push(s);
        continue;
      }
      if (s = this.tokenizer.emStrong(e, n, r)) {
        e = e.substring(s.raw.length), t.push(s);
        continue;
      }
      if (s = this.tokenizer.codespan(e)) {
        e = e.substring(s.raw.length), t.push(s);
        continue;
      }
      if (s = this.tokenizer.br(e)) {
        e = e.substring(s.raw.length), t.push(s);
        continue;
      }
      if (s = this.tokenizer.del(e, n, r)) {
        e = e.substring(s.raw.length), t.push(s);
        continue;
      }
      if (s = this.tokenizer.autolink(e)) {
        e = e.substring(s.raw.length), t.push(s);
        continue;
      }
      if (!this.state.inLink && (s = this.tokenizer.url(e))) {
        e = e.substring(s.raw.length), t.push(s);
        continue;
      }
      let l = e;
      if (this.options.extensions?.startInline) {
        let u = 1 / 0, c = e.slice(1), p;
        this.options.extensions.startInline.forEach((d) => {
          p = d.call({ lexer: this }, c), typeof p == "number" && p >= 0 && (u = Math.min(u, p));
        }), u < 1 / 0 && u >= 0 && (l = e.substring(0, u + 1));
      }
      if (s = this.tokenizer.inlineText(l)) {
        e = e.substring(s.raw.length), s.raw.slice(-1) !== "_" && (r = s.raw.slice(-1)), i = true;
        let u = t.at(-1);
        u?.type === "text" ? (u.raw += s.raw, u.text += s.text) : t.push(s);
        continue;
      }
      if (e) {
        this.infiniteLoopError(e.charCodeAt(0));
        break;
      }
    }
    return t;
  }
  infiniteLoopError(e) {
    let t = "Infinite loop on byte: " + e;
    if (this.options.silent)
      console.error(t);
    else
      throw new Error(t);
  }
};
var $ = class {
  options;
  parser;
  constructor(e) {
    this.options = e || y;
  }
  space(e) {
    return "";
  }
  code({ text: e, lang: t, escaped: n }) {
    let i = (t || "").match(x.notSpaceStart)?.[0], r = e ? e.replace(x.endingNewline, "") + `
` : "";
    return i ? '<pre><code class="language-' + w(i) + '">' + (n ? r : w(r, true)) + `</code></pre>
` : "<pre><code>" + (n ? r : w(r, true)) + `</code></pre>
`;
  }
  blockquote({ tokens: e }) {
    return `<blockquote>
${this.parser.parse(e)}</blockquote>
`;
  }
  html({ text: e }) {
    return e;
  }
  def(e) {
    return "";
  }
  heading({ tokens: e, depth: t }) {
    return `<h${t}>${this.parser.parseInline(e)}</h${t}>
`;
  }
  hr(e) {
    return `<hr>
`;
  }
  list(e) {
    let { ordered: t, start: n } = e, i = "";
    for (let s = 0;s < e.items.length; s++) {
      let l = e.items[s];
      i += this.listitem(l);
    }
    let r = t ? "ol" : "ul", o = t && n !== 1 ? ' start="' + n + '"' : "";
    return "<" + r + o + `>
` + i + "</" + r + `>
`;
  }
  listitem(e) {
    return `<li>${this.parser.parse(e.tokens)}</li>
`;
  }
  checkbox({ checked: e }) {
    return "<input " + (e ? 'checked="" ' : "") + 'disabled="" type="checkbox"> ';
  }
  paragraph({ tokens: e }) {
    return `<p>${this.parser.parseInline(e)}</p>
`;
  }
  table(e) {
    let t = "", n = "";
    for (let r = 0;r < e.header.length; r++)
      n += this.tablecell(e.header[r]);
    t += this.tablerow({ text: n });
    let i = "";
    for (let r = 0;r < e.rows.length; r++) {
      let o = e.rows[r];
      n = "";
      for (let s = 0;s < o.length; s++)
        n += this.tablecell(o[s]);
      i += this.tablerow({ text: n });
    }
    return i && (i = `<tbody>${i}</tbody>`), `<table>
<thead>
` + t + `</thead>
` + i + `</table>
`;
  }
  tablerow({ text: e }) {
    return `<tr>
${e}</tr>
`;
  }
  tablecell(e) {
    let t = this.parser.parseInline(e.tokens), n = e.header ? "th" : "td";
    return (e.align ? `<${n} align="${e.align}">` : `<${n}>`) + t + `</${n}>
`;
  }
  strong({ tokens: e }) {
    return `<strong>${this.parser.parseInline(e)}</strong>`;
  }
  em({ tokens: e }) {
    return `<em>${this.parser.parseInline(e)}</em>`;
  }
  codespan({ text: e }) {
    return `<code>${w(e, true)}</code>`;
  }
  br(e) {
    return "<br>";
  }
  del({ tokens: e }) {
    return `<del>${this.parser.parseInline(e)}</del>`;
  }
  link({ href: e, title: t, text: n, tokens: i, autolink: r }) {
    let o = r ? w(n, true) : this.parser.parseInline(i), s = ie(e);
    if (s === null)
      return o;
    e = w(s, r);
    let l = '<a href="' + e + '"';
    return t && (l += ' title="' + w(t) + '"'), l += ">" + o + "</a>", l;
  }
  image({ href: e, title: t, text: n, tokens: i }) {
    i && (n = this.parser.parseInline(i, this.parser.textRenderer));
    let r = ie(e);
    if (r === null)
      return w(n);
    e = r;
    let o = `<img src="${w(e)}" alt="${w(n)}"`;
    return t && (o += ` title="${w(t)}"`), o += ">", o;
  }
  text(e) {
    return "tokens" in e && e.tokens ? this.parser.parseInline(e.tokens) : ("escaped" in e) && e.escaped ? e.text : w(e.text);
  }
};
var z = class {
  strong({ text: e }) {
    return e;
  }
  em({ text: e }) {
    return e;
  }
  codespan({ text: e }) {
    return e;
  }
  del({ text: e }) {
    return e;
  }
  html({ text: e }) {
    return e;
  }
  text({ text: e }) {
    return e;
  }
  link({ text: e }) {
    return "" + e;
  }
  image({ text: e }) {
    return "" + e;
  }
  br() {
    return "";
  }
  checkbox({ raw: e }) {
    return e;
  }
};
var O = class a {
  options;
  renderer;
  textRenderer;
  constructor(e) {
    this.options = e || y, this.options.renderer = this.options.renderer || new $, this.renderer = this.options.renderer, this.renderer.options = this.options, this.renderer.parser = this, this.textRenderer = new z;
  }
  static parse(e, t) {
    return new a(t).parse(e);
  }
  static parseInline(e, t) {
    return new a(t).parseInline(e);
  }
  parse(e) {
    this.renderer.parser = this;
    let t = "";
    for (let n = 0;n < e.length; n++) {
      let i = e[n];
      if (this.options.extensions?.renderers?.[i.type]) {
        let o = i, s = this.options.extensions.renderers[o.type].call({ parser: this }, o);
        if (s !== false || !["space", "hr", "heading", "code", "table", "blockquote", "list", "checkbox", "html", "def", "paragraph", "text"].includes(o.type)) {
          t += s || "";
          continue;
        }
      }
      let r = i;
      switch (r.type) {
        case "space": {
          t += this.renderer.space(r);
          break;
        }
        case "hr": {
          t += this.renderer.hr(r);
          break;
        }
        case "heading": {
          t += this.renderer.heading(r);
          break;
        }
        case "code": {
          t += this.renderer.code(r);
          break;
        }
        case "table": {
          t += this.renderer.table(r);
          break;
        }
        case "blockquote": {
          t += this.renderer.blockquote(r);
          break;
        }
        case "list": {
          t += this.renderer.list(r);
          break;
        }
        case "checkbox": {
          t += this.renderer.checkbox(r);
          break;
        }
        case "html": {
          t += this.renderer.html(r);
          break;
        }
        case "def": {
          t += this.renderer.def(r);
          break;
        }
        case "paragraph": {
          t += this.renderer.paragraph(r);
          break;
        }
        case "text": {
          t += this.renderer.text(r);
          break;
        }
        default: {
          let o = 'Token with "' + r.type + '" type was not found.';
          if (this.options.silent)
            return console.error(o), "";
          throw new Error(o);
        }
      }
    }
    return t;
  }
  parseInline(e, t = this.renderer) {
    this.renderer.parser = this;
    let n = "";
    for (let i = 0;i < e.length; i++) {
      let r = e[i];
      if (this.options.extensions?.renderers?.[r.type]) {
        let s = this.options.extensions.renderers[r.type].call({ parser: this }, r);
        if (s !== false || !["escape", "html", "link", "image", "checkbox", "strong", "em", "codespan", "br", "del", "text"].includes(r.type)) {
          n += s || "";
          continue;
        }
      }
      let o = r;
      switch (o.type) {
        case "escape": {
          n += t.text(o);
          break;
        }
        case "html": {
          n += t.html(o);
          break;
        }
        case "link": {
          n += t.link(o);
          break;
        }
        case "image": {
          n += t.image(o);
          break;
        }
        case "checkbox": {
          n += t.checkbox(o);
          break;
        }
        case "strong": {
          n += t.strong(o);
          break;
        }
        case "em": {
          n += t.em(o);
          break;
        }
        case "codespan": {
          n += t.codespan(o);
          break;
        }
        case "br": {
          n += t.br(o);
          break;
        }
        case "del": {
          n += t.del(o);
          break;
        }
        case "text": {
          n += t.text(o);
          break;
        }
        default: {
          let s = 'Token with "' + o.type + '" type was not found.';
          if (this.options.silent)
            return console.error(s), "";
          throw new Error(s);
        }
      }
    }
    return n;
  }
};
var L = class {
  options;
  block;
  constructor(e) {
    this.options = e || y;
  }
  static passThroughHooks = new Set(["preprocess", "postprocess", "processAllTokens", "emStrongMask"]);
  static passThroughHooksRespectAsync = new Set(["preprocess", "postprocess", "processAllTokens"]);
  preprocess(e) {
    return e;
  }
  postprocess(e) {
    return e;
  }
  processAllTokens(e) {
    return e;
  }
  emStrongMask(e) {
    return e;
  }
  provideLexer(e = this.block) {
    return e ? T.lex : T.lexInline;
  }
  provideParser(e = this.block) {
    return e ? O.parse : O.parseInline;
  }
};
function C(a, e) {
  if (Array.isArray(e))
    for (let t = 0;t < e.length; t++)
      a.push(e[t]);
  else
    a.push(e);
}
var U = class {
  defaults = B();
  options = this.setOptions;
  parse = this.parseMarkdown(true);
  parseInline = this.parseMarkdown(false);
  Parser = O;
  Renderer = $;
  TextRenderer = z;
  Lexer = T;
  Tokenizer = _;
  Hooks = L;
  constructor(...e) {
    this.use(...e);
  }
  walkTokens(e, t) {
    let n = [];
    for (let i of e)
      switch (C(n, t.call(this, i)), i.type) {
        case "table": {
          let r = i;
          for (let o of r.header)
            C(n, this.walkTokens(o.tokens, t));
          for (let o of r.rows)
            for (let s of o)
              C(n, this.walkTokens(s.tokens, t));
          break;
        }
        case "list": {
          let r = i;
          C(n, this.walkTokens(r.items, t));
          break;
        }
        default: {
          let r = i;
          this.defaults.extensions?.childTokens?.[r.type] ? this.defaults.extensions.childTokens[r.type].forEach((o) => {
            let s = r[o].flat(1 / 0);
            C(n, this.walkTokens(s, t));
          }) : r.tokens && C(n, this.walkTokens(r.tokens, t));
        }
      }
    return n;
  }
  use(...e) {
    let t = this.defaults.extensions || { renderers: {}, childTokens: {} };
    return e.forEach((n) => {
      let i = { ...n };
      if (i.async = this.defaults.async || i.async || false, n.extensions && (n.extensions.forEach((r) => {
        if (!r.name)
          throw new Error("extension name required");
        if ("renderer" in r) {
          let o = t.renderers[r.name];
          o ? t.renderers[r.name] = function(...s) {
            let l = r.renderer.apply(this, s);
            return l === false && (l = o.apply(this, s)), l;
          } : t.renderers[r.name] = r.renderer;
        }
        if ("tokenizer" in r) {
          if (!r.level || r.level !== "block" && r.level !== "inline")
            throw new Error("extension level must be 'block' or 'inline'");
          let o = t[r.level];
          o ? o.unshift(r.tokenizer) : t[r.level] = [r.tokenizer], r.start && (r.level === "block" ? t.startBlock ? t.startBlock.push(r.start) : t.startBlock = [r.start] : r.level === "inline" && (t.startInline ? t.startInline.push(r.start) : t.startInline = [r.start]));
        }
        "childTokens" in r && r.childTokens && (t.childTokens[r.name] = r.childTokens);
      }), i.extensions = t), n.renderer) {
        let r = this.defaults.renderer || new $(this.defaults);
        for (let o in n.renderer) {
          if (!(o in r))
            throw new Error(`renderer '${o}' does not exist`);
          if (["options", "parser"].includes(o))
            continue;
          let s = o, l = n.renderer[s], u = r[s];
          r[s] = (...c) => {
            let p = l.apply(r, c);
            return p === false && (p = u.apply(r, c)), p || "";
          };
        }
        i.renderer = r;
      }
      if (n.tokenizer) {
        let r = this.defaults.tokenizer || new _(this.defaults);
        for (let o in n.tokenizer) {
          if (!(o in r))
            throw new Error(`tokenizer '${o}' does not exist`);
          if (["options", "rules", "lexer"].includes(o))
            continue;
          let s = o, l = n.tokenizer[s], u = r[s];
          r[s] = (...c) => {
            let p = l.apply(r, c);
            return p === false && (p = u.apply(r, c)), p;
          };
        }
        i.tokenizer = r;
      }
      if (n.hooks) {
        let r = this.defaults.hooks || new L;
        for (let o in n.hooks) {
          if (!(o in r))
            throw new Error(`hook '${o}' does not exist`);
          if (["options", "block"].includes(o))
            continue;
          let s = o, l = n.hooks[s], u = r[s];
          L.passThroughHooks.has(o) ? r[s] = (c) => {
            if (this.defaults.async && L.passThroughHooksRespectAsync.has(o))
              return (async () => {
                let d = await l.call(r, c);
                return u.call(r, d);
              })();
            let p = l.call(r, c);
            return u.call(r, p);
          } : r[s] = (...c) => {
            if (this.defaults.async)
              return (async () => {
                let d = await l.apply(r, c);
                return d === false && (d = await u.apply(r, c)), d;
              })();
            let p = l.apply(r, c);
            return p === false && (p = u.apply(r, c)), p;
          };
        }
        i.hooks = r;
      }
      if (n.walkTokens) {
        let r = this.defaults.walkTokens, o = n.walkTokens;
        i.walkTokens = function(s) {
          let l = [];
          return l.push(o.call(this, s)), r && C(l, r.call(this, s)), l;
        };
      }
      this.defaults = { ...this.defaults, ...i };
    }), this;
  }
  setOptions(e) {
    return this.defaults = { ...this.defaults, ...e }, this;
  }
  lexer(e, t) {
    return T.lex(e, t ?? this.defaults);
  }
  parser(e, t) {
    return O.parse(e, t ?? this.defaults);
  }
  parseMarkdown(e) {
    return (n, i) => {
      let r = { ...i }, o = { ...this.defaults, ...r }, s = this.onError(!!o.silent, !!o.async);
      if (this.defaults.async === true && r.async === false)
        return s(new Error("marked(): The async option was set to true by an extension. Remove async: false from the parse options object to return a Promise."));
      if (typeof n > "u" || n === null)
        return s(new Error("marked(): input parameter is undefined or null"));
      if (typeof n != "string")
        return s(new Error("marked(): input parameter is of type " + Object.prototype.toString.call(n) + ", string expected"));
      if (o.hooks && (o.hooks.options = o, o.hooks.block = e), o.async)
        return (async () => {
          let l = o.hooks ? await o.hooks.preprocess(n) : n, c = await (o.hooks ? await o.hooks.provideLexer(e) : e ? T.lex : T.lexInline)(l, o), p = o.hooks ? await o.hooks.processAllTokens(c) : c;
          o.walkTokens && await Promise.all(this.walkTokens(p, o.walkTokens));
          let g = await (o.hooks ? await o.hooks.provideParser(e) : e ? O.parse : O.parseInline)(p, o);
          return o.hooks ? await o.hooks.postprocess(g) : g;
        })().catch(s);
      try {
        o.hooks && (n = o.hooks.preprocess(n));
        let u = (o.hooks ? o.hooks.provideLexer(e) : e ? T.lex : T.lexInline)(n, o);
        o.hooks && (u = o.hooks.processAllTokens(u)), o.walkTokens && this.walkTokens(u, o.walkTokens);
        let p = (o.hooks ? o.hooks.provideParser(e) : e ? O.parse : O.parseInline)(u, o);
        return o.hooks && (p = o.hooks.postprocess(p)), p;
      } catch (l) {
        return s(l);
      }
    };
  }
  onError(e, t) {
    return (n) => {
      if (n.message += `
Please report this to https://github.com/markedjs/marked.`, e) {
        let i = "<p>An error occurred:</p><pre>" + w(n.message + "", true) + "</pre>";
        return t ? Promise.resolve(i) : i;
      }
      if (t)
        return Promise.reject(n);
      throw n;
    };
  }
};
var I = new U;
function f(a, e) {
  return I.parse(a, e);
}
f.options = f.setOptions = function(a) {
  return I.setOptions(a), f.defaults = I.defaults, V(f.defaults), f;
};
f.getDefaults = B;
f.defaults = y;
function At(...a) {
  return I.use(...a), f.defaults = I.defaults, V(f.defaults), f;
}
f.use = At;
f.walkTokens = function(a, e) {
  return I.walkTokens(a, e);
};
f.parseInline = I.parseInline;
f.Parser = O;
f.parser = O.parse;
f.Renderer = $;
f.TextRenderer = z;
f.Lexer = T;
f.lexer = T.lex;
f.Tokenizer = _;
f.Hooks = L;
f.parse = f;
var Rn = f.options;
var Tn = f.setOptions;
var On = f.walkTokens;
var wn = f.parseInline;
var yn = O.parse;
var Sn = T.lex;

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
var ATX_HEADING = /^ {0,3}(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/;
var HTML_HEADING = /^\s*<h([1-6])\b[^>]*>(.*?)<\/h\1>/i;
var SETEXT_RULE = /^ {0,3}(=+|-+)\s*$/;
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
function countWords(text) {
  return text.split(/\s+/).filter(Boolean).length;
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

// ../../src/features/technical-audit/html-parts.ts
var ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " "
};
function decode(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code) => {
    if (code[0] === "#") {
      const point = code[1]?.toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(point) && point > 0 && point < 1114112 ? String.fromCodePoint(point) : whole;
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}
function attributes(tag) {
  const found = new Map;
  const pattern = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  for (const match of tag.matchAll(pattern)) {
    const name = match[1]?.toLowerCase();
    if (name && !found.has(name))
      found.set(name, decode(match[2] ?? match[3] ?? match[4] ?? ""));
  }
  return found;
}

// ../../src/features/technical-audit/html-blocks.ts
var TAG = /<(\/?)([a-zA-Z][\w-]*)\b((?:"[^"]*"|'[^']*'|[^"'>])*)>/g;
var VOID = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr"
]);
function tagOf(match) {
  const name = (match[2] ?? "").toLowerCase();
  const start = match.index;
  return {
    name,
    closing: match[1] === "/",
    attrs: match[3] ?? "",
    start,
    end: start + match[0].length,
    empty: VOID.has(name) || match[0].endsWith("/>")
  };
}
function advance(open, tag) {
  if (tag.name !== open.tag.name)
    return open;
  const depth = open.depth + (tag.closing ? -1 : 1);
  return depth === 0 ? { start: open.tag.start, end: tag.end } : { tag: open.tag, depth };
}
function blocks(html, matches) {
  const ranges = [];
  let open = null;
  for (const match of html.matchAll(TAG)) {
    const tag = tagOf(match);
    if (tag.empty)
      continue;
    if (!open) {
      open = !tag.closing && matches(tag.name, tag.attrs) ? { tag, depth: 1 } : null;
      continue;
    }
    const next = advance(open, tag);
    if ("tag" in next)
      open = next;
    else {
      ranges.push(next);
      open = null;
    }
  }
  if (open)
    ranges.push({ start: open.tag.start, end: open.tag.end });
  return ranges;
}
function without(html, ranges) {
  let kept = "";
  let at = 0;
  for (const range of ranges) {
    kept += html.slice(at, range.start);
    at = range.end;
  }
  return kept + html.slice(at);
}
function inside(html, name) {
  const [first] = blocks(html, (tag) => tag === name);
  if (!first)
    return null;
  const opening = html.slice(first.start).match(TAG)?.[0] ?? "";
  const start = first.start + opening.length;
  return first.end === start ? html.slice(start) : html.slice(start, first.end);
}
function stripped(html) {
  return html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|noscript|template|svg|select)\b[\s\S]*?<\/\1\s*>/gi, " ");
}
function text(html) {
  return decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

// ../../src/features/technical-audit/content-links.ts
var LINK_LIMIT = 300;
var ANCHOR_LIMIT = 120;
var HEADING_LIMIT = 20;
var NAVIGATION_LIMIT = 200;
var CHROME_TAGS = new Set(["nav", "header", "footer", "aside"]);
var CHROME_ROLES = new Set(["navigation", "banner", "contentinfo", "complementary"]);
var ANCHOR = /<a\b((?:"[^"]*"|'[^']*'|[^"'>])*)>([\s\S]*?)<\/a\s*>/gi;
function isChrome(name, attrs) {
  if (CHROME_TAGS.has(name))
    return true;
  const role = attributes(attrs).get("role")?.trim().toLowerCase();
  return role !== undefined && CHROME_ROLES.has(role);
}
function bareHost(url) {
  return url.host.toLowerCase().replace(/^www\./, "");
}
function internal(href, base) {
  const url = href ? URL.parse(href.trim(), base) : null;
  if (!url || url.protocol !== "https:" && url.protocol !== "http:")
    return null;
  if (bareHost(url) !== bareHost(base))
    return null;
  if (/\.(?:pdf|jpe?g|png|gif|webp|svg|zip|mp4|mp3|css|js|xml|txt)$/i.test(url.pathname))
    return null;
  url.hash = "";
  return url.href;
}
function anchorText(attrs, inner) {
  const image = /<img\b((?:"[^"]*"|'[^']*'|[^"'>])*)>/i.exec(inner)?.[1];
  const fallback = attrs.get("aria-label") ?? (image ? attributes(image).get("alt") : "") ?? "";
  return (text(inner) || fallback.trim()).slice(0, ANCHOR_LIMIT).trim();
}
function bodyLinks(content, base, self) {
  const found = [];
  let offset = 0;
  let last = 0;
  for (const match of content.matchAll(ANCHOR)) {
    const before = text(content.slice(last, match.index));
    offset += before ? before.length + 1 : 0;
    const attrs = attributes(match[1] ?? "");
    const url = internal(attrs.get("href"), base);
    const anchor = anchorText(attrs, match[2] ?? "");
    if (url && urlKey(url) !== self)
      found.push({ url, anchor, offset });
    offset += anchor.length + 1;
    last = match.index + match[0].length;
  }
  const total = Math.max(1, offset + text(content.slice(last)).length);
  const seen = new Set;
  return found.filter((link) => {
    const key = urlKey(link.url);
    if (seen.has(key))
      return false;
    seen.add(key);
    return true;
  }).slice(0, LINK_LIMIT).map((link) => ({
    url: link.url,
    anchor: link.anchor,
    at: Math.round(link.offset / total * 1000) / 1000
  }));
}
function navigationLinks(html, base) {
  const urls = blocks(html, isChrome).flatMap((range) => [...html.slice(range.start, range.end).matchAll(ANCHOR)].flatMap((match) => {
    const url = internal(attributes(match[1] ?? "").get("href"), base);
    return url ? [url] : [];
  }));
  return [...new Set(urls)].slice(0, NAVIGATION_LIMIT);
}
function contentLinks(html, pageUrl, options = {}) {
  const base = new URL(pageUrl);
  const clean = stripped(html);
  const body = inside(clean, "body") ?? clean;
  const main = inside(body, "main") ?? body;
  const content = without(main, blocks(main, isChrome));
  const headings = [...content.matchAll(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi)].map((match) => text(match[2] ?? "").slice(0, 200)).filter(Boolean).slice(0, HEADING_LIMIT);
  return {
    url: pageUrl,
    links: bodyLinks(content, base, urlKey(pageUrl)),
    headings,
    words: text(content).split(" ").filter(Boolean).length,
    navigation: options.navigation ? navigationLinks(body, base) : []
  };
}

// src/internal-links-content.ts
var EXTENSION = /\.mdx?$/i;
async function readContent(directory) {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile() && EXTENSION.test(entry.name)).map((entry) => relative(directory, join(entry.parentPath, entry.name)).split(sep).join("/")).filter((file) => !file.split("/").some((part) => part.startsWith("."))).toSorted((a, b) => a.localeCompare(b));
  return Promise.all(files.map(async (file) => {
    try {
      return { file, markdown: await readFile(join(directory, file), "utf8") };
    } catch (cause) {
      throw new Error(`${file}: ${reason(cause)}`, { cause });
    }
  }));
}
function scalar(value) {
  const single = /^'((?:[^']|'')*)'(?:\s+#.*)?$/.exec(value);
  if (single?.[1] !== undefined)
    return single[1].replaceAll("''", "'");
  const quoted = /^("(?:[^"\\]|\\.)*")(?:\s+#.*)?$/.exec(value)?.[1];
  if (quoted) {
    const decoded = JSON.parse(quoted);
    if (typeof decoded === "string")
      return decoded;
  }
  if (/^["'[\]{>|&*!]/.test(value))
    throw new Error("Expected a single-line string");
  return value.replace(/(?:^|\s+)#.*$/, "").trimEnd();
}
function document(markdown) {
  const lines = markdown.replace(/^\uFEFF/, "").replace(/\r\n?/g, `
`).split(`
`);
  const meta = new Map;
  if (lines[0]?.trimEnd() !== "---")
    return { body: lines.join(`
`), offset: 0, meta };
  const end = lines.findIndex((line, index) => index > 0 && /^(?:---|\.\.\.)\s*$/.test(line));
  if (end < 0)
    throw new Error("Unclosed frontmatter");
  for (const line of lines.slice(1, end)) {
    const field = /^(title|slug):\s*(.*?)\s*$/.exec(line);
    if (field?.[1] && field[2])
      meta.set(field[1], scalar(field[2]));
  }
  return { body: lines.slice(end + 1).join(`
`), offset: end + 1, meta };
}
function isRoute(path) {
  return !/[?#\\\s]/u.test(path) && !path.includes("//") && !path.split("/").some((part) => /^(?:\.|%2e){1,2}$/i.test(part)) && !/^[a-z][a-z\d+.-]*:/i.test(path);
}
function publicUrl(file, slug, site, prefix) {
  if (slug && !isRoute(slug))
    throw new Error(`Invalid slug ${slug}`);
  if (slug?.startsWith("/"))
    return new URL(slug, site).href;
  const fallback = file.replace(EXTENSION, "").replace(/(^|\/)index$/i, "$1").split("/").map(encodeURIComponent).join("/");
  return new URL(`${prefix}/${slug || fallback}`, site).href;
}
function pageUrl(site, path) {
  const url = new URL(site);
  url.pathname = path.replace(/\/+$/, "") || "/";
  return url.href;
}
function proseSentences(body, offset, tokens) {
  const found = [];
  let at = 0;
  let line = offset + 1;
  let preceding = 0;
  for (const token of tokens) {
    const start = body.indexOf(token.raw, at);
    if (start < 0)
      continue;
    const gap = body.slice(at, start);
    line += gap.split(`
`).length - 1;
    preceding += countWords(gap);
    at = start + token.raw.length;
    if (token.type === "paragraph" && !/^(?:import|export)\s/.test(token.raw)) {
      for (const sentence of sentences(token.raw)) {
        const visible = text(f.parseInline(sentence.text, { async: false }));
        found.push({
          line: line + token.raw.slice(0, sentence.index).split(`
`).length - 1,
          sentence: visible,
          preceding,
          topics: new Set(words(visible))
        });
        preceding += countWords(visible);
      }
    } else {
      preceding += countWords(token.raw);
    }
    line += token.raw.split(`
`).length - 1;
  }
  return found;
}
function readPage({ file, markdown }, site, prefix) {
  try {
    const { body, offset, meta } = document(markdown);
    const url = publicUrl(file, meta.get("slug"), site, prefix);
    const tokens = f.lexer(body);
    const read = contentLinks(f.parser(tokens), url);
    const headings = headingsOf(splitLines(body)).map(({ text: markdown, level }) => ({
      level,
      text: text(f.parseInline(markdown, { async: false }))
    }));
    const mainHeading = headings.find(({ level, text }) => level === 1 && text)?.text;
    const title = meta.get("title") || mainHeading || headings.find(({ text }) => text)?.text || null;
    const links = {
      ...read,
      headings: [
        ...new Set([mainHeading ?? title, ...headings.map((heading) => heading.text)])
      ].filter((heading) => Boolean(heading)),
      links: read.links.map((link) => ({
        ...link,
        url: pageUrl(site, new URL(link.url).pathname)
      }))
    };
    return {
      file,
      url: pageUrl(site, new URL(url).pathname),
      title,
      sentences: proseSentences(body, offset, tokens),
      links,
      finalUrl: null,
      clicks: 0,
      impressions: 0
    };
  } catch (cause) {
    throw new Error(`${file}: ${reason(cause)}`, { cause });
  }
}
function placement(page, suggestion) {
  const anchorTopics = [...new Set(words(suggestion.anchor ?? ""))];
  const minimumAnchorTopics = Math.min(LINK_RULES.minSharedTopics, anchorTopics.length);
  let closest = null;
  let distance = Infinity;
  for (const { line, sentence, preceding, topics } of page.sentences) {
    const shared = suggestion.shared.filter((word) => topics.has(word));
    const matchingAnchorTopics = anchorTopics.filter((word) => topics.has(word));
    const nextDistance = Math.abs(preceding - suggestion.placeWithinWords);
    if (shared.length >= LINK_RULES.minSharedTopics && matchingAnchorTopics.length >= minimumAnchorTopics && nextDistance < distance) {
      closest = { line, sentence };
      distance = nextDistance;
    }
  }
  return closest;
}

// src/internal-links.ts
var USAGE = `Usage: internal-links <content-dir> --site <https://example.com> [--route-prefix /blog] [--json] [--help]
Checks links among local Markdown and MDX pages. Makes no network requests.`;
function argumentsFor(argv, io) {
  const { values, positionals } = parseArgs({
    args: [...argv],
    allowPositionals: true,
    options: {
      site: { type: "string" },
      "route-prefix": { type: "string", default: "/" },
      json: { type: "boolean" },
      help: { type: "boolean", short: "h" }
    }
  });
  if (values.help) {
    io.stdout(USAGE);
    return null;
  }
  const [directory] = positionals;
  if (!directory || positionals.length !== 1)
    throw new Error("Pass one content directory.");
  const site = values.site ? URL.parse(values.site) : null;
  if (!site || !/^https?:\/\//i.test(values.site ?? "") || site.href !== `${site.origin}/`) {
    throw new Error("Pass --site with an HTTP(S) origin, such as https://example.com.");
  }
  const prefix = values["route-prefix"];
  if (!prefix.startsWith("/") || !isRoute(prefix)) {
    throw new Error("Pass --route-prefix as a path, such as /blog.");
  }
  return { directory, site: site.origin, prefix: prefix.replace(/\/$/, ""), json: !!values.json };
}
function report(input, files) {
  if (!files.length)
    throw new Error("No Markdown or MDX files found.");
  const pages = files.toSorted((a, b) => a.file.localeCompare(b.file)).map((file) => readPage(file, input.site, input.prefix));
  const byKey = new Map;
  for (const page of pages) {
    const key = urlKey(page.url);
    const duplicate = byKey.get(key);
    if (duplicate) {
      throw new Error(`Duplicate public path ${pathLabel(page.url)} in ${duplicate.file} and ${page.file}.`);
    }
    byKey.set(key, page);
  }
  const map = buildLinkMap({ week: "", site: input.site, pages, moneyPages: new Set });
  const inventory = pages.map(({ file, url, title }) => ({
    key: urlKey(url),
    page: { file, path: pathLabel(url), title }
  }));
  const orphans = inventory.filter(({ key }) => inboundCount(map, key) === 0);
  const noOutgoing = inventory.filter(({ key }) => [...map.outbound.get(key) ?? []].every((target) => !map.nodes.has(target)));
  const missing = pages.flatMap((page) => page.links.links.flatMap(({ url, anchor }) => map.nodes.has(urlKey(url)) ? [] : [{ file: page.file, targetPath: pathLabel(url), anchor }]));
  const folder = (path) => path.slice(0, path.lastIndexOf("/"));
  const contentFolders = new Set(inventory.map(({ page }) => folder(page.path)));
  const { prefix } = input;
  const underPrefix = ({ targetPath }) => prefix === "" ? contentFolders.has(folder(targetPath)) : targetPath === prefix || targetPath.startsWith(`${prefix}/`);
  const brokenLinks = missing.filter(underPrefix);
  const otherLinks = missing.filter((link) => !underPrefix(link));
  const planned = new Map;
  const suggestions = [...map.nodes.values()].filter((node) => isContentPath(node.url)).sort((a, b) => inboundCount(map, a.key) - inboundCount(map, b.key)).flatMap((target) => suggestLinks(map, target, new Map(planned)).flatMap((suggestion) => {
    const page = byKey.get(suggestion.source.key);
    if (!page || !suggestion.anchor)
      return [];
    const match = placement(page, suggestion);
    if (!match)
      return [];
    const key = anchorKey(suggestion.anchor);
    planned.set(key, (planned.get(key) ?? 0) + 1);
    return [
      {
        file: page.file,
        targetPath: pathLabel(target.url),
        anchor: suggestion.anchor,
        ...match
      }
    ];
  }));
  return {
    site: input.site,
    directory: input.directory,
    routePrefix: input.prefix || "/",
    pages: inventory.map(({ page }) => page),
    orphans: orphans.map(({ page }) => page),
    noOutgoing: noOutgoing.map(({ page }) => page),
    brokenLinks,
    otherLinks,
    suggestions
  };
}
function textResult(result) {
  const { directory, pages, orphans, noOutgoing, brokenLinks, otherLinks, suggestions } = result;
  const others = [...new Set(otherLinks.map(({ targetPath }) => targetPath))];
  return [
    `Checked ${pages.length} content page(s) in ${directory}`,
    "",
    `Orphan pages (${orphans.length})`,
    ...orphans.map(({ file, path }) => `  ${path} (${file})`),
    "",
    `Pages with no links to other content pages (${noOutgoing.length})`,
    ...noOutgoing.map(({ file, path }) => `  ${path} (${file})`),
    "",
    `Broken links under ${result.routePrefix} (${brokenLinks.length})`,
    ...brokenLinks.map(({ file, targetPath, anchor }) => `  ${file} -> ${targetPath} (${anchor})`),
    "",
    `Other internal paths not in this content, not checked (${others.length})`,
    ...others.length ? [`  ${others.join(", ")}`] : [],
    "",
    `Suggested links (${suggestions.length})`,
    ...suggestions.map(({ file, line, targetPath, anchor, sentence }) => `  ${file}:${line} -> ${targetPath} as "${anchor}"
    ${sentence}`)
  ].join(`
`);
}
async function main(argv, io) {
  let input;
  try {
    input = argumentsFor(argv, io);
  } catch (cause) {
    return usageError(io, USAGE, reason(cause));
  }
  if (!input)
    return 0;
  try {
    const result = report(input, await io.readContent(input.directory));
    printResult(io, input.json, result, textResult(result));
    return result.orphans.length || result.brokenLinks.length ? 1 : 0;
  } catch (cause) {
    io.stderr(`Could not audit ${input.directory}: ${reason(cause)}`);
    return 2;
  }
}
if (isMain(import.meta))
  process.exitCode = await main(process.argv.slice(2), { ...stdio, readContent });
export {
  main
};
