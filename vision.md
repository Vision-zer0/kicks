# Kicks Vision

## Purpose

Kicks is a finance discovery and portfolio intelligence tool. The current project is a local-first CLI with a TypeScript service layer, SQLite storage, shared TypeScript contracts, and a Python analytics engine. The next goal is to move from fixture-backed data and manually entered portfolios to:

- Live market data from a real market-data provider.
- Read-only connection to a real investment or brokerage account.
- Portfolio analytics that combine real holdings with live prices.

The first production-quality version should stay informational only. Trade execution should be treated as a separate future track, not part of the initial account-linking work.

## Current Baseline

The repo already has a useful foundation:

- `packages/contracts`: shared `zod` schemas for market, discovery, and portfolio contracts.
- `packages/cli`: CLI commands, service layer, SQLite storage, and Python engine client.
- `engine/kicks_engine`: Python provider interface, fixture provider, discovery scoring, and portfolio analytics.
- `engine/tests` and `packages/cli/test`: protocol, analytics, storage, and CLI smoke tests.

Current limitations:

- Market data comes from `FreeFixtureProvider`.
- Portfolio positions are manually entered into local SQLite.
- The Python engine is request/response over stdin/stdout, which is good for snapshots but not enough by itself for long-lived streaming.
- No account-linking, secret storage, provider config, sync history, or external-account data model exists yet.

## Product Principles

- Read-only first: connect accounts for holdings, balances, transactions, and analysis before considering orders.
- Provider-neutral design: one provider can be active, but interfaces should allow replacement.
- No raw brokerage credentials: use OAuth, hosted link flows, API keys, or provider-issued tokens.
- Local-first by default: keep personal portfolio data local until there is an explicit hosted app decision.
- Transparent analytics: every score or recommendation-like output must show inputs and rationale.
- Clear data freshness: every quote, holding, and analysis response should carry `provider` and `asOf`.
- Explicit risk boundaries: Kicks is informational tooling, not investment advice.

## Decisions To Discuss

Before wiring real accounts, we should decide these in order:

1. Asset universe: US stocks and ETFs only, or also options, crypto, mutual funds, and international assets?
2. Market-data provider: Alpaca, Polygon/Massive, IEX Cloud, Twelve Data, or another provider?
3. Data depth: latest quote only, delayed quotes, real-time WebSocket stream, historical bars, fundamentals, or news?
4. Portfolio provider: Plaid Investments, SnapTrade, direct broker API, or manual CSV import first?
5. Brokerage target: Robinhood, Fidelity, Schwab, Public, Alpaca, Interactive Brokers, or something else?
6. Account mode: read-only aggregation only, or eventual paper/live trading support?
7. Interface target: CLI only for now, local web dashboard next, or hosted web app?
8. Privacy model: local-only SQLite, encrypted local database, or cloud database later?

## Integration Options

### Market Data

The live market-data integration should start with one provider behind the existing `MarketDataProvider` interface.

Provider candidates to evaluate:

- Alpaca Market Data API: HTTP and WebSocket market data, useful if paper/live brokerage support may matter later.
- Polygon/Massive Stocks API: REST and WebSocket market data, useful for broader market-data depth.

Initial market-data scope:

- Symbol search.
- Latest snapshot for selected symbols.
- Market overview using major index ETFs and sector ETFs.
- Local cache of latest snapshots in SQLite.
- Provider status in `doctor`.

Later market-data scope:

- Intraday/historical bars.
- Real-time watchlist stream.
- Corporate actions and splits.
- Fundamentals and news.
- Rate-limit aware background refresh.

### Portfolio Account Connection

The real portfolio account integration should start read-only.

Provider candidates to evaluate:

- Plaid Investments: holdings, securities, balances, and investment transactions for supported institutions.
- SnapTrade: brokerage connection portal and unified brokerage account/position data.
- Direct broker API: best if the target broker has strong developer support, but higher long-term maintenance because each broker is different.

Initial account scope:

- Connect one user account through a provider-supported flow.
- Store only provider-issued access tokens or connection identifiers.
- Sync accounts, holdings, balances, and transactions into local SQLite.
- Map external holdings into Kicks portfolio positions for analysis.
- Preserve manual portfolios separately from synced portfolios.

Out of scope for the first account release:

- Order placement.
- Options exercise or advanced derivatives workflows.
- Margin calculations beyond provider-reported balances.
- Tax reporting.

## Target Architecture

Keep the current boundaries and add provider modules around them.

```text
packages/contracts
  shared schemas for market data, account data, holdings, transactions, sync runs

packages/cli
  CLI commands, local config, SQLite persistence, account-link commands

engine/kicks_engine
  market-data adapters, analytics, discovery, portfolio analysis

future packages/api
  local or hosted HTTP API when the product needs a dashboard or account-link callback
```

