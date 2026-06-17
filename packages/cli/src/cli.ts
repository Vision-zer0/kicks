#!/usr/bin/env node
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { Command, CommanderError } from "commander";
import {
  DiscoveryCriteriaSchema,
  type DiscoveryResult,
  type MarketOverviewResponse,
  type PortfolioAnalysis,
  type SymbolSearchResult
} from "@kicks/contracts";
import { createServices, type KicksServices } from "./services/factory.js";
import {
  formatDataRefresh,
  formatDiscovery,
  formatDoctor,
  formatMarketOverview,
  formatPortfolioAnalysis,
  formatPortfolios,
  formatSearchResults,
  formatWatchlists,
  notice
} from "./ui/output.js";

type GlobalOptions = {
  json?: boolean;
  db?: string;
  python?: string;
  engine?: string;
};

function numberOption(value: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Expected a number, received ${value}`);
  }
  return parsed;
}

function stringList(value?: string): string[] | undefined {
  if (!value) {
    return undefined;
  }

  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

async function withServices<T>(
  program: Command,
  callback: (services: KicksServices) => Promise<T>
): Promise<T> {
  const opts = program.opts<GlobalOptions>();
  const services = createServices({
    dbPath: opts.db,
    pythonExecutable: opts.python,
    enginePath: opts.engine
  });

  try {
    return await callback(services);
  } finally {
    services.close();
  }
}

function writeOutput<T>(
  program: Command,
  value: T,
  render: (value: T) => string
): void {
  if (program.opts<GlobalOptions>().json) {
    console.log(JSON.stringify(value, null, 2));
    return;
  }

  console.log(render(value));
}

export function buildProgram(): Command {
  const program = new Command();

  program
    .name("kicks")
    .description("Finance discovery and portfolio CLI.")
    .option("--json", "Print machine-readable JSON")
    .option("--db <path>", "SQLite database path")
    .option("--python <path>", "Python executable for the analytics engine")
    .option("--engine <path>", "Path to the Python engine entrypoint")
    .showHelpAfterError();

  program
    .command("shell")
    .description("Start an interactive Kicks shell.")
    .action(async () => {
      await runInteractive();
    });

  program
    .command("search")
    .description("Search US stock and ETF symbols.")
    .argument("<query>", "Symbol or company/fund name")
    .option("-l, --limit <number>", "Maximum results", numberOption, 10)
    .action(async (query: string, options: { limit: number }) => {
      await withServices(program, async ({ market }) => {
        const results = await market.search({ query, limit: options.limit });
        writeOutput<SymbolSearchResult[]>(program, results, formatSearchResults);
      });
    });

  const market = program.command("market").description("Market overview commands.");

  market
    .command("overview")
    .description("Show broad market and sector ETF snapshots.")
    .action(async () => {
      await withServices(program, async ({ market: marketService }) => {
        const overview = await marketService.overview();
        writeOutput<MarketOverviewResponse>(program, overview, formatMarketOverview);
      });
    });

  program
    .command("discover")
    .description("Rank stocks and ETFs with transparent discovery scoring.")
    .option("-l, --limit <number>", "Maximum results", numberOption, 10)
    .option("--min-price <number>", "Minimum last price", numberOption)
    .option("--max-price <number>", "Maximum last price", numberOption)
    .option("--sectors <items>", "Comma-separated sectors")
    .option("--symbols <items>", "Comma-separated symbols")
    .option("--stocks-only", "Exclude ETFs")
    .action(async (opts: {
      limit: number;
      minPrice?: number;
      maxPrice?: number;
      sectors?: string;
      symbols?: string;
      stocksOnly?: boolean;
    }) => {
      await withServices(program, async ({ market: marketService }) => {
        const criteria = DiscoveryCriteriaSchema.parse({
          limit: opts.limit,
          minPrice: opts.minPrice,
          maxPrice: opts.maxPrice,
          sectors: stringList(opts.sectors),
          symbols: stringList(opts.symbols),
          includeEtfs: !opts.stocksOnly
        });
        const results = await marketService.discover(criteria);
        writeOutput<DiscoveryResult[]>(program, results, formatDiscovery);
      });
    });

  const watchlist = program.command("watchlist").description("Manage local watchlists.");

  watchlist
    .command("create")
    .argument("<name>", "Watchlist name")
    .description("Create a watchlist.")
    .action(async (name: string) => {
      await withServices(program, async ({ storage }) => {
        const created = storage.createWatchlist(name);
        writeOutput(program, created, (value) => formatWatchlists([value]));
      });
    });

  watchlist
    .command("add")
    .argument("<name>", "Watchlist name")
    .argument("<symbols...>", "Symbols to add")
    .description("Add symbols to a watchlist.")
    .action(async (name: string, symbols: string[]) => {
      await withServices(program, async ({ storage }) => {
        for (const symbol of symbols) {
          storage.addWatchlistSymbol(name, symbol);
        }
        const updated = storage.getWatchlist(name);
        writeOutput(program, updated, (value) => formatWatchlists(value ? [value] : []));
      });
    });

  watchlist
    .command("list")
    .description("List watchlists.")
    .action(async () => {
      await withServices(program, async ({ storage }) => {
        writeOutput(program, storage.listWatchlists(), formatWatchlists);
      });
    });

  watchlist
    .command("remove")
    .argument("<name>", "Watchlist name")
    .argument("<symbols...>", "Symbols to remove")
    .description("Remove symbols from a watchlist.")
    .action(async (name: string, symbols: string[]) => {
      await withServices(program, async ({ storage }) => {
        for (const symbol of symbols) {
          storage.removeWatchlistSymbol(name, symbol);
        }
        const updated = storage.getWatchlist(name);
        writeOutput(program, updated, (value) => formatWatchlists(value ? [value] : []));
      });
    });

  const portfolio = program.command("portfolio").description("Manage local portfolios.");

  portfolio
    .command("create")
    .argument("<name>", "Portfolio name")
    .description("Create a portfolio.")
    .action(async (name: string) => {
      await withServices(program, async ({ storage }) => {
        const created = storage.createPortfolio(name);
        writeOutput(program, created, (value) => formatPortfolios([value]));
      });
    });

  portfolio
    .command("add")
    .argument("<name>", "Portfolio name")
    .argument("<symbol>", "Symbol to add or update")
    .requiredOption("-q, --quantity <number>", "Position quantity", numberOption)
    .requiredOption("--average-cost <number>", "Average cost per share", numberOption)
    .description("Add or update a portfolio position.")
    .action(async (name: string, symbol: string, opts: { quantity: number; averageCost: number }) => {
      await withServices(program, async ({ storage }) => {
        storage.addPortfolioPosition(name, {
          symbol,
          quantity: opts.quantity,
          averageCost: opts.averageCost
        });
        const updated = storage.getPortfolio(name);
        writeOutput(program, updated, (value) => formatPortfolios(value ? [value] : []));
      });
    });

  portfolio
    .command("list")
    .description("List portfolios.")
    .action(async () => {
      await withServices(program, async ({ storage }) => {
        writeOutput(program, storage.listPortfolios(), formatPortfolios);
      });
    });

  portfolio
    .command("analyze")
    .argument("<name>", "Portfolio name")
    .description("Analyze a portfolio with the Python engine.")
    .action(async (name: string) => {
      await withServices(program, async ({ portfolio: portfolioService }) => {
        const analysis = await portfolioService.analyze(name);
        writeOutput<PortfolioAnalysis>(program, analysis, formatPortfolioAnalysis);
      });
    });

  const data = program.command("data").description("Market-data cache commands.");

  data
    .command("refresh")
    .description("Refresh local market snapshots from the configured provider.")
    .action(async () => {
      await withServices(program, async ({ market: marketService }) => {
        const refreshed = await marketService.refresh();
        writeOutput(program, refreshed, formatDataRefresh);
      });
    });

  program
    .command("doctor")
    .description("Validate local runtime, SQLite, and provider wiring.")
    .action(async () => {
      await withServices(program, async ({ doctor }) => {
        const report = await doctor.run();
        writeOutput(program, report, formatDoctor);
      });
    });

  return program;
}

export async function run(argv = process.argv): Promise<void> {
  const normalizedArgv = [...argv];
  while (normalizedArgv[2] === "--") {
    normalizedArgv.splice(2, 1);
  }

  if (normalizedArgv.length <= 2) {
    if (process.stdin.isTTY && process.stdout.isTTY) {
      await runInteractive();
      return;
    }

    buildProgram().help();
    return;
  }

  const program = buildProgram();
  await program.parseAsync(normalizedArgv);
}

export async function runInteractive(): Promise<void> {
  console.log("Kicks interactive shell");
  console.log("Type commands like: search apple, discover --limit 5, portfolio list");
  console.log("Type help for commands, clear to clear the screen, or exit to leave.");

  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: true
  });

  try {
    while (true) {
      let line: string;
      try {
        line = (await rl.question("kicks> ")).trim();
      } catch (error) {
        if (error instanceof Error && error.message.includes("readline was closed")) {
          break;
        }
        throw error;
      }
      if (!line) {
        continue;
      }
      const lower = line.toLowerCase();
      if (lower === "exit" || lower === "quit") {
        break;
      }
      if (lower === "clear") {
        console.clear();
        continue;
      }

      try {
        const tokens = splitCommandLine(line);
        if (tokens[0] === "kicks") {
          tokens.shift();
        }
        if (tokens[0] === "?") {
          tokens.splice(0, 1, "help");
        }

        const program = buildProgram();
        program.exitOverride();
        await program.parseAsync(["node", "kicks", ...tokens], { from: "node" });
      } catch (error) {
        if (error instanceof CommanderError && error.code === "commander.helpDisplayed") {
          continue;
        }
        const message = error instanceof Error ? error.message : String(error);
        console.error(`kicks: ${message}`);
      }
    }
  } finally {
    rl.close();
  }
}

export function splitCommandLine(line: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let quote: "'" | "\"" | null = null;
  let escaped = false;

  for (const char of line) {
    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }

    if (char === "\\") {
      escaped = true;
      continue;
    }

    if (quote) {
      if (char === quote) {
        quote = null;
      } else {
        current += char;
      }
      continue;
    }

    if (char === "'" || char === "\"") {
      quote = char;
      continue;
    }

    if (/\s/.test(char)) {
      if (current) {
        tokens.push(current);
        current = "";
      }
      continue;
    }

    current += char;
  }

  if (escaped) {
    current += "\\";
  }
  if (quote) {
    throw new Error("Unclosed quote in command");
  }
  if (current) {
    tokens.push(current);
  }
  return tokens;
}

const directRunPath = process.argv[1] ? fileURLToPath(import.meta.url) === process.argv[1] : false;

if (directRunPath) {
  run().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`kicks: ${message}`);
    console.error(notice);
    process.exitCode = 1;
  });
}
