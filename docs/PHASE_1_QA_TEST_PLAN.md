# AI Brand OS — Phase 1 Manual QA Test Plan

- **Product:** AI Brand OS (Single-Brand Phase 1)
- **Test Brand:** My Own Skin Care
- **Shopify Dev Store:** `my-test-kk7pxraw.myshopify.com`
- **Next.js Version:** `15.5.29` (App Router, TypeScript, Tailwind CSS v4)
- **Persistence:** `data/store.json` (atomic writes via `lib/db.ts`)
- **Automated Baseline:** 12 test suites / 143 unit & integration tests (last verified passing prior to manual QA)

> **Rule:** Every manual test below starts with status `NOT RUN` (or `BLOCKED` where external configuration is missing). Never mark a test `PASS` without executing it and capturing evidence.

---

## 1. Module → Page → API Mapping

| Module | UI Route | API Endpoints |
|---|---|---|
| Dashboard | `/` | `GET /api/dashboard` |
| Catalog & Shopify Sync | `/catalog` | `GET /api/products`, `POST /api/sync`, `POST /api/products/[id]/generate-fixes`, `POST /api/products/[id]/push-shopify` |
| Schema Studio | `/studio` | `GET /api/products`, `GET/POST/PATCH /api/llms`, `POST /api/products/[id]/push-shopify` |
| Brand Knowledge | `/knowledge` | `GET/PUT /api/knowledge`, `GET/PUT /api/knowledge/policies` |
| Product Knowledge Detail | `/knowledge/[id]` | `GET/PATCH /api/knowledge/products/[id]`, `POST /api/knowledge/products/[id]/suggest`, `GET /api/knowledge/products/[id]/schema` |
| Publishing & Feeds | `/publishing` | `GET/POST /api/publishing`, `GET /api/publishing/storefront/[handle]`, `GET/POST/PATCH /api/llms`, `GET /api/feeds/google`, `GET /api/feeds/openai` |
| Public `llms.txt` | `/llms.txt` | `GET /llms.txt` |
| Content Studio | `/content-studio` | `GET/POST /api/content`, `GET/PATCH/POST /api/content/[id]`, `POST /api/content/[id]/publish` |
| Prompt Simulator | `/prompts` | `GET/POST /api/prompts`, `POST /api/prompts/simulate` |
| AI Discovery Monitoring | `/discovery` | `GET /api/discovery`, `POST/PATCH /api/discovery/prompts`, `POST /api/discovery/run`, `POST/PATCH/DELETE /api/discovery/competitors` |
| Telemetry & Attribution | `/telemetry` | `GET/POST /api/telemetry`, `GET/POST /api/telemetry/crawlers`, `GET/POST /api/telemetry/referrals`, `GET /api/telemetry/attribution`, `POST /api/webhooks/shopify/orders` |
| Settings & Integrations | `/settings` | `GET/PATCH/POST /api/settings` |
| Theme System | All routes | Client-side (`ThemeProvider`, `localStorage["ai-brand-os-theme"]`, `<html data-theme="...">`) |

---

## 2. Environment & External Blocker Summary

| Requirement | Current Status | Tests Impacted |
|---|---|---|
| `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET`, `SHOPIFY_ADMIN_TOKEN` | Configured in `.env.local` | Ready for local dev-store sync & metafield tests |
| `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY` | Configured in `.env.local` | Ready (note: Gemini `googleSearch` grounding may hit free-tier `429`) |
| `TELEMETRY_INGEST_SECRET` | **MISSING** | `TEL-002`..`TEL-005` blocked for positive ingestion until set |
| Shopify Theme App Extension deploy (`shopify app deploy`) | **NOT DEPLOYED** | `EXT-001`..`EXT-006`, `E2E-001` storefront HTML checks `BLOCKED` |
| Shopify Order Webhooks registered to public HTTPS URL | **NOT REGISTERED** | `WH-001`..`WH-005` live Shopify delivery `BLOCKED` (HMAC testable locally) |
| Shopify App Proxy for `my-test-kk7pxraw.myshopify.com/llms.txt` | **NOT CONFIGURED** | Domain-level Shopify `/llms.txt` `BLOCKED` (hosted `localhost:3000/llms.txt` testable) |
| OpenAI India (`IN`) feed eligibility | **UNCONFIRMED** | External submission `BLOCKED` (local export/validation testable) |

