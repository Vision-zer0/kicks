import { describe, expect, it } from "vitest";
import {
  DiscoveryCriteriaSchema,
  MarketSnapshotSchema,
  PortfolioPositionSchema,
  SymbolSearchRequestSchema
} from "../src/index.js";

describe("contract schemas", () => {
  it("defaults symbol search limit", () => {
    expect(SymbolSearchRequestSchema.parse({ query: "apple" })).toEqual({
      query: "apple",
      limit: 10
    });
  });

  it("validates market snapshots", () => {
    const snapshot = MarketSnapshotSchema.parse({
      symbol: "AAPL",
      name: "Apple Inc.",
      assetType: "stock",
      sector: "Technology",
      price: 214.4,
      previousClose: 211.2,
      marketCap: 3280000000000,
      volume: 54200000,
      peRatio: 32.4,
      fiftyTwoWeekHigh: 237.2,
      fiftyTwoWeekLow: 164.1,
      momentum30d: 7.2,
      volatility30d: 18.4,
      provider: "free-fixture",
      asOf: "2026-06-17T00:00:00Z"
    });

    expect(snapshot.symbol).toBe("AAPL");
  });

  it("keeps discovery criteria bounded", () => {
    expect(() => DiscoveryCriteriaSchema.parse({ limit: 101 })).toThrow();
  });

  it("requires positive position quantities", () => {
    expect(() => PortfolioPositionSchema.parse({
      symbol: "MSFT",
      quantity: 0,
      averageCost: 300
    })).toThrow();
  });
});

