# Pokémon Deal Hunter 2.2
Personal UK iPhone web app. It does not purchase, negotiate, or contact sellers.

## Upgrade your existing GitHub Pages app
1. Make a backup of the current project.
2. Extract this ZIP. Upload and replace the eight **web app files** at the root of the same existing GitHub Pages repository: index.html, styles.css, app.js, engine.js, sw.js, manifest.webmanifest, icon-192.png, icon-512.png. No new repository is necessary.
3. Wait for GitHub Pages to deploy. Open your existing HTTPS link in Safari. Refresh and reopen the Home Screen app. If the old version is still loaded, close the app and reopen it online.
4. Existing version 1 saved deals on the same origin migrate locally as **unverified**; they need five distinct sold comparables.
5. Open Check → Try example to see a simulated £50 mega deal and £100 market value. The example is not a live listing and cannot be saved.

## What works without a server
- All Pokémon categories: single cards, slabs (ACE 10 priority within each alert tier), sealed products and collections/bundles.
- Direct marketplace searches: UK Vinted, Facebook Marketplace, eBay completed/sold.
- Enter actual all-in cost (price plus postage and buyer fees) and the latest five distinct comparable eBay sales in GBP, with item links, and attest that they match. Calculation is local; the app cannot independently fetch or verify those pages.
- Average of the five sales; ≤50% is mega, >50% and ≤75% is good, >75% is above target. Fewer than five valid/attested distinct sales is unverified.
- Gross margin excludes seller fees, delivery to the next buyer, tax, etc. Use market value including comparable shipping consistently.
- Save, remove and mark deals Buy, Pass or Watching. A Buy mark is only a personal decision, never a transaction.

## Automatic hunting — server setup required
This ZIP includes a configurable scheduled scanner and Web Push server. GitHub Pages is a static host, so it cannot run the backend itself. The live data providers are **not connected** and no marketplace credentials are included. The eBay Marketplace Insights API is restricted to existing authorised users; do not substitute active listings for actual sold prices. Use permitted sources: an authorised provider or an owned, consent-based feed. Do not bypass login, platform restrictions or anti-bot controls. No scraping functionality is included.