Important architectural choice:

- REST-like snapshot calls can stay in the current Python engine protocol.
- Long-lived streaming should become a separate command/process, local daemon, or future API service instead of forcing it through the existing stdin/stdout request model.

## Data Model Additions

Add these tables when account and live data work begins:

- `provider_connections`: provider name, connection status, scopes, created time, last sync time, token reference.
- `external_accounts`: broker/institution account metadata, masked account number, account type, currency.
- `external_holdings`: account id, symbol/security id, quantity, cost basis, market value, provider values, as-of time.
- `external_transactions`: buys, sells, dividends, fees, deposits, withdrawals, and provider transaction ids.
- `sync_runs`: provider, sync type, started time, completed time, status, error message.
- `market_quotes`: latest live quote per symbol with bid, ask, last, volume, provider, and as-of time.
- `price_bars`: optional historical OHLCV bars by symbol/timeframe.

Secret handling:

- Do not store raw broker credentials.
- Prefer OS keychain or encrypted local secret storage for access tokens.
- `.env` is acceptable for early local API keys, but it must remain ignored and never become the long-term account-token store.

## Build Plan

### Phase 0: Confirm Integration Direction

Goal: choose the first market-data provider and the first portfolio connection path.

Tasks:

- Pick the initial asset universe.
- Pick the market-data provider.
- Pick the account provider or broker.
- Decide whether the first version is CLI-only or needs a small local web callback server.
- Write required env vars and account-link prerequisites.

Acceptance criteria:

- We can name the first provider for market data.
- We can name the first provider or broker for account linking.
- We know whether account connection requires OAuth/browser callback support.

### Phase 1: Provider Configuration Scaffold

Goal: make provider selection explicit instead of hardcoding `FreeFixtureProvider`.

Tasks:

- Add a config loader for provider settings.
- Add env vars such as `KICKS_MARKET_PROVIDER`, `KICKS_MARKET_API_KEY`, and provider-specific base URLs.
- Add a provider factory in Python.
- Keep `free-fixture` as the default test provider.
- Extend `doctor` to show configured provider and missing credentials without printing secrets.

Acceptance criteria:

- `pnpm kicks -- doctor` reports the active market provider.
- Tests still run with the fixture provider.
- Missing API keys produce clear errors.

### Phase 2: Live Market Snapshot Provider

Goal: replace fixture snapshots with real latest market data for a small symbol set.

Tasks:

- Implement a live provider behind `MarketDataProvider`.
- Support `search_symbols`, `snapshots`, `market_overview`, and `refresh`.
- Normalize provider responses into `MarketSnapshot`.
- Add retry, timeout, and rate-limit handling.
- Add tests with recorded/mock provider responses.

Acceptance criteria:

- `pnpm kicks -- data refresh` fetches real snapshots when credentials are configured.
- `pnpm kicks -- market overview` works with live data.
- Cached snapshots include provider and as-of timestamps.

### Phase 3: Market Data Reliability

Goal: make live data dependable enough for daily use.

Tasks:

- Add `sync_runs` or `data_refresh_runs`.
- Track provider failures and stale data.
- Add a `data status` command.
- Keep last good cache when the provider is unavailable.
- Add provider-specific rate-limit notes to errors.

Acceptance criteria:

- The CLI can explain whether data is live, stale, cached, or unavailable.
- Failed refreshes do not corrupt the latest good cache.

### Phase 4: Portfolio Connection Scaffold

Goal: introduce account-linking boundaries without syncing real money data yet.

Tasks:

- Add account/provider schemas in `packages/contracts`.
- Add storage tables for connections, accounts, holdings, transactions, and sync runs.
- Add `BrokerageProvider` or `PortfolioAccountProvider` interface.
- Add CLI commands such as `account connect`, `account list`, `account sync`, and `account status`.
- Add a fake/sandbox account provider for tests.

Acceptance criteria:

- The app can represent linked accounts and synced holdings without a real provider.
- Tests cover account storage and sync state transitions.

### Phase 5: Real Read-Only Account Sync

Goal: connect a real account and import holdings safely.

Tasks:

- Implement the chosen account provider.
- Complete OAuth/link flow or provider connection portal.
- Store token references securely.
- Sync accounts, balances, holdings, securities, and transactions.
- Map synced holdings to Kicks portfolio analysis input.
- Add a command such as `portfolio analyze --linked <account-or-portfolio>`.

Acceptance criteria:

- One real account can be connected in read-only mode.
- Holdings sync into local storage.
- Portfolio analysis uses synced quantities and live prices.
- No raw credentials or tokens are printed.

### Phase 6: Portfolio Intelligence

Goal: make real holdings useful beyond P&L.

