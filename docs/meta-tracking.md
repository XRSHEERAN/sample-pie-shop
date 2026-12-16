# Meta Pixel + Conversions API

Dataset: sheeran's mart (`4039447606274794`), Xianrun's market.
Events: PageView (browser), ViewContent, Search, AddToCart,
InitiateCheckout, AddPaymentInfo, Purchase (browser + server,
shared `event_id`, deduplicated by Meta).
`content_ids` are product `id`s from `src/data/products.json`;
value is the cart/product price in USD (assumed; no currency in repo).

## Token (after merge + deploy)
1. Events Manager -> sheeran's mart -> Settings -> Conversions API
   -> Generate access token. Meta shows it once.
2. Store it only as the hosting secret `META_CAPI_ACCESS_TOKEN`
   (App Engine secret/env config outside this repo).
   Never commit it or paste it in chat.
3. Optional while testing: `META_CAPI_TEST_EVENT_CODE`.
   Remove it before production rollout.

## Verify
Events Manager -> Test Events: load home (PageView), open a product
(ViewContent), search (Search), add to cart (AddToCart), open payment
(InitiateCheckout), submit payment (AddPaymentInfo + Purchase).
Pass: commerce events show Browser + Server, deduplicated, Purchase
value/currency matching the test cart. Fail: missing pair or
double-count. Then check Diagnostics / Event Match Quality.

## Missing / next
- No consent tool in the repo: add one before selling into regions
  that require consent; events currently fire without a consent gate.
- Catalog: product data is still sample merch. Swap in real pies and
  sync a Meta catalog keyed by the same product `id`s before running
  catalog sales ads.
