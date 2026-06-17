import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { MarketSnapshotSchema, PortfolioPositionSchema, type MarketSnapshot, type PortfolioPosition } from "@kicks/contracts";

export type WatchlistRecord = {
  id: number;
  name: string;
  symbols: string[];
  createdAt: string;
};

export type PortfolioRecord = {
  id: number;
  name: string;
  baseCurrency: string;
  positions: PortfolioPosition[];
  createdAt: string;
};

type WatchlistRow = {
  id: number;
  name: string;
  created_at: string;
};

type WatchlistSymbolRow = {
  watchlist_id: number;
  symbol: string;
};

type PortfolioRow = {
  id: number;
  name: string;
  base_currency: string;
  created_at: string;
};

type PortfolioPositionRow = {
  portfolio_id: number;
  symbol: string;
  quantity: number;
  average_cost: number;
};

export class KicksStorage {
  private readonly db: DatabaseSync;

  constructor(readonly dbPath: string) {
    mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.initialize();
  }

  close(): void {
    this.db.close();
  }

  sqliteVersion(): string {
    const row = this.db.prepare("select sqlite_version() as version").get() as { version: string };
    return row.version;
  }

  createWatchlist(name: string): WatchlistRecord {
    const normalized = normalizeName(name);
    this.db.prepare("insert or ignore into watchlists (name, created_at) values (?, ?)").run(normalized, now());
    const watchlist = this.getWatchlist(normalized);
    if (!watchlist) {
      throw new Error(`Unable to create watchlist: ${normalized}`);
    }
    return watchlist;
  }

  getWatchlist(name: string): WatchlistRecord | null {
    const normalized = normalizeName(name);
    const row = this.db.prepare("select id, name, created_at from watchlists where name = ?").get(normalized) as WatchlistRow | undefined;
    if (!row) {
      return null;
    }

    const symbols = this.db
      .prepare("select symbol from watchlist_symbols where watchlist_id = ? order by symbol")
      .all(row.id) as Array<{ symbol: string }>;

    return {
      id: row.id,
      name: row.name,
      symbols: symbols.map((symbolRow) => symbolRow.symbol),
      createdAt: row.created_at
    };
  }