---

## 3. Manual Test Cases by Module

### 3.1 Dashboard (`/`)
| ID | Scenario (Type) | Preconditions | Test Data | Execution Steps | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| DSH-001 | Load KPIs (Positive) | App running, `data/store.json` synced | Live store snapshot | Open `http://localhost:3000/`. | HTTP 200; shows real counts (no dummy VedaGlow data); no console errors. | _Pending_ | `NOT RUN` | Screenshot + Console |
| DSH-002 | Refresh button (Positive) | On `/` | None | Click **Refresh**. | Re-fetches `GET /api/dashboard` and updates cards without crash. | _Pending_ | `NOT RUN` | Network tab `200` |
| DSH-003 | Navigation links (Integration) | On `/` | None | Click every sidebar link once. | All 11 pages load cleanly without 404/500. | _Pending_ | `NOT RUN` | Screenshot checklist |

### 3.2 Catalog & Shopify Sync (`/catalog`)
| ID | Scenario (Type) | Preconditions | Test Data | Execution Steps | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| CAT-001 | Sync live Shopify catalog (Integration) | Valid Shopify token | `my-test-kk7pxraw.myshopify.com` | Click **Sync Live Shopify**. | Imports real products, variants, `inventoryTracked`, `inventoryPolicy`, prices, images, and canonical URLs without duplicates. | _Pending_ | `NOT RUN` | API response JSON |
| CAT-002 | Preserve merchant edits on re-sync (Persistence) | At least 1 product edited in `/knowledge/[id]` | Merchant benefit `"Daily hydration"` | Edit & save benefit, then click **Sync Live Shopify**. | Merchant benefit remains intact after re-sync. | _Pending_ | `NOT RUN` | Before/after screenshots |
| CAT-003 | Search & filter (Positive) | Catalog synced | `"Serum"` | Type `"Serum"` in search; toggle `Needs Fix` / `Optimized`. | Filtered list updates accurately. | _Pending_ | `NOT RUN` | Screenshot |
| CAT-004 | Missing/invalid product ID (Negative) | Server running | `prod_nonexistent` | Call `POST /api/products/prod_nonexistent/generate-fixes`. | Returns HTTP `404` JSON error. | _Pending_ | `NOT RUN` | `curl` output |

### 3.3 Brand Knowledge Engine (`/knowledge` & `/knowledge/[id]`)
| ID | Scenario (Type) | Preconditions | Test Data | Execution Steps | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| KNW-001 | Edit Brand Profile (Persistence) | On `/knowledge` | Updated tagline & support URL | Click **Edit Brand Profile**, edit, save, refresh page. | Changes persist across refresh. | _Pending_ | `NOT RUN` | Screenshot |
| KNW-002 | Verify merchant fact provenance (Positive) | Open a `My Own Skin Care` product | Ingredient `"Niacinamide"`, status `verified` | Open `/knowledge/[id]`, add ingredient, mark `verified`, save. | Fact saved with `sourceType: merchant_input`; completeness score increases. | _Pending_ | `NOT RUN` | Screenshot + API JSON |
| KNW-003 | AI suggestions never auto-verified (Negative/Safety) | AI key active | Any product | Click **Draft AI Suggestions**. | Drafts appear badged **Never Auto-Verified**; completeness score does NOT increase. | _Pending_ | `NOT RUN` | Screenshot |
| KNW-004 | Brand Policies approval gate (Security) | On `/knowledge` | Returns policy draft text | Enter text with **Approved** unchecked; save; check `/llms.txt` preview. | Draft policy does NOT appear in `/llms.txt` or JSON-LD. | _Pending_ | `NOT RUN` | Preview text |
| KNW-005 | Vendor filter (Boundary) | Catalog contains sample & skincare items | Vendor `"My Own Skin Care"` | Select `My Own Skin Care` in dropdown. | Shows only the 23 `My Own Skin Care` products. | _Pending_ | `NOT RUN` | Screenshot |