Tasks:

- Add allocation by sector, asset type, account, and symbol.
- Add concentration warnings.
- Add overlap detection between ETFs and direct holdings where data is available.
- Add stale-price and unmapped-security warnings.
- Add discovery scoring that accounts for existing holdings.

Acceptance criteria:

- Analysis clearly explains exposures, risks, and missing data.
- Discovery can avoid or favor symbols based on current holdings.

### Phase 7: Live Streaming

Goal: add real-time quote updates for watchlists and portfolio holdings.

Tasks:

- Add a streaming adapter separate from the current request/response engine path.
- Add commands such as `kicks stream AAPL MSFT` and `kicks stream --watchlist core`.
- Support reconnects, heartbeats, and graceful shutdown.
- Update terminal output without corrupting logs or JSON mode.

Acceptance criteria:

- A watchlist can show live quote updates in the terminal.
- Connection drops are visible and recoverable.

### Phase 8: Local API Or Dashboard

Goal: support richer workflows when the CLI is not enough.

Tasks:

- Add a local HTTP API package if account linking needs browser redirects or a dashboard.
- Reuse `packages/contracts` schemas.
- Keep the CLI as a first-class interface.
- Add a simple portfolio dashboard only after data sync is stable.

Acceptance criteria:

- Account callbacks or dashboards do not duplicate business logic.
- CLI and API use the same storage and contracts.

### Phase 9: Security And Compliance Hardening

Goal: make real-account usage safe to keep using.

Tasks:

- Add secret redaction in all logs and errors.
- Add encrypted token storage or OS keychain integration.
- Add account disconnect and data deletion commands.
- Add audit-friendly sync logs.
- Keep investment-advice disclaimers visible in user-facing outputs.

Acceptance criteria:

- Users can disconnect an account and remove synced data.
- Secrets never appear in normal output, JSON output, or test snapshots.

### Phase 10: Optional Trading Track

Goal: consider trading only after read-only data is reliable.

This should be a separate decision and design document.

Minimum requirements before any trading work:

- Paper trading first.
- Explicit user confirmation for every live order.
- Separate permissions from read-only account linking.
- Order preview, validation, idempotency, and audit log.
- Kill switch and clear failure handling.

## Suggested Scaffold

Likely files to add or change:

```text
engine/kicks_engine/config.py
engine/kicks_engine/providers/factory.py
engine/kicks_engine/providers/live_base.py
engine/kicks_engine/providers/alpaca.py
engine/kicks_engine/providers/polygon.py
engine/kicks_engine/accounts/base.py
engine/kicks_engine/accounts/fake.py
engine/kicks_engine/accounts/plaid.py
engine/kicks_engine/accounts/snaptrade.py

packages/contracts/src/account.ts
packages/contracts/src/market.ts
packages/contracts/src/index.ts

packages/cli/src/services/config.ts
packages/cli/src/services/accountService.ts
packages/cli/src/services/marketService.ts
packages/cli/src/services/storage.ts
packages/cli/src/cli.ts
```

The exact provider files should only be added for the provider we choose first.

## Commands To Grow Toward

```sh
pnpm kicks -- doctor
pnpm kicks -- data status
pnpm kicks -- data refresh --symbols AAPL,MSFT,NVDA
pnpm kicks -- market overview
pnpm kicks -- stream --watchlist core

pnpm kicks -- account connect --provider plaid
pnpm kicks -- account list
pnpm kicks -- account sync
pnpm kicks -- account disconnect <connection-id>

pnpm kicks -- portfolio analyze long-term
pnpm kicks -- portfolio analyze --linked <account-id>
pnpm kicks -- discover --use-portfolio <portfolio-or-account>
```

## Immediate Next Steps

1. Decide the first market-data provider.
2. Decide the first portfolio account provider or broker.
3. Confirm read-only scope for the first real-account release.
4. Add provider configuration and factory scaffolding.
5. Add live market snapshot provider with tests.
6. Add account storage/contracts with a fake provider.
7. Add real account-linking only after the storage and fake sync path are tested.

## Provider References

Checked on 2026-06-17:

- Alpaca Market Data WebSocket docs: https://docs.alpaca.markets/us/docs/streaming-market-data
- Alpaca general WebSocket streaming docs: https://docs.alpaca.markets/us/docs/websocket-streaming
- Plaid Investments API docs: https://plaid.com/docs/api/products/investments/
- Plaid Investments overview: https://plaid.com/docs/investments/
- SnapTrade API docs: https://docs.snaptrade.com/
- SnapTrade Connection Portal docs: https://docs.snaptrade.com/docs/connections
- Polygon/Massive API docs: https://massive.com/docs
- Polygon/Massive WebSocket quickstart: https://massive.com/docs/websocket/quickstart