  listWatchlists(): WatchlistRecord[] {
    const rows = this.db.prepare("select id, name, created_at from watchlists order by name").all() as WatchlistRow[];
    const symbolRows = this.db.prepare("select watchlist_id, symbol from watchlist_symbols order by symbol").all() as WatchlistSymbolRow[];
    const symbolsByWatchlist = new Map<number, string[]>();
    for (const row of symbolRows) {
      const symbols = symbolsByWatchlist.get(row.watchlist_id) ?? [];
      symbols.push(row.symbol);
      symbolsByWatchlist.set(row.watchlist_id, symbols);
    }

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      symbols: symbolsByWatchlist.get(row.id) ?? [],
      createdAt: row.created_at
    }));
  }

  addWatchlistSymbol(name: string, symbol: string): void {
    const watchlist = this.getWatchlist(name);
    if (!watchlist) {
      throw new Error(`Watchlist not found: ${name}`);
    }

    this.db
      .prepare("insert or ignore into watchlist_symbols (watchlist_id, symbol, added_at) values (?, ?, ?)")
      .run(watchlist.id, normalizeSymbol(symbol), now());
  }

  removeWatchlistSymbol(name: string, symbol: string): void {
    const watchlist = this.getWatchlist(name);
    if (!watchlist) {
      throw new Error(`Watchlist not found: ${name}`);
    }

    this.db
      .prepare("delete from watchlist_symbols where watchlist_id = ? and symbol = ?")
      .run(watchlist.id, normalizeSymbol(symbol));
  }

  createPortfolio(name: string, baseCurrency = "USD"): PortfolioRecord {
    const normalized = normalizeName(name);
    this.db
      .prepare("insert or ignore into portfolios (name, base_currency, created_at) values (?, ?, ?)")
      .run(normalized, baseCurrency, now());
    const portfolio = this.getPortfolio(normalized);
    if (!portfolio) {
      throw new Error(`Unable to create portfolio: ${normalized}`);
    }
    return portfolio;
  }

  getPortfolio(name: string): PortfolioRecord | null {
    const normalized = normalizeName(name);
    const row = this.db
      .prepare("select id, name, base_currency, created_at from portfolios where name = ?")
      .get(normalized) as PortfolioRow | undefined;
    if (!row) {
      return null;
    }

    return this.hydratePortfolio(row);
  }

  listPortfolios(): PortfolioRecord[] {
    const rows = this.db.prepare("select id, name, base_currency, created_at from portfolios order by name").all() as PortfolioRow[];
    return rows.map((row) => this.hydratePortfolio(row));
  }

  addPortfolioPosition(name: string, position: PortfolioPosition): void {
    const portfolio = this.getPortfolio(name);
    if (!portfolio) {
      throw new Error(`Portfolio not found: ${name}`);
    }

    const parsed = PortfolioPositionSchema.parse({
      ...position,
      symbol: normalizeSymbol(position.symbol)
    });
    this.db
      .prepare(`
        insert into portfolio_positions (portfolio_id, symbol, quantity, average_cost, updated_at)
        values (?, ?, ?, ?, ?)
        on conflict(portfolio_id, symbol) do update set
          quantity = excluded.quantity,
          average_cost = excluded.average_cost,
          updated_at = excluded.updated_at
      `)
      .run(portfolio.id, parsed.symbol, parsed.quantity, parsed.averageCost, now());
  }

  upsertMarketSnapshots(snapshots: MarketSnapshot[]): void {
    const insert = this.db.prepare(`
      insert into market_snapshots (
        symbol, name, asset_type, sector, price, previous_close, market_cap, volume,
        pe_ratio, fifty_two_week_high, fifty_two_week_low, momentum_30d, volatility_30d,
        provider, as_of, raw_json
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      on conflict(symbol) do update set
        name = excluded.name,
        asset_type = excluded.asset_type,
        sector = excluded.sector,
        price = excluded.price,
        previous_close = excluded.previous_close,
        market_cap = excluded.market_cap,
        volume = excluded.volume,
        pe_ratio = excluded.pe_ratio,
        fifty_two_week_high = excluded.fifty_two_week_high,
        fifty_two_week_low = excluded.fifty_two_week_low,
        momentum_30d = excluded.momentum_30d,
        volatility_30d = excluded.volatility_30d,
        provider = excluded.provider,
        as_of = excluded.as_of,
        raw_json = excluded.raw_json
    `);

    this.db.exec("begin");
    try {
      for (const snapshot of snapshots.map((entry) => MarketSnapshotSchema.parse(entry))) {
        insert.run(
          snapshot.symbol,
          snapshot.name,
          snapshot.assetType,
          snapshot.sector,
          snapshot.price,
          snapshot.previousClose,
          snapshot.marketCap,
          snapshot.volume,
          snapshot.peRatio,
          snapshot.fiftyTwoWeekHigh,
          snapshot.fiftyTwoWeekLow,
          snapshot.momentum30d,
          snapshot.volatility30d,
          snapshot.provider,
          snapshot.asOf,
          JSON.stringify(snapshot)
        );
      }
      this.db.exec("commit");
    } catch (error) {
      this.db.exec("rollback");
      throw error;
    }
  }

  countMarketSnapshots(): number {
    const row = this.db.prepare("select count(*) as count from market_snapshots").get() as { count: number };
    return row.count;
  }

  private hydratePortfolio(row: PortfolioRow): PortfolioRecord {
    const positionRows = this.db
      .prepare("select portfolio_id, symbol, quantity, average_cost from portfolio_positions where portfolio_id = ? order by symbol")
      .all(row.id) as PortfolioPositionRow[];

    return {
      id: row.id,
      name: row.name,
      baseCurrency: row.base_currency,
      positions: positionRows.map((position) => ({
        symbol: position.symbol,
        quantity: position.quantity,
        averageCost: position.average_cost
      })),
      createdAt: row.created_at
    };
  }

  private initialize(): void {
    this.db.exec(`
      pragma busy_timeout = 5000;
      pragma journal_mode = wal;
      pragma foreign_keys = on;

      create table if not exists migrations (
        id text primary key,
        applied_at text not null
      );

      create table if not exists watchlists (
        id integer primary key autoincrement,
        name text not null unique,
        created_at text not null
      );

      create table if not exists watchlist_symbols (
        watchlist_id integer not null references watchlists(id) on delete cascade,
        symbol text not null,
        added_at text not null,
        primary key (watchlist_id, symbol)
      );

      create table if not exists portfolios (
        id integer primary key autoincrement,
        name text not null unique,
        base_currency text not null default 'USD',
        created_at text not null
      );

      create table if not exists portfolio_positions (
        portfolio_id integer not null references portfolios(id) on delete cascade,
        symbol text not null,
        quantity real not null,
        average_cost real not null,
        updated_at text not null,
        primary key (portfolio_id, symbol)
      );

      create table if not exists market_snapshots (
        symbol text primary key,
        name text not null,
        asset_type text not null,
        sector text,
        price real not null,
        previous_close real not null,
        market_cap real,
        volume real not null,
        pe_ratio real,
        fifty_two_week_high real not null,
        fifty_two_week_low real not null,
        momentum_30d real not null,
        volatility_30d real not null,
        provider text not null,
        as_of text not null,
        raw_json text not null
      );

      insert or ignore into migrations (id, applied_at) values ('0001_initial', datetime('now'));
    `);
  }
}

function normalizeName(name: string): string {
  const normalized = name.trim();
  if (!normalized) {
    throw new Error("Name cannot be empty");
  }
  return normalized;
}

function normalizeSymbol(symbol: string): string {
  const normalized = symbol.trim().toUpperCase();
  if (!normalized) {
    throw new Error("Symbol cannot be empty");
  }
  return normalized;
}

function now(): string {
  return new Date().toISOString();
}