### 3.4 Product Approval & JSON-LD (`/knowledge/[id]` & `/studio`)
| ID | Scenario (Type) | Preconditions | Test Data | Execution Steps | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| JLD-001 | Unapproved product hides restricted claims (Security) | Product NOT approved | Pending ingredient `"TestPending"` | Open Structured Data Preview. | Public catalog facts remain; pending/rejected facts & FAQs are absent. | _Pending_ | `NOT RUN` | JSON-LD snippet |
| JLD-002 | Multi-variant `ProductGroup` (Positive) | Multi-variant product | Synced variants | Open `/api/knowledge/products/[id]/schema`. | Emits `ProductGroup` + `hasVariant` with distinct SKUs & prices; no duplicate `@id`. | _Pending_ | `NOT RUN` | API JSON |
| JLD-003 | Untracked inventory omits availability (Boundary) | Product with `inventoryTracked: false` | Sample untracked snowboard | Inspect generated `Offer`. | `availability` is omitted (never guesses `OutOfStock` or `InStock`). | _Pending_ | `NOT RUN` | JSON-LD snippet |
| JLD-004 | Download & Copy JSON-LD (Positive) | On `/knowledge/[id]` | Any product | Click **Copy** and **Download**. | Valid `.jsonld` file downloaded; clipboard matches preview. | _Pending_ | `NOT RUN` | File + validation |

### 3.5 Shopify Theme App Extension
| ID | Scenario (Type) | Preconditions | Test Data | Execution Steps | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| EXT-001 | Deploy extension (`shopify app deploy`) | Shopify CLI auth | `extensions/ai-brand-os-schema/` | Run `shopify app deploy`. | Extension deploys cleanly without errors. | _Blocked: CLI deploy pending_ | `BLOCKED` | CLI output |
| EXT-002 | App embed renders server-side JSON-LD | EXT-001 + embed enabled | 1 published test product | View page source (`Ctrl+U`) on storefront product URL. | Contains `<script type="application/ld+json" data-source="ai-brand-os">` in initial HTML. | _Blocked: EXT-001_ | `BLOCKED` | HTML source |
| EXT-003 | Visible FAQs match `FAQPage` 1:1 | FAQ block added + approved FAQs | Approved test product | Inspect rendered storefront page & source. | Visible `<details>` FAQs match `FAQPage` JSON-LD exactly. | _Blocked: EXT-001_ | `BLOCKED` | Screenshot + source |
| EXT-004 | Disable publishing removes output | EXT-002 | Same product | Click **Disable** in `/publishing`, refresh storefront. | `ai-brand-os` JSON-LD tag is gone from HTML source. | _Blocked: EXT-001_ | `BLOCKED` | HTML source |
| EXT-005 | Duplicate schema check | Live product URL accessible | Product URL | Click **Check** in `/publishing`. | Detects existing theme `Product`/`Organization` blocks & price mismatches. | _Pending_ | `NOT RUN` | Screenshot |

### 3.6 Public `/llms.txt` (`/publishing` & `/llms.txt`)
| ID | Scenario (Type) | Preconditions | Test Data | Execution Steps | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| LLM-001 | Disabled by default returns 404 (Security) | Publishing disabled | None | `curl -i http://localhost:3000/llms.txt` | HTTP `404` plain text; no product/policy data leaked. | _Pending_ | `NOT RUN` | `curl` output |
| LLM-002 | Enable & serve public content (Positive) | 1 approved product & policy | None | Click **Regenerate** then **Enable Public**; request `/llms.txt`. | HTTP `200`, `text/plain; charset=utf-8`, `Cache-Control: public, max-age=300...`, approved items only. | _Pending_ | `NOT RUN` | `curl` output |
| LLM-003 | Disable again returns 404 (Security) | LLM-002 | None | Click **Disable Public**; request `/llms.txt`. | Immediately returns HTTP `404`. | _Pending_ | `NOT RUN` | `curl` output |
| LLM-004 | No private data leaked (Security) | Approved product exists | `supportEmail`, internal notes | Inspect generated `/llms.txt`. | Zero API keys, provenance labels, unapproved emails, or internal notes. | _Pending_ | `NOT RUN` | Text inspection |

