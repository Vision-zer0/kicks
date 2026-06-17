import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { KicksStorage } from "../src/services/storage.js";

const tempDirs: string[] = [];

describe("KicksStorage", () => {
  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("persists watchlists and portfolio positions", () => {
    const storage = createStorage();

    storage.createWatchlist("core");
    storage.addWatchlistSymbol("core", "aapl");
    storage.addWatchlistSymbol("core", "MSFT");

    expect(storage.getWatchlist("core")?.symbols).toEqual(["AAPL", "MSFT"]);

    storage.createPortfolio("long-term");
    storage.addPortfolioPosition("long-term", {
      symbol: "nvda",
      quantity: 3,
      averageCost: 900
    });

    expect(storage.getPortfolio("long-term")?.positions).toEqual([
      { symbol: "NVDA", quantity: 3, averageCost: 900 }
    ]);

    storage.close();
  });

  it("caches refreshed market snapshots", () => {
    const storage = createStorage();

    storage.upsertMarketSnapshots([
      {
        symbol: "SPY",
        name: "SPDR S&P 500 ETF Trust",
        assetType: "etf",
        sector: "Broad Market",
        price: 617.2,
        previousClose: 615,
        marketCap: null,
        volume: 64200000,
        peRatio: null,
        fiftyTwoWeekHigh: 620,
        fiftyTwoWeekLow: 492,
        momentum30d: 3.4,
        volatility30d: 12.2,
        provider: "free-fixture",
        asOf: "2026-06-17T00:00:00Z"
      }
    ]);

    expect(storage.countMarketSnapshots()).toBe(1);
    storage.close();
  });
});

function createStorage(): KicksStorage {
  const dir = mkdtempSync(path.join(os.tmpdir(), "kicks-storage-"));
  tempDirs.push(dir);
  return new KicksStorage(path.join(dir, "kicks.sqlite"));
}

