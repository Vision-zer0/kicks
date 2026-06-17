# Kicks Market Research

Research snapshot: June 17, 2026.

## The Short Version

Kicks should be a CLI-native investing control plane, not a command-line clone of every retail brokerage screen.

The CLI is where users search, discover, manage portfolios, follow strategies, run paper trades, and control an AI agent. Alpaca handles brokerage accounts, funding, custody, market data, and order execution. Kicks owns the workflow, social layer, rules, audit trail, and agent experience.

The first product should focus on US stocks and ETFs. Crypto, options, retirement accounts, cards, and other account types are later product tracks, not requirements for the first trading release.

## Competitor Landscape

| Product | What it proves | What Kicks should learn |
| --- | --- | --- |
| Robinhood | The benchmark for a simple, broad retail brokerage experience. | Users expect a fast path from discovery to order entry, but Kicks does not need to recreate every banking, card, retirement, and asset feature on day one. |
| Webull | Active investors want research, charts, screeners, community, and a more technical interface. | Build good discovery and monitoring commands, but keep the CLI focused instead of copying a desktop terminal. |
| Public | A direct threat: it offers multi-asset investing, programmatic trading, and AI agents that can act on a user's instructions. | "AI investing" and an API are already market expectations. Kicks needs a stronger command-line workflow, transparent agent rules, and useful social discovery. |
| eToro | Social investing and automatic copy trading can be a primary product, not just a feature. | Follow/copy needs clear performance history, risk information, allocation controls, and a way to pause or stop copying. |
| Dub | Following public investors, creators, and public figures is a real US investing category. | Kicks should separate real-time opt-in creators from delayed public disclosures. They are different data products. |
| Composer | Users want to describe a strategy, backtest it, and automate execution. | The agent needs a rules engine, paper mode, backtests, and clear limits before it can trade live. |
| Alpaca Trading CLI | There is already a provider-owned trading CLI with orders, market data, account management, watchlists, and automation. It is currently an alpha preview. | Do not wrap or copy it. Kicks should use Alpaca APIs directly and differentiate with social discovery, copy rules, agent policies, and a cloud control plane. |
| QuantConnect LEAN CLI | Serious algorithmic traders already use a CLI for research, backtests, and live deployment. | Kicks should target a simpler retail workflow, not compete as a general quant research platform. |
| Hummingbot | A CLI can run trading bots, paper mode, balance limits, and kill switches. | Treat safety controls and bot operations as first-class commands, especially when crypto arrives. |

## The Gap

There is no obvious leader that combines all of these in one CLI-first product:

- Alpaca-backed stock trading.
- Social discovery and transparent copy rules.
- A user-controlled AI trading agent.
- Paper and live modes with the same commands.
- A cloud service that can keep monitoring when the user's terminal is closed.

The command line by itself is not the moat. Public, Alpaca, QuantConnect, and Hummingbot prove that programmatic and agent-driven investing already exist. Kicks needs to win on a clear social signal graph, understandable agent controls, and a reliable workflow from research to execution.

## Alpaca Should Be the First Integration

Alpaca has the pieces needed for the stocks-first version:

- Trading API for accounts, orders, positions, activities, paper trading, fractional trading, and streaming.
- Market Data API for stock bars, quotes, trades, snapshots, screeners, news, and real-time streams.
- Node SDK for the TypeScript CLI.
- Connect API and OAuth for users who already have Alpaca accounts.
- Broker API for the later case where Kicks wants users to open Alpaca brokerage accounts under the Kicks product.

Use these paths in order:

1. **Paper trading first.** Every Kicks feature should work against an Alpaca paper account before live money is possible.
2. **Existing Alpaca accounts next.** Use Alpaca Connect OAuth so a user can authorize Kicks to access their own paper or live Alpaca account.
3. **Broker API only when necessary.** Use it only after Kicks is ready to own onboarding, account opening, funding, and the related compliance program.

For the first version, Kicks should use Alpaca's TypeScript/Node SDK or Alpaca's REST and WebSocket APIs. Alpaca's own CLI is useful as a benchmark, but it is an alpha preview and should not become a runtime dependency for Kicks.

## What the Cloud CLI Looks Like

The CLI remains the primary interface. The cloud service keeps durable work running.

```text
Kicks CLI
  -> Kicks API and job service
  -> agent and policy worker
  -> Alpaca trading and market-data adapters
  -> Kicks database, audit log, and notification service
```

The CLI should be able to run locally for research and paper trading. When a user starts a monitor, copy plan, or agent, Kicks sends that job to the cloud so it continues after the terminal closes.

Suggested command groups:

```text
kicks search AAPL
kicks discover --sector technology
kicks watchlist add core AAPL MSFT NVDA
kicks portfolio sync

kicks account connect --provider alpaca --env paper
kicks order preview buy AAPL --notional 100
kicks order submit <preview-id>

kicks follow add <creator-or-strategy>
kicks copy create <creator-or-strategy> --budget 100 --mode paper
kicks copy pause <copy-plan>

kicks agent create --budget 100 --mode paper
kicks agent run <agent>
kicks agent status <agent>
kicks agent pause <agent>
```

