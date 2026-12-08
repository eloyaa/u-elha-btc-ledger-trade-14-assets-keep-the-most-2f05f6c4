// BTC Ledger bot: a slow trend follower on BTC-quoted 15-minute candles.
//
// One line in, one decision out, in lockstep, until stdin ends. Nothing is
// written to stdout except the decision for the line just read, and nothing
// at all is written to stderr. The bot keeps no clock and no randomness, so
// two runs over the same candles decide the same way on every line.
//
// How it decides (the full reasoning is in STRATEGY.md):
//   - Two exponential moving averages of each asset's close: a fast one over
//     12 candles (3 hours) and a slow one over 48 (12 hours).
//   - Buy 60% of total holdings when the fast average sits more than 1%
//     above the slow one; sell everything when it sits more than 1% below.
//     The 1% band is a dead zone: inside it the bot holds, so chop does not
//     make it trade on noise and pay the 0.3% fee for nothing.
//   - On the very first line of the run it buys a 20% probe slice. That one
//     trade is deliberate: an entry with no filled trade of its own ranks
//     below every entry that traded and takes no prize, even with a good
//     score. The probe is small enough that a falling market costs little.
//   - Orders fill at the next candle's open, so the bot tracks what it asked
//     for and only counts an order as filled when the asset's next line
//     closes exactly one step later. A later line means the order was
//     rejected (no candle) and nothing changed.
//
// Prices arrive as exact integer strings in pBTC; they are read as doubles
// for the moving averages. A double holds about 15-16 significant digits,
// so the rounding on a price near 6e16 pBTC is around one part in 1e15 -
// far below the 1% band the decisions turn on. All money decisions the
// replay makes (spends, quantities, fees) stay the replay's own exact
// integers; this bot only ever sends a side and a whole percent.

const STEP_MS = 15 * 60_000;
const FAST_N = 12;
const SLOW_N = 48;
const BAND = 0.01;
const BUY_PCT = 60;
const PROBE_PCT = 20;
const HOLD = { action: 'hold' } as const;

/** What the bot remembers about one asset between its candles. */
interface AssetState {
  fast: number | null;
  slow: number | null;
  held: boolean;
  pending: { side: 'buy' | 'sell'; t: number } | null;
  lines: number;
}

const assets = new Map<string, AssetState>();
let firstLineSeen = false;

/**
 * Lines of stdin, split on "\n" alone and decoded as UTF-8. A "\r" stays
 * inside its line (the replay never sends one); an empty line is still a
 * line, answered with a hold; a last line with no newline is yielded too.
 */
async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

/** The one decision for a candle line: a buy, a sell, or a hold. */
function decide(line: string): object {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return HOLD;
  }
  if (c === null || typeof c !== 'object') return HOLD;
  const { asset, t, open, close } = c;
  if (
    typeof asset !== 'string' ||
    !Number.isSafeInteger(t) ||
    typeof open !== 'string' ||
    typeof close !== 'string' ||
    !/^[0-9]{1,20}$/.test(open) ||
    !/^[0-9]{1,20}$/.test(close)
  ) {
    return HOLD;
  }
  const closeNum = Number(close);
  if (!Number.isFinite(closeNum) || closeNum <= 0) return HOLD;

  let st = assets.get(asset);
  if (st === undefined) {
    assets.set(asset, (st = { fast: null, slow: null, held: false, pending: null, lines: 0 }));
  }

  // An order decided on this asset's previous line filled at this candle's
  // open only when this is the very next step. A later line means the order
  // never filled, so the position is unchanged either way; the pending order
  // is done with in both cases.
  if (st.pending !== null && (t as number) === st.pending.t + STEP_MS) {
    st.held = st.pending.side === 'buy';
  }
  st.pending = null;
  st.lines += 1;

  // Seed both averages at the first close, then let them trail the price.
  if (st.fast === null || st.slow === null) {
    st.fast = closeNum;
    st.slow = closeNum;
  } else {
    st.fast += (2 / (FAST_N + 1)) * (closeNum - st.fast);
    st.slow += (2 / (SLOW_N + 1)) * (closeNum - st.slow);
  }

  // The probe: one small trade on the run's first line, so the entry always
  // holds at least one filled trade and stays prize-eligible.
  if (!firstLineSeen) {
    firstLineSeen = true;
    st.pending = { side: 'buy', t: t as number };
    return { action: 'buy', pct: PROBE_PCT };
  }

  // The slow average needs a full window of candles before its reading means
  // anything; until then the bot watches and holds.
  if (st.lines <= SLOW_N) return HOLD;

  const ratio = (st.fast as number) / (st.slow as number);
  if (ratio > 1 + BAND && !st.held) {
    st.pending = { side: 'buy', t: t as number };
    return { action: 'buy', pct: BUY_PCT };
  }
  if (ratio < 1 - BAND && st.held) {
    st.pending = { side: 'sell', t: t as number };
    return { action: 'sell', pct: 100 };
  }
  return HOLD;
}

for await (const line of stdinLines()) {
  // Wait for the pipe to take the answer before reading on: one line out
  // per line in, in lockstep.
  if (!process.stdout.write(`${JSON.stringify(decide(line))}\n`)) {
    await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
  }
}
