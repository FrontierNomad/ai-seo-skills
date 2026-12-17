---
name: indexnow
description: Set up IndexNow and tell Bing and other participating search engines about new or changed pages after a deploy. Use when someone asks how to submit URLs to Bing, verify an IndexNow key, or notify search engines from CI.
---

# IndexNow

Publish a key file on your site, then tell participating search engines which pages changed. A submission tells the engines about a URL. Indexing is a separate decision. [IndexNow documentation](https://www.indexnow.org/documentation)

## 1. Find the site

Use the live HTTPS address the user gave. Otherwise look for the production address in `package.json`, the framework config or the README. Ask which site to use if you find none or several. Use the final hostname, including `www.` if that is where the pages live.

## 2. Run

The script is in the `scripts` folder next to this file. It needs Node 22 or later. Generate a key if the site is setting up IndexNow for the first time.

```sh
node <this-skill-folder>/scripts/indexnow.mjs key
node <this-skill-folder>/scripts/indexnow.mjs verify https://example.com --key "$INDEXNOW_KEY"
node <this-skill-folder>/scripts/indexnow.mjs submit https://example.com --key "$INDEXNOW_KEY" --urls changed-urls.txt --dry-run
```

Set `INDEXNOW_KEY` to the key for this hostname. `changed-urls.txt` lists one absolute URL per line. Use `--sitemap` instead of `--urls` to read the site's sitemap. With `--sitemap --since YYYY-MM-DD`, only pages with a valid `lastmod` on or after that date in UTC qualify. Use `--urls` if the sitemap lacks reliable dates. The script keeps only the named host and caps the batch at 10,000 distinct URLs.

The sitemap reader checks `robots.txt` for sitemap locations and tries `/sitemap.xml` if it finds no locations for this host. It reads up to 50 XML files, with a 3 MB limit per file. Use a URL file if the sitemap exceeds those limits.

Site reads use public addresses only and identify as KitecraftBot. `--dry-run` shows the payload without contacting IndexNow. Add `--json` for structured output or `--help` for usage.

## 3. Read the result

Verification checks that the root key file returns HTTP 200 directly and contains exactly the key. Exit code 0 means the check or submission succeeded, the dry run completed, or no URLs matched. Code 1 means a key check or submission needs attention. Code 2 means invalid input or a read or connection failure.

| HTTP status | What IndexNow reported                                            |
| ----------- | ----------------------------------------------------------------- |
| 200         | Received the URLs.                                                |
| 202         | Received the URLs. Key validation is pending.                     |
| 400         | The request format is invalid.                                    |
| 403         | The key could not be validated.                                   |
| 422         | A URL is outside the submitted host or the key format is invalid. |
| 429         | Too many requests. Reduce the submission rate.                    |

See the [IndexNow response codes](https://www.indexnow.org/documentation#response-format).

## 4. Fix it in the code

Serve `<key>.txt` at the site root. If the site already serves its key file at another path, pass that path with `--key-location /path/key.txt`; a key file covers only URLs in its own folder and below, so keep it at the root. Put the key alone in the file, without a newline or a byte order mark. Keep one key per site. The key is public because search engines must be able to fetch it. Do not rotate it for each deploy.

- Next.js, Astro and Vite serve files from `public/` at the site root.
- SvelteKit and Hugo use `static/` by default.
- If a CMS or host controls static files, use its settings to serve `/<key>.txt`.

To automate submission, add a step after the production deploy in the same GitHub Actions job. This example assumes Node 22 or later, the bundled script saved at `scripts/indexnow.mjs`, and a successful step with `id: deploy` that sets `previous_deploy_date` to the prior successful production deploy's UTC date in `YYYY-MM-DD` format. Set the repository variables `SITE_URL` and `INDEXNOW_KEY`. With no previous date, the step submits every sitemap URL.

```yaml
- name: Submit changed URLs to IndexNow
  if: ${{ success() }}
  env:
    SITE_URL: ${{ vars.SITE_URL }}
    INDEXNOW_KEY: ${{ vars.INDEXNOW_KEY }}
    LAST_DEPLOY_DATE: ${{ steps.deploy.outputs.previous_deploy_date }}
  run: |
    node scripts/indexnow.mjs submit "$SITE_URL" --key "$INDEXNOW_KEY" --sitemap ${LAST_DEPLOY_DATE:+--since "$LAST_DEPLOY_DATE"}
```

## 5. Confirm after deploy

Run `verify` against the deployed hostname. Review the dry run, then run `submit` without `--dry-run` to send the URLs to `https://api.indexnow.org/indexnow`. Bing Webmaster Tools shows submitted URLs in IndexNow Insights. [Bing Webmaster Tools](https://blogs.bing.com/webmaster/2024/3/Evolving-SEO-Fresh-New-Features-and-Updates-for-Website-Owners-Announced-at-Pubcon/)

Google does not use IndexNow. Submit the site's sitemap through Google Search Console for Google. [Participating search engines](https://www.indexnow.org/) and [Google sitemap instructions](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap#submit-your-sitemap-to-google).