Technical steps for a developer:
1. Host the whole project on a private Node.js 20.6+ service with HTTPS and a persistent disk. Alternatively host the eight web files in GitHub Pages and the backend on a separate HTTPS Node service.
2. In backend/, run `npm install`, then `npm run generate-keys` to create a VAPID key pair. Copy .env.example to .env (never upload secrets to GitHub). Set HUNTER_TOKEN to a unique random secret (at least 24 characters), the VAPID keys and your contact email. Set DATA_FILE to a path on the persistent disk. For a separated front end, set ALLOWED_ORIGIN to the exact Pages origin (e.g. https://YOURNAME.github.io, without a path).
3. Connect authorised feeds by setting LISTING_FEED_URL and SOLD_FEED_URL, with optional separate bearer tokens. Both must return normalised JSON arrays as below; provider-specific adapters are not included.
4. Start: `node --env-file=.env server.js`. SCAN_INTERVAL_MS defaults to 300000 (5 minutes, minimum 60 seconds). Set a schedule consistent with the provider's rate limits. The scanner performs the first scan on startup, then at the interval. It stores current eligible/unverified deals and deduplicates notifications, sending another alert if a good deal improves to mega.
5. In the iPhone app, Settings → Connect scanner (enter the HTTPS base URL and private HUNTER_TOKEN). The access token is stored for the browser session only. Enable Push alerts from the Home Screen app and send the test notification. Push delivery requires a device permission, working HTTPS, VAPID keys and Apple/browser push service; iOS can override sound/priority with Focus or notification settings. The mega notification uses a high transport urgency and distinct title; it does not bypass iOS settings.
6. Confirm live test delivery before relying on the scanner. Disable push alerts before disconnecting.

### Listing feed contract (illustrative, NOT real listings)
```json
[
  {
    "id": "provider-unique-id",
    "name": "Exact product title",
    "source": "Vinted",
    "url": "https://www.vinted.co.uk/items/123",
    "type": "Slab",
    "grade": "ACE 10",
    "matchKey": "set|card-number|variant|language|ACE|10",
    "currency": "GBP",
    "asking": 42,
    "postage": 3,
    "fees": 5,
    "costsKnown": true,
    "active": true
  }
]
```
Source must be Vinted or Facebook Marketplace, ID unique per source. type: Slab, Sealed, Single, Collection. For Facebook use a real HTTPS facebook.com/marketplace/ item URL. matchKey is a provider-normalised exact identity including product contents, edition/variant, language, condition, grading company and grade (as applicable); don't use a generic product name. Price, postage and fees are GBP decimal amounts. Do not mark costsKnown true unless these costs are actually known; uncertain costs are excluded from live alerts.

### Sold feed contract (illustrative, NOT real sold listings)
```json
[
  {
    "matchKey": "set|card-number|variant|language|ACE|10",
    "source": "eBay",
    "url": "https://www.ebay.co.uk/itm/123456789000",
    "currency": "GBP",
    "price": 100,
    "sold": true,
    "exactPrice": true,
    "soldAt": "2026-12-19T12:00:00Z"
  }
]
```
Use verified completed transactions, actual sold amount including comparable shipping, and exact matchKey. Do not mark undisclosed best-offer prices exact. Scanner sorts valid sales by most recent first, deduplicates eBay item IDs and uses first five. Without enough distinct matches it flags the listing unverified; no qualifying notification. Feed provider must supply up-to-date records and ensure the identities and active statuses are correct; this app cannot independently validate them.

## Tests
`node --test tests/engine.test.js tests/server.test.js` runs valuation/threshold checks and the HTTP pipeline with a synthetic authorised-data fixture. Browser test is in tests/browser.test.js (requires a working Playwright Chromium installation and static server on port 8765). No real push credentials or real marketplace feed are supplied, so end-to-end live notifications and device-specific behaviour must be tested after deployment.


## 2.1 public research feed
The Hunt screen now includes a separate Research deals & bundles feed populated from `research-feed.json`. It refreshes on open, visible app resume, every minute while visible, or via Refresh. Offline mode shows the most recent cached research with its date. This is a manually maintained public research feed, not an automated marketplace feed. An assistant or maintainer can add researched entries by updating that one JSON file on the Pages branch; GitHub Pages publishes the new data after deployment.

Maintain the declared schema: `schema: 1`, `updatedOn` (ISO date), `deals` (unique stable IDs). Each entry has an array of exact card identities with individual public asking prices, grade, language where known, URL, five comparable sales (amount, currency, soldAt and item URL if retained) or an explicitly provisional marketGuide, and a source URL/evidence note. For bundles the market is the sum of each card's own five-sale average (never mix grading companies or average unrelated cards). `offer` is a proposed bundle/item offer, never a seller acceptance. `postage` can be null; that shows an estimated lower-bound cost plus delivery. Buyer protection is estimated (5% plus £0.70). The display classifies the estimate at the offer or original asking; 75–85% is a near miss. Do not mark an estimate as a verified live deal. Recheck availability, exact comps and actual checkout total. The public feed must contain only public listings and research estimates; never store personal offers, negotiations, account credentials or private buying decisions in the feed. Save/Buy/Pass/Watch state stays in local browser storage.


## 2.2 persistent deal sync
The public GitHub Pages feed is the shared store for scheduled and chat research; it is not a live marketplace API. Keep the existing schema 1 and IDs so saved decisions survive upgrades. Researcher-checked snapshots and provisional leads are separate; the Checked filter includes only eligible evidence-checked snapshots. Older entries remain estimates. The app recalculates the tier; it never trusts a supplied percentage or tier. Sort checked deals first, then mega/good/near/above, ACE 10 within each tier. Saved research snapshots refresh by ID without changing local Buy/Pass/Watch decisions. Change an unavailable entry to status "recheck" or "pass" instead of deleting it.

### Publishing checked deals (scheduled or conversational research)
1. Verify availability and exact identity (product, card number/set, variant, language, condition, grade and company as applicable), known **public** item price, postage and buyer fees; for a bundle verify the same seller owns all listings, and actual combined public checkout costs. No private offers, negotiations, account information, purchases or tokens in this public repo. A proposed offer remains provisional.
2. Read the latest `research-feed.json` on main using the GitHub connector. Merge only changed entries; reuse an existing ID for the same marketplace item or sorted set of bundle item IDs (ignore URL slugs). For new entries use stable IDs such as vinted-1234 or vinted-bundle-1234-5678. Preserve all unrelated records. Keep schema 1, set updatedOn to current ISO date/time.
3. In the entry use name, source (Vinted or Facebook Marketplace), type, items, checkedOn (UTC ISO date or timestamp), status:"candidate", verification:"checked", costsKnown:true, postage and fees (known GBP figures). For same-seller bundles use type:"Bundle", seller, sellerUrl, sameSellerConfirmed:true; optional bundlePrice is an independently confirmed publicly available combined item price (not a private negotiation or hypothetical offer). Omit offer for checked entries. Each item has name, grade/condition, language where applicable, asking (GBP), direct listing URL, active:true, exactMatchConfirmed:true, specific matchKey and exactly five latest distinct eBay sales. Each sale has amount (actual GBP including comparable shipping), currency:"GBP", soldAt (ISO date), direct eBay item URL, sold:true, exactPrice:true and the exact same matchKey. Include a concise evidence note and source URL where available. All five must be independently matched and latest; the app validates structure and attestation, not the marketplace itself.
4. Calculate all-in = public item price (or confirmed public bundle price) + actual postage + actual fees. Market = sum of each item's arithmetic five-sale mean. Publish new or changed opportunities at <=85%, with <=50% mega, <=75% good, >75–85% near miss. Reclassify or mark unavailable if rechecked. Never mark estimated fees, hypothetical offers, incomplete comps or inaccessible listings as checked.
5. Commit the merged JSON using the current blob SHA (optimistic concurrency). If conflict, re-read and merge once; confirm the commit and read back the intended entries. Only claim synced if confirmed. A Pages deployment and app refresh are needed before seeing changes. If connection fails, do not claim sync succeeded. Existing cached data is shown offline with the last successful date.

The existing live scanner and push setup are independent and still require authorised sources and a hosted server. The hourly ChatGPT watch can write the research feed without those paid services; it is best effort and cannot guarantee listing visibility, completeness, eBay sold access, immediate Pages publishing or alerts on an iPhone when the app is closed.
