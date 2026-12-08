# BTC Ledger bot — slow trend follower

![BTC Ledger](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)
![Rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/eloyaa/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/rank.svg)
![Reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/eloyaa/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/reward.svg)

A trading bot for the [make.fun](https://make.fun) bounty [BTC Ledger: Trade 3 Assets, Keep the Most BTC](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4): it starts with 1 BTC of paper money and trades ETH, SOL and RAY against BTC on 15-minute candles, judged on final BTC × (1 − worst drawdown).

It follows the slow trend — fast EMA (12 candles) vs slow EMA (48 candles) with a 1% deadband — buys 60% on a confirmed uptrend, sells everything on a confirmed downtrend, and opens with a small 20% probe trade so the entry always holds at least one filled trade. See [STRATEGY.md](STRATEGY.md) for the full reasoning and practice results.

Run it: `node main.ts` — it reads candle lines on stdin and answers one decision per line on stdout (Node 22, standard library only, no network).
