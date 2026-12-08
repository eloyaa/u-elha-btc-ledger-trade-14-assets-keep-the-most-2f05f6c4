# Strategy: slow trend following with a deadband and a probe trade

## The game

The bot starts with 1 BTC of paper money and trades ETH, SOL and RAY
against BTC on 15-minute candles. Every trade costs 0.3% and fills at the
next candle's open. The score is **final BTC × (1 − worst drawdown)**:
growing the pile matters, but so does never letting it dip far from its
peak. A bot that only holds keeps exactly 1 BTC — and an entry with no
filled trade of its own ranks below every entry that traded and takes no
prize, whatever its score.

## The bot

For each asset separately, the bot tracks two exponential moving averages
of the close price (quoted in BTC):

- **fast**, 12 candles (3 hours);
- **slow**, 48 candles (12 hours).

It buys **60% of total holdings** when the fast average sits more than
**1% above** the slow one, and sells **100%** when the fast average sits
more than **1% below** it. Between −1% and +1% it holds: the band is a
dead zone, so sideways chop does not make it trade on noise and pay the
fee for nothing. The slow average needs a full 48 candles before the bot
trusts it, so the first 12 hours are watch-only.

On the run's very first line the bot buys a **20% probe** slice. That one
trade is deliberate: it guarantees at least one filled trade, so the entry
stays prize-eligible even if the whole final window trends down and the
trend rule never fires. Twenty percent is small enough that a falling
market costs little — in testing, the probe cost about 1.4–1.7% of
holdings in a down market, and the trend rule then sells it.

Orders fill at the next candle's open, so the bot tracks what it asked
for and only counts an order as filled when the asset's next line closes
exactly one step later. A later line means the order was rejected (no
candle at the next step) and nothing changed.

## Why this shape

The practice window (1–4 Dec 2026) was a smooth uptrend for all three
assets against BTC (+7% to +10%), and the house momentum baseline
churned itself to pieces on it: 440 trades, 0.232 BTC of fees, final
0.788 BTC, score 0.621. Anything that trades on every candle loses to
fees alone. Buy-and-hold scored 1.054 on that window — but 0.822 on the
same candles played backwards, a down market. The final window (11–14
Dec) is a different three days; nobody knows its direction.

So the bot trades the fewest times that still catch a trend: two trades
on the practice window. It gives up the first part of a move (the trend
has to prove itself past the 1% band) in exchange for never being fully
invested in a falling market.

## Practice results (local replay, exact integer engine)

| setup | up window | down window (reversed) | shuffled returns |
|---|---:|---:|---:|
| this bot | **1.034** (F 1.054, dd 1.9%, 2 trades) | **0.973** (F 0.986, dd 1.4%, 2 trades) | **1.022** (F 1.037, dd 1.4%, 2 trades) |
| buy-and-hold 33% each | 1.054 | 0.822 | 1.057 |
| house momentum baseline | 0.621 | — | — |
| hold only | 1.000 (0 trades, ineligible) | 1.000 (0 trades, ineligible) | 1.000 (0 trades, ineligible) |

The down window is the practice candles played backwards; the shuffled
window keeps the same total return but scrambles the order. They are
robustness checks, not predictions. The final window will differ from
all three, and no practice number is a promise about it. What the table
does say: this bot's worst tested case (0.973, still eligible) is far
above buy-and-hold's worst (0.822), and its best case (1.034) is close
to buy-and-hold's best (1.054). That asymmetry — small upside given up,
large downside avoided — is the whole bet.

## Determinism

No clock, no randomness, no network. The only arithmetic is the two
moving averages in double precision; the 1% band is many orders of
magnitude above double rounding on these prices, so two runs decide
identically on every line.