### 3.7 Content Studio (`/content-studio`)
| ID | Scenario (Type) | Preconditions | Test Data | Execution Steps | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| CNT-001 | Generate draft grounded in verified facts | Product has verified facts | `product_description` | Click **Generate Draft**. | Created as `status: draft`; lists `sourceFactFields` & `missingFacts`. | _Pending_ | `NOT RUN` | Screenshot |
| CNT-002 | Unsupported claim blocked (Negative) | Draft exists | `"cures eczema permanently 100% guaranteed"` | Edit body with claim, save, try **Approve**. | Validator flags error; Approve disabled/rejected (`400`). | _Pending_ | `NOT RUN` | Error banner |
| CNT-003 | Edit invalidates approval (Safety) | Approved asset | Small wording edit | Edit body and save. | Status automatically resets to `draft`; version history records revision. | _Pending_ | `NOT RUN` | Version list |
| CNT-004 | Regenerate preserves approved version (Safety) | Approved asset | Same asset | Click **Regenerate**. | Approved body unchanged; new AI draft appended to `versions[]`. | _Pending_ | `NOT RUN` | Version list |
| CNT-005 | Unapproved asset cannot publish (Security) | Draft/rejected asset | Any draft | Confirm **Publish to Shopify** button disabled and API returns `400`. | Blocked cleanly. | _Pending_ | `NOT RUN` | API response |

### 3.8 Google Merchant & OpenAI Feed Exporters (`/publishing`)
| ID | Scenario (Type) | Preconditions | Test Data | Execution Steps | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| FED-001 | Google TSV/CSV download (Positive) | 1+ approved product | `format=tsv` and `csv` | Click **Download** for TSV & CSV; open in spreadsheet/text viewer. | Valid headers, `INR` price formatting, accurate availability, proper CSV escaping. | _Pending_ | `NOT RUN` | Downloaded file |
| FED-002 | OpenAI JSONL download & IN warning (Positive/Boundary) | Default `storeCountry=IN` | `targetCountries=IN` | Click **Download JSONL**; inspect warning. | Displays India market-eligibility warning; `valid: false`; zero Ads/checkout fields; valid JSONL. | _Pending_ | `NOT RUN` | Screenshot + file |
| FED-003 | Unapproved products excluded (Security) | Some products unapproved | Current catalog | Compare exportable vs unapproved counts. | Unapproved count matches; zero unapproved products in downloaded file. | _Pending_ | `NOT RUN` | Count comparison |

### 3.9 AI Discovery Monitoring (`/discovery`)
| ID | Scenario (Type) | Preconditions | Test Data | Execution Steps | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| DSC-001 | Create prompt & run manually (Positive) | Active AI key | `"Which Indian skincare brands offer everyday face serums?"` | Add prompt, click **Run**. | Saves real provider/model response, timestamps, mentions, citations (or `unavailable`). | _Pending_ | `NOT RUN` | Screenshot |
| DSC-002 | Competitor tracking (Positive) | On `/discovery` | `"Minimalist"`, `https://beminimalist.co` | Add competitor, re-run comparison prompt. | Tracks mention & co-occurrence only for manually added competitors. | _Pending_ | `NOT RUN` | Screenshot |
| DSC-003 | Invalid competitor URL rejected (Negative) | On `/discovery` | `"not-a-url"` | Submit competitor form. | Returns HTTP `400` validation error. | _Pending_ | `NOT RUN` | Error message |
| DSC-004 | Duplicate runKey protection (Boundary) | Prompt exists | Same `runKey` twice | Call `POST /api/discovery/run` twice with identical `runKey`. | Second call returns `duplicate: true` with existing observation ID. | _Pending_ | `NOT RUN` | `curl` output |

