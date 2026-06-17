# Kicks Vision

Kicks starts as a CLI for stocks and market research. It should make it easy to:

- Search stocks and ETFs.
- Discover opportunities.
- Manage watchlists.
- Track and analyze portfolios.
- Refresh market data.

The CLI is the product core. It should be useful on its own, then become the backend for a future web, desktop, or mobile app.

## Where It Goes

After the core commands are working, users should be able to connect an existing brokerage or investment account. Kicks should not hold customer money or build its own clearing system. A broker or account provider handles custody, funding, and order execution; Kicks handles the workflow and user experience.

Over time, the CLI should support the actions people expect from a modern investing account:

- View balances, positions, and activity.
- Monitor stocks and portfolios.
- Buy and sell through a connected broker.
- Follow traders and copy trades with user-defined rules.
- Use paper trading before risking real money.

Kicks can also offer an AI agent that watches markets and portfolios, looks for opportunities, and takes actions within a user-approved budget and set of rules. For example, a user could allocate $100 to an agent and let it monitor, buy, sell, and report on that account within its permissions.

## Technical Direction

- TypeScript owns the CLI, shared contracts, command flows, and future application backend.
- Python is allowed for analytics, data work, and models where it is useful.
- Keep the stack limited to TypeScript and Python so it stays fast to build, easy to test, and easy to operate.
- Add a GUI only after the CLI commands and underlying services are dependable.

Kicks should grow from a strong stock-discovery CLI into a full investing interface without losing the simplicity of the command line.
