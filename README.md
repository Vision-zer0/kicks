# Kicks

Kicks is a finance discovery CLI that also forms the first backend boundary for a future platform. The MVP focuses on US stocks and ETFs, local portfolio/watchlist workflows, live Alpaca-backed market data, SQLite persistence, and a Python analytics engine called from a TypeScript service layer.

Kicks is informational tooling only. It does not provide investment advice or trade execution.

## Architecture

- `packages/contracts`: shared TypeScript `zod` schemas for CLI/backend contracts.
- `packages/cli`: TypeScript CLI, service layer, SQLite persistence, and Python engine client.
- `engine/kicks_engine`: Python 3.12 market-data provider interface, Alpaca provider, fixture provider, discovery scoring, and portfolio analytics.
- `engine/tests`: Python unit and protocol tests.

The CLI owns user state in SQLite. Python receives typed JSON over stdin and returns typed JSON over stdout, which keeps analytics reusable when an HTTP API is added later.

## Setup

This repo targets Node 24+ because the MVP uses the built-in `node:sqlite` module to avoid native package builds.

```sh
pnpm install
python3.12 -m venv .venv
.venv/bin/python -m pip install -e ".[dev]"
```

Create `.env` with Alpaca credentials before running live commands:

```sh
APCA_API_KEY_ID=your-alpaca-api-key-id
APCA_API_SECRET_KEY=your-alpaca-secret-key
APCA_API_BASE_URL=https://paper-api.alpaca.markets
ALPACA_DATA_FEED=iex
```

If your shell does not expose `pnpm`, the Codex workspace runtime currently has it at:

```sh
/Users/sachin/.cache/codex-runtimes/codex-primary-runtime/dependencies/bin/pnpm
```

## Commands

Run from source during development:

```sh
pnpm kicks
pnpm kicks -- doctor
pnpm kicks -- search apple
pnpm kicks -- market overview
pnpm kicks -- discover --limit 5
pnpm kicks -- watchlist create core
pnpm kicks -- watchlist add core AAPL MSFT NVDA
pnpm kicks -- portfolio create long-term
pnpm kicks -- portfolio add long-term AAPL --quantity 5 --average-cost 150
pnpm kicks -- portfolio analyze long-term
pnpm kicks -- data refresh
```

Running `pnpm kicks` with no command opens an interactive shell:

```text
Kicks interactive shell
kicks> search apple
kicks> discover --limit 5
kicks> portfolio list
kicks> exit
```

Use `--json` before a command for machine-readable output:

```sh
pnpm kicks -- --json discover --limit 3
```

## Verification

```sh
pnpm typecheck
pnpm test:ts
pnpm test:py
```

## Local State

By default Kicks stores data in `~/.kicks/kicks.sqlite`.

Override locations with:

- `KICKS_HOME`
- `KICKS_DB_PATH`
- `KICKS_PYTHON`
- `KICKS_ENGINE_PATH`
- `KICKS_MARKET_PROVIDER`: `alpaca` by default, or `fixture` for deterministic offline tests.
- `KICKS_LIVE_SYMBOLS`: comma-separated default live discovery universe, for example `AAPL,MSFT,NVDA,SPY`.
- `APCA_API_KEY_ID` / `APCA_API_SECRET_KEY`: Alpaca credentials.
- `APCA_API_BASE_URL`: Alpaca trading API base URL for asset metadata, defaulting to paper trading.
- `ALPACA_DATA_FEED`: Alpaca market data feed, defaulting to `iex`.

Alpaca market data availability depends on your account and configured feed. Kicks remains informational tooling only and does not execute trades.
