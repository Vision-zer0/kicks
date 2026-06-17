import {
  type DataRefreshResponse,
  type DiscoveryResult,
  type MarketOverviewResponse,
  type PortfolioAnalysis,
  type SymbolSearchResult
} from "@kicks/contracts";
import { type DoctorReport } from "../services/doctorService.js";
import { type PortfolioRecord, type WatchlistRecord } from "../services/storage.js";

export const notice = "Informational only. Not investment advice.";

type Column<T> = {
  header: string;
  value: (row: T) => string | number | null | undefined;
};

export function formatSearchResults(results: SymbolSearchResult[]): string {
  return [formatTable(results, [
    { header: "Symbol", value: (row) => row.symbol },
    { header: "Name", value: (row) => row.name },
    { header: "Type", value: (row) => row.assetType },
    { header: "Exchange", value: (row) => row.exchange },
    { header: "Sector", value: (row) => row.sector ?? "-" }
  ]), notice].join("\n\n");
}

export function formatMarketOverview(overview: MarketOverviewResponse): string {
  return [
    `Provider: ${overview.provider}`,
    `As of: ${overview.asOf}`,
    "",
    "Major indexes",
    formatSnapshotTable(overview.majorIndexes),
    "",
    "Sector ETFs",
    formatSnapshotTable(overview.sectorEtfs),
    "",
    notice
  ].join("\n");
}

export function formatDiscovery(results: DiscoveryResult[]): string {
  const table = formatTable(results, [
    { header: "Symbol", value: (row) => row.symbol },
    { header: "Name", value: (row) => row.name },
    { header: "Type", value: (row) => row.assetType },
    { header: "Sector", value: (row) => row.sector ?? "-" },
    { header: "Price", value: (row) => dollars(row.price) },
    { header: "Score", value: (row) => row.score.toFixed(1) },
    { header: "Why", value: (row) => row.rationale.join("; ") }
  ]);

  return [table, notice].join("\n\n");
}

export function formatWatchlists(watchlists: WatchlistRecord[] | null): string {
  const records = watchlists ?? [];
  return formatTable(records, [
    { header: "Name", value: (row) => row.name },
    { header: "Symbols", value: (row) => row.symbols.length ? row.symbols.join(", ") : "-" },
    { header: "Created", value: (row) => row.createdAt }
  ]);
}

export function formatPortfolios(portfolios: PortfolioRecord[] | null): string {
  const records = portfolios ?? [];
  return formatTable(records, [
    { header: "Name", value: (row) => row.name },
    { header: "Currency", value: (row) => row.baseCurrency },
    { header: "Positions", value: (row) => row.positions.map((position) => `${position.symbol}:${position.quantity}`).join(", ") || "-" },
    { header: "Created", value: (row) => row.createdAt }
  ]);
}

export function formatPortfolioAnalysis(analysis: PortfolioAnalysis): string {
  const holdings = formatTable(analysis.holdings, [
    { header: "Symbol", value: (row) => row.symbol },
    { header: "Qty", value: (row) => row.quantity },
    { header: "Price", value: (row) => dollars(row.lastPrice) },
    { header: "Value", value: (row) => dollars(row.marketValue) },
    { header: "P/L", value: (row) => dollars(row.unrealizedPnl) },
    { header: "Weight", value: (row) => `${row.portfolioWeight.toFixed(1)}%` }
  ]);
  const allocation = formatTable(analysis.sectorAllocation, [
    { header: "Sector", value: (row) => row.sector },
    { header: "Value", value: (row) => dollars(row.marketValue) },
    { header: "Weight", value: (row) => `${row.weight.toFixed(1)}%` }
  ]);

  return [
    `Portfolio: ${analysis.portfolioName}`,
    `As of: ${analysis.asOf}`,
    `Market value: ${dollars(analysis.totalMarketValue)}`,
    `Cost basis: ${dollars(analysis.totalCostBasis)}`,
    `Unrealized P/L: ${dollars(analysis.unrealizedPnl)} (${analysis.unrealizedPnlPercent.toFixed(1)}%)`,
    "",
    "Holdings",
    holdings,
    "",
    "Sector allocation",
    allocation,
    "",
    "Risk notes",
    analysis.riskNotes.length ? analysis.riskNotes.map((note) => `- ${note}`).join("\n") : "- No major concentration notes.",
    "",
    notice
  ].join("\n");
}

export function formatDataRefresh(response: DataRefreshResponse): string {
  return [
    `Refreshed ${response.snapshots.length} snapshots from ${response.provider}.`,
    `As of: ${response.asOf}`,
    notice
  ].join("\n");
}

export function formatDoctor(report: DoctorReport): string {
  const table = formatTable(report.checks, [
    { header: "Check", value: (row) => row.name },
    { header: "Status", value: (row) => row.ok ? "ok" : "error" },
    { header: "Detail", value: (row) => row.detail }
  ]);

  return [`Status: ${report.status}`, table].join("\n\n");
}

function formatSnapshotTable(rows: MarketOverviewResponse["majorIndexes"]): string {
  return formatTable(rows, [
    { header: "Symbol", value: (row) => row.symbol },
    { header: "Name", value: (row) => row.name },
    { header: "Price", value: (row) => dollars(row.price) },
    { header: "1D", value: (row) => `${(((row.price - row.previousClose) / row.previousClose) * 100).toFixed(2)}%` },
    { header: "30D Mom.", value: (row) => `${row.momentum30d.toFixed(1)}%` },
    { header: "Vol.", value: (row) => `${row.volatility30d.toFixed(1)}%` }
  ]);
}

function formatTable<T>(rows: T[], columns: Column<T>[]): string {
  if (!rows.length) {
    return "No records.";
  }

  const rendered = rows.map((row) => columns.map((column) => stringify(column.value(row))));
  const widths = columns.map((column, index) => Math.max(
    column.header.length,
    ...rendered.map((row) => row[index]?.length ?? 0)
  ));
  const header = columns.map((column, index) => column.header.padEnd(widths[index] ?? column.header.length)).join("  ");
  const divider = widths.map((width) => "-".repeat(width)).join("  ");
  const body = rendered
    .map((row) => row.map((value, index) => value.padEnd(widths[index] ?? value.length)).join("  "))
    .join("\n");

  return [header, divider, body].join("\n");
}

function stringify(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") {
    return "-";
  }
  return String(value);
}

function dollars(value: number): string {
  return `$${value.toFixed(2)}`;
}