### 3.10 Crawler Telemetry, Referrals & Attribution (`/telemetry`)
| ID | Scenario (Type) | Preconditions | Test Data | Execution Steps | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| TEL-001 | Unauthenticated crawler ingest rejected (Security) | Server running | Empty POST | `POST /api/telemetry/crawlers` without header. | Returns HTTP `401`. | _Pending_ | `NOT RUN` | `curl` output |
| TEL-002 | Authenticated crawler ingest & dedupe (Positive) | `TELEMETRY_INGEST_SECRET` set | `OAI-SearchBot` event | POST same event `id` twice with `x-telemetry-secret`. | First accepted; second returns `duplicate: true`. | _Blocked: secret unset_ | `BLOCKED` | `curl` output |
| TEL-003 | Oversized payload rejected (Boundary) | `TELEMETRY_INGEST_SECRET` set | > 64 KB body | POST > 64 KB JSON. | Returns HTTP `413`. | _Blocked: secret unset_ | `BLOCKED` | `curl` output |
| TEL-004 | Crawler rejected from human referrals (Safety) | Server running | `userAgent: "PerplexityBot/1.0"` | `POST /api/telemetry/referrals` | Returns `202` `rejected: true`. | _Pending_ | `NOT RUN` | `curl` output |
| WH-001 | Invalid Shopify webhook HMAC rejected (Security) | Server running | Bad HMAC header | `POST /api/webhooks/shopify/orders` | Returns HTTP `401`. | _Pending_ | `NOT RUN` | `curl` output |
| WH-002 | Valid live Shopify order webhook (Integration) | HTTPS tunnel + webhook registered | Dev test order | Place test order in Shopify dev store. | Recorded without PII; INR GMV updated; duplicate webhook skipped. | _Blocked: webhook unset_ | `BLOCKED` | Webhook log |

### 3.11 Settings (`/settings`) & Theme System (All Pages)
| ID | Scenario (Type) | Preconditions | Test Data | Execution Steps | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| SET-001 | Test Shopify connection (Integration) | Valid env keys | None | Click **Test Connection** in `/settings`. | Reports connected to `my test` (`INR`). | _Pending_ | `NOT RUN` | Screenshot |
| THM-001 | Light / Dark / System toggle (UI) | Any page | Click Sun, Moon, Monitor | Toggle all 3 modes. | Instant update, no refresh, readable contrast, native selects/inputs adapt. | _Pending_ | `NOT RUN` | Screenshots |
| THM-002 | Theme persistence & multi-tab sync (Persistence) | Two tabs open | Set Dark in Tab 1 | Refresh Tab 1; check Tab 2. | Both stay Dark with no white flash on load. | _Pending_ | `NOT RUN` | Video / screenshots |
| THM-003 | Zero hydration warnings (Console) | Clean Incognito window | Open `/` | Inspect DevTools Console. | Zero React hydration mismatch errors (disable QuillBot extension). | _Pending_ | `NOT RUN` | Console screenshot |

---

## 4. End-to-End Business Scenarios

1. **E2E-001 (Shopify → AI Discovery):** Sync live Shopify → Verify facts in `/knowledge/[id]` → Approve product → Preview JSON-LD → Publish metafield → Deploy Theme App Extension (`BLOCKED` until deployed) → Verify HTML source → Run Discovery prompt → Confirm price/mention accuracy.
2. **E2E-002 (Knowledge → `/llms.txt`):** Confirm `/llms.txt` returns `404` when disabled → Approve 1 product & 1 policy → Regenerate `/llms.txt` → Enable public → Verify HTTP `200` contains ONLY approved items → Edit/unapprove → Regenerate → Verify item removed.
3. **E2E-003 (Content Studio → Shopify):** Generate draft `product_description` for a test product → Confirm blocked while draft → Approve → Confirm edit resets to draft → Re-approve → Publish to Shopify `descriptionHtml` (only on disposable test SKU!) → Verify live description.
4. **E2E-004 (AI Referral → Order Attribution):** Record human referral session (`POST /api/telemetry/referrals` with `chatgpt.com` referrer) → Send HMAC-signed test `orders/paid` webhook referencing `ai_brand_os_session_id` → Verify INR GMV in `/telemetry` → Send `refunds/create` webhook → Verify refund-adjusted net revenue updates and zero PII is stored.
