# Paper64 design

**Why:** learn trading basics on a phone with real stocks and $64,000 of fake money, in something that looks like mercuryjournal.app.

**Goals:** live prices for stocks and crypto; buy/sell in dollars; tap any term for a one-sentence explanation using your own numbers; trade journal with notes; balance chart (1W/1M/3M/1Y); popular list plus a practice feed labeled as made up; six moving backgrounds; one slider from plain cards to full liquid glass.

**Non-goals:** limit orders, options, shorting, accounts, reset.

**Anti-goals:** passing simulated prices or made-up feed trades off as real; copying Mercury's name or logo.

## Approaches
1. Static website on the home screen (picked): free, live prices work, data stays on the phone. Code is public.
2. Private Claude page: quickest, but outside connections are limited.
3. Native iPhone app: needs a Mac and usually a paid developer account.

## Rules
- Market orders only, fractional shares, never spend more cash than you have or sell more than you own.
- Stocks: real price in market hours. Closed: drift from the last real price, labeled "Simulated", snaps back at open. Trades at simulated prices are tagged in the journal.
- Without a data key, stocks run simulated and say so.
- The data key and all trades are stored only on the phone.
- Glass: the background bends at panel edges (we draw it, so we can bend it); scrolling text behind is only blurred.
- Motion stops when the phone asks for reduced motion.

## Look
Mercury White default: white, liquid chrome waves, black pill buttons, soft grey cards, bold sans headings with an italic serif accent.