## The AI Agent

The agent should not receive unrestricted access to a brokerage account. It should receive typed tools and a policy:

- Read market data, portfolio state, watchlists, filings, and news.
- Propose an order or a portfolio change.
- Check the user's budget, allowed symbols, position limits, market hours, and current mode.
- Submit only an approved paper or live order.
- Record every decision, order, error, and cancellation.

The "$100 virtual card" should become an **agent allocation** inside the user's broker cash account. Kicks does not need to create or hold a card. It needs to enforce a maximum amount the agent may allocate, plus limits such as:

- Paper or live mode.
- Maximum order and daily notional.
- Allowed symbols and asset types.
- Maximum position size.
- Maximum number of orders per day.
- Confirmation required or auto-execute.
- Immediate kill switch.

Start with paper mode and order previews. Live automation should require an explicit opt-in, broker approval, and a product-specific compliance review. Automated or discretionary activity can trigger broker and advisory obligations; the exact model needs securities counsel and Alpaca compliance review.

## Copy Trading and "Following Bigger People"

Kicks needs two distinct follow products:

1. **Opt-in creators and strategies:** a creator connects an account or publishes a model portfolio. Kicks can provide current signals, a track record, and a user-defined copy rule.
2. **Public-disclosure tracking:** SEC filings can power research on institutions and insiders, but they are not live trading feeds. For example, Form 13F reports are due up to 45 days after a quarter ends. Label this data as delayed and research-only.

Do not promise that Kicks can instantly copy the trades of any public investor. Real-time copying requires the trader to opt in or to publish a strategy directly to Kicks.

## External Data and Services

Use Alpaca first for execution and market data. Add only the external sources that improve a specific command.

| Need | First choice | Why |
| --- | --- | --- |
| Stocks, positions, orders, paper trading, live trading | Alpaca Trading API | Core broker integration. |
| Quotes, bars, news, snapshots, streams | Alpaca Market Data API | Keeps the first stack simple. |
| User account connection | Alpaca Connect OAuth | Lets existing Alpaca users authorize Kicks. |
| Kicks-branded customer accounts | Alpaca Broker API | Later path for account opening and funding under Kicks. |
| Company filings and fundamentals | SEC EDGAR APIs | Free official filings and XBRL data. |
| Institutional-holding research | SEC Form 13F data | Useful for delayed research, not live copying. |
| Macro data | FRED API, later | Add only when macro signals become a real discovery feature. |
| Notifications | Email, push, or Slack provider, later | Needed when cloud monitors and agents run without an open terminal. |

Do not add Plaid, SnapTrade, Polygon, or another broker to the first build unless Alpaca cannot meet a defined requirement. One broker and one market-data source keeps the first live path testable.

## Build Order

1. Finish the current search, discovery, watchlist, portfolio, and data-refresh commands.
2. Add an Alpaca adapter behind a provider interface.
3. Add `paper` and `live` environments, with paper as the default.
4. Add account, order preview, order submit, order status, and activity commands.
5. Add cloud jobs for alerts and monitoring.
6. Add paper copy plans for opt-in model portfolios.
7. Add the agent with a strict policy, audit log, and kill switch.
8. Add live agent and live copy execution only after product, broker, and legal approval.
9. Build a GUI on the same API and contracts after the CLI flows are dependable.

## Sources

- [Alpaca Trading API](https://docs.alpaca.markets/docs/trading-api)
- [Alpaca Broker API](https://docs.alpaca.markets/docs/about-broker-api)
- [Alpaca Connect API](https://docs.alpaca.markets/docs/about-connect-api)
- [Alpaca Trading CLI](https://docs.alpaca.markets/us/docs/alpacas-cli)
- [Alpaca SDKs and tools](https://docs.alpaca.markets/us/docs/sdks-and-tools)
- [Robinhood](https://robinhood.com/)
- [Webull](https://www.webull.com/)
- [Public](https://public.com/)
- [eToro CopyTrader](https://www.etoro.com/copytrader/)
- [Dub](https://www.dubapp.com/)
- [Composer](https://www.composer.trade/)
- [QuantConnect LEAN CLI](https://www.quantconnect.com/docs/v2/lean-cli/key-concepts/getting-started)
- [Hummingbot Client](https://hummingbot.org/client/)
- [SEC EDGAR APIs](https://www.sec.gov/edgar/sec-api-documentation)
- [SEC Form 13F FAQ](https://www.sec.gov/divisions/investment/13ffaq.htm)
- [FINRA Rule 3260: Discretionary Accounts](https://www.finra.org/rules-guidance/rulebooks/finra-rules/3260)
