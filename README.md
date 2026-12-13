# ThinSide

[Open the live dashboard](https://thinside.velvetysnow4.chatgpt.site/) · [Watch the 62-second walkthrough](https://thinside.velvetysnow4.chatgpt.site/ThinSide.mp4)

**How much is actually USDC?** A source check for reporters covering Solana pools. The reporting view displays the composition feed, then checks the USDC token account on Solana where the DEX is supported. A shared ticker never joins two pools.

Built from scratch on 12 December 2026 for Long Tail, Analytics, Data & Media. AI assistance was used for research, programming, testing and presentation.

![ThinSide case 1](01-first-pool.png)

## Run in under a minute

Open `index.html` locally, or run `python3 -m http.server 8000 --bind 127.0.0.1` in this directory and visit [localhost](http://127.0.0.1:8000/). The eight cases work offline. No wallet, build step, subscription or key is needed.

1. Open case 01 and select **See evidence**. Compare both finalized slots with the API and the DEX.
2. Select 02. The same symbol now resolves to a different mint. Case 03 shows a changing balance and 04 gives a matching control.
3. Sort by USDC share. Export an SVG chart, a text reporting note or the compact case record. The report preserves provenance and limitations.
4. Use **Inspect a pool** to check another Solana pool with the native Circle USDC mint. A file import takes a single or multiple pool JSON response and the matching address. File contents stay local. Imported files have no independent vault check.

## How Coingecko API is used

The composition endpoint drives the displayed pool identity, both token marks, USDC units, headline liquidity, rankings and exported charts. The [multiple pools endpoint](https://docs.coingecko.com/reference/pools-addresses) uses `include_composition=true` and relates base, quote and DEX. The browser and the supplied keyless snapshot use [GeckoTerminal's public API](https://www.geckoterminal.com/dex-api), which offers the same onchain feed. Providing a CoinGecko Demo or Pro key to the local Python script switches the batch call to the CoinGecko /onchain host.

The second valuation uses [CoinGecko Simple Price](https://docs.coingecko.com/reference/simple-price) directly, with the USD price and last update for usd-coin. This lets the reader compare the feed's marked side against the units priced at a common reference. We never replace missing fields with zero.

For the supplied snapshot, the public composition call and direct CoinGecko price call both returned data. The authenticated Analyst endpoint has not been tested. A keyless request to the CoinGecko /onchain host required a key. Rate limits, CORS, unavailable endpoints or delisted pools may restrict a refresh. If vault verification fails, the live card shows composition only. The original snapshot remains selectable.

## How Solana is used

For the first four cases the collector resolves [Raydium](https://api-v3.raydium.io/docs/) CLMM vault addresses by pool ID and [Circle's USDC mint](https://developers.circle.com/stablecoins/usdc-contract-addresses). It then requests [getMultipleAccounts](https://solana.com/docs/rpc/http/getmultipleaccounts) with finalized commitment before and after the composition call. It checks the SPL Token program, decimals, mint and token account authority against the pool. The independently queried Raydium amount is shown separately. The two non-Raydium venues provide composition comparisons only.

![Slot readings and independent prices](02-evidence.png)

## Observed on 12 December 2026

The single composition response arrived at 06:19:52 UTC. Solana slots 480502044 and 480502085 had block times 06:19:49 and 06:19:58 UTC. The API has its own observation clock. The table shows units of USDC.

| Case | Composition | Vault before | Vault after | Raydium feed |
| --- | ---: | ---: | ---: | ---: |
| 01 | 3.698392 | 0.000660 | 0.000660 | 0.000660 |
| 02 | 63.531634 | 0.001519 | 0.001519 | 0.001519 |
| 03 | 102542.605756 | 102528.491494 | 102504.828123 | 102444.552594 |
| 04 | 101.921631 | 101.921631 | 101.921631 | 101.921631 |

Two readings can agree even when the balance moved between them. Caches, accounting rules and different clocks can also produce differences. Marked inventory does not measure executable depth. These observations establish neither fraud nor affiliation with any project sharing the displayed labels.

The chart uses USDC mark divided by the sum of both marks, multiplied by one million. Gray dots are the other selected cases. The gap compares the reported total with that sum. The 1% flag is a reporting convention, with an allowance for rounding of about half a micro-USDC. The comparison is withheld when the vault readings differ. Floating point values are used for display. Vault amounts in the archive retain their exact integer strings.

## Reproduce or update

Python 3.10+ uses only the standard library. In a fresh copy run `python3 capture.py --evidence ../private-responses` and then `EVIDENCE=../private-responses node --test qa.test.js`. This issues public read-only requests and replaces cases.js after a successful run. The pinned examples in this README describe the original capture. Later readings can and should differ. The response hashes and timestamps in cases.js refer only to their particular run. Keep raw responses and credentials outside the public site.

For a browser-only deployment, serve the HTML, CSS and JavaScript files using any static host. The example environment file documents optional environment variables for the script. It does not load a .env file. Never put credentials in a browser or commit them.

Run `node --test qa.test.js` with Node 20+ for the offline checks. An additional evidence check verifies raw SHA-256 digests, normalizes all eight source observations and checks vault authorities and balances. The interactive flow was tested against the captured payloads, including the connection failure state, three exports and eight screen widths. Browser refresh behavior also depends on network policy.

<img src="03-control.png" alt="Matching control on mobile" width="340">

Powered by [CoinGecko API](https://www.coingecko.com/en/api) and [GeckoTerminal](https://www.geckoterminal.com/). Other data from Raydium and Solana public RPC. Case selection was deliberate and cannot estimate prevalence.
