# BLOZ mainnet explorer patches (explorer.bloz.org)

The mainnet explorer runs upstream [btc-rpc-explorer](https://github.com/janoside/btc-rpc-explorer) (MIT)
at commit `26e282a06e87b645c6e0687e2503d26d1e623dea` with local BLOZ changes.

- `bloz-mainnet.patch` – `git diff --binary` of the live checkout (BLOZ coin config and units, supply/tx stats,
  BLOZ branding and icons, unified bloz.org suite header, Ask AI dock in `views/layout.pug`,
  `GET /api/mining/hashrate/blocks/:count` = `getnetworkhashps count`, 1-2016 or -1, 1-min cache).
- `bloz-theme.css` – copy to `public/style/bloz-theme.css` (v2 Dec 2026: dark glass design, explorer sub-navigation, dashboard).
- `mining-pools-configs-BLOZ/0.json` – copy to `public/txt/mining-pools-configs/BLOZ/0.json` (labels pool.bloz.org blocks).

Redesign 2026-12-04: new dashboard (`GET /api/bz/overview`: height, avg block time, hashrate, supply vs 21M,
mempool, peers, next halving, who found the last 144 blocks, live refresh), explorer sub-navigation + footer,
Bitcoin-only pages (quotes, holidays, whitepaper, fun, changelog) redirect to `/`, friendly error pages without
stack traces (`NODE_ENV=production` in `.env`), empty-mempool fixes (mempool summary no longer loads forever,
next block shows real fees instead of -10 BLOZ), crash guard for stray electrum responses.
The address index on 127.0.0.1:50001 is `explorer-bot-api/` in this repo (error replies now carry the request id,
index file loaded once instead of per request).

Apply on a clean checkout:

```
git clone https://github.com/janoside/btc-rpc-explorer.git && cd btc-rpc-explorer
git checkout 26e282a06e87b645c6e0687e2503d26d1e623dea
git apply --binary ../bloz-mainnet.patch
cp ../bloz-theme.css public/style/bloz-theme.css
```

Runtime settings come from `systemd/blockzero-mainnet-explorer.env.example` (never commit the real `.env`).
Snapshot taken 2026-12-04 (difficultyAdjustmentBlockCount 72 = real BLOZ retarget; 2016 showed only 12 of 340 epochs).

Charts 2026-12-05: new page `/charts` (menu "Charts") with hashrate, difficulty, block time, transactions and blocks found
over the whole chain, time filter 24H/7D/30D/90D/1Y/All, tooltips with block range, CSV download; data from
`GET /api/bz/chart-data` (all block headers, cached on disk in `/var/lib/bloz-explorer/chart-headers.json`, override with
`BTCEXP_BZ_CHART_CACHE`, updated every minute, re-reads the last 12 blocks for reorgs). Homepage shows a 30-day trend strip.
Older chart pages use the BLOZ colours. Not-found pages show a search box, `/xyzpub/*` answers 501 (Bitcoin-only tool).
This snapshot of `bloz-mainnet.patch` already contains `hochkomma.patch` (do not apply it twice).
