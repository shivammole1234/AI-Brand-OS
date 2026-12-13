# AI Brand OS — Phase 1 QA Execution Report (Template)

- **QA Run Date:** `_YYYY-MM-DD_`
- **Tester:** `_Name_`
- **Environment:** `local` (`http://localhost:3000`) / `_staging URL_`
- **App Version / Commit:** `_git rev-parse --short HEAD_`
- **Next.js Version:** `15.5.29`
- **Shopify Dev Store:** `my-test-kk7pxraw.myshopify.com`

> **Status Key:** `PASS` | `FAIL` | `BLOCKED` | `NOT RUN`  
> Do **not** mark any manual test `PASS` until it has been executed and evidence attached.

---

## 1. Automated Baseline (Pre-Manual QA)

| Check / Suite | Command | Result | Date |
|---|---|---|---|
| TypeScript Typecheck | `npx.cmd tsc --noEmit` | _Not yet re-run this cycle_ | — |
| Production Build | `npm.cmd run build` | _Not yet re-run this cycle_ | — |
| Multi-Provider AI Router | `scripts/test-ai-router.ts` (10) | _Record actual result_ | — |
| JSON-LD Engine | `scripts/test-jsonld-engine.ts` (16) | _Record actual result_ | — |
| Inventory & Publishing | `scripts/test-publishing.ts` (7) | _Record actual result_ | — |
| `llms.txt` Engine | `scripts/test-llms-engine.ts` (14) | _Record actual result_ | — |
| Content Studio | `scripts/test-content-studio.ts` (16) | _Record actual result_ | — |
| Google Merchant Feed | `scripts/test-google-feed.ts` (12) | _Record actual result_ | — |
| OpenAI Discovery Feed | `scripts/test-openai-feed.ts` (12) | _Record actual result_ | — |
| Discovery Monitoring | `scripts/test-discovery-monitoring.ts` (18) | _Record actual result_ | — |
| Crawler Telemetry | `scripts/test-crawler-telemetry.ts` (10) | _Record actual result_ | — |
| AI Attribution | `scripts/test-ai-attribution.ts` (15) | _Record actual result_ | — |
| Shopify Webhooks | `scripts/test-shopify-webhooks.ts` (10) | _Record actual result_ | — |
| Cross-Module E2E | `scripts/test-cross-module-e2e.ts` (3) | _Record actual result_ | — |

---

## 2. Manual Module Execution Summary

| Module | Total Tests | PASS | FAIL | BLOCKED | NOT RUN | Notes |
|---|---:|---:|---:|---:|---:|---|
| Dashboard (`/`) | 3 | 0 | 0 | 0 | 3 | |
| Catalog & Shopify Sync (`/catalog`) | 4 | 0 | 0 | 0 | 4 | |
| Brand Knowledge (`/knowledge`) | 5 | 0 | 0 | 0 | 5 | |
| Approval & JSON-LD (`/knowledge/[id]`, `/studio`) | 4 | 0 | 0 | 0 | 4 | |
| Shopify Theme App Extension | 5 | 0 | 0 | 4 | 1 | `EXT-001..004` blocked until `shopify app deploy` |
| Public `/llms.txt` | 4 | 0 | 0 | 0 | 4 | |
| Content Studio (`/content-studio`) | 5 | 0 | 0 | 0 | 5 | |
| Google & OpenAI Feeds (`/publishing`) | 3 | 0 | 0 | 0 | 3 | |
| AI Discovery Monitoring (`/discovery`) | 4 | 0 | 0 | 0 | 4 | |
| Crawler Telemetry & Attribution (`/telemetry`) | 6 | 0 | 0 | 3 | 3 | `TEL-002..003` need secret; `WH-002` needs webhook URL |
| Settings & Theme System | 4 | 0 | 0 | 0 | 4 | |

---

## 3. End-to-End Scenario Results

| Scenario | Status | Actual Result / Evidence |
|---|---|---|
| **E2E-001:** Shopify → Knowledge → JSON-LD → Storefront → Discovery | `NOT RUN` | Storefront step blocked until Theme App Extension deployed |
| **E2E-002:** Knowledge Approval → `/llms.txt` Public Endpoint | `NOT RUN` | |
| **E2E-003:** Content Studio → Approval → Shopify `descriptionHtml` | `NOT RUN` | |
| **E2E-004:** AI Referral → HMAC Order Webhook → INR Attribution | `NOT RUN` | Live webhook step blocked until registered |

---

## 4. Defects Discovered

| Defect ID | Severity | Module | Steps to Reproduce | Expected vs Actual | Status |
|---|---|---|---|---|---|
| _DEF-XXX_ | _High/Med/Low_ | _Module_ | _Steps_ | _Details_ | _Open/Fixed_ |

---

## 5. Known Pre-Existing Release Notes / Blockers

- `TELEMETRY_INGEST_SECRET` not set in `.env.local` (required for `POST /api/telemetry/crawlers`).
- `extensions/ai-brand-os-schema/` not yet deployed via Shopify CLI (`shopify app deploy`).
- Shopify order webhooks not yet registered to a public HTTPS URL.
- Shopify App Proxy not yet configured for `my-test-kk7pxraw.myshopify.com/llms.txt`.
- OpenAI Product Discovery feed market eligibility for India (`IN`) unconfirmed.
- Run `git rm --cached data/store.json` locally to stop tracking synced store data.
- Transitive `postcss <=8.5.22` advisory remains inside `next@15.5.29` (requires future Next.js `16.x` upgrade).

---

## 6. Sign-Off

- **Pilot Go / No-Go Recommendation:** `_GO / NO-GO / CONDITIONAL GO_`
- **Signed off by:** `_Name & Date_`
