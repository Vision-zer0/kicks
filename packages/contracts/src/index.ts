import { z } from "zod";

export const AssetTypeSchema = z.enum(["stock", "etf"]);
export type AssetType = z.infer<typeof AssetTypeSchema>;

export const SymbolSearchRequestSchema = z.object({
  query: z.string().min(1),
  limit: z.number().int().positive().max(50).default(10)
});
export type SymbolSearchRequest = z.infer<typeof SymbolSearchRequestSchema>;

export const SymbolSearchResultSchema = z.object({
  symbol: z.string().min(1),
  name: z.string().min(1),
  assetType: AssetTypeSchema,
  exchange: z.string().min(1),
  sector: z.string().nullable(),
  currency: z.string().default("USD")
});
export type SymbolSearchResult = z.infer<typeof SymbolSearchResultSchema>;

export const MarketSnapshotSchema = z.object({
  symbol: z.string().min(1),
  name: z.string().min(1),
  assetType: AssetTypeSchema,
  sector: z.string().nullable(),
  price: z.number().positive(),
  previousClose: z.number().positive(),
  marketCap: z.number().nullable(),
  volume: z.number().nonnegative(),
  peRatio: z.number().positive().nullable(),
  fiftyTwoWeekHigh: z.number().positive(),
  fiftyTwoWeekLow: z.number().positive(),
  momentum30d: z.number(),
  volatility30d: z.number().nonnegative(),
  provider: z.string().min(1),
  asOf: z.string().min(1)
});
export type MarketSnapshot = z.infer<typeof MarketSnapshotSchema>;

export const MarketOverviewResponseSchema = z.object({
  asOf: z.string().min(1),
  provider: z.string().min(1),
  majorIndexes: z.array(MarketSnapshotSchema),
  sectorEtfs: z.array(MarketSnapshotSchema)
});
export type MarketOverviewResponse = z.infer<typeof MarketOverviewResponseSchema>;

export const DiscoveryCriteriaSchema = z.object({
  query: z.string().optional(),
  limit: z.number().int().positive().max(100).default(10),
  minPrice: z.number().positive().optional(),
  maxPrice: z.number().positive().optional(),
  sectors: z.array(z.string().min(1)).optional(),
  symbols: z.array(z.string().min(1)).optional(),
  includeEtfs: z.boolean().default(true),
  portfolioSymbols: z.array(z.string().min(1)).optional()
});
export type DiscoveryCriteria = z.infer<typeof DiscoveryCriteriaSchema>;

export const ScoreBreakdownSchema = z.object({
  momentum: z.number().min(0).max(100),
  volatility: z.number().min(0).max(100),
  liquidity: z.number().min(0).max(100),
  valuation: z.number().min(0).max(100),
  portfolioFit: z.number().min(0).max(100)
});
export type ScoreBreakdown = z.infer<typeof ScoreBreakdownSchema>;

export const DiscoveryResultSchema = z.object({
  symbol: z.string().min(1),
  name: z.string().min(1),
  assetType: AssetTypeSchema,
  sector: z.string().nullable(),
  price: z.number().positive(),
  score: z.number().min(0).max(100),
  scoreBreakdown: ScoreBreakdownSchema,
  rationale: z.array(z.string().min(1)),
  snapshot: MarketSnapshotSchema
});
export type DiscoveryResult = z.infer<typeof DiscoveryResultSchema>;

export const PortfolioPositionSchema = z.object({
  symbol: z.string().min(1),
  quantity: z.number().positive(),
  averageCost: z.number().nonnegative()
});
export type PortfolioPosition = z.infer<typeof PortfolioPositionSchema>;

export const PortfolioHoldingAnalysisSchema = z.object({
  symbol: z.string().min(1),
  name: z.string().min(1),
  sector: z.string().nullable(),
  quantity: z.number().positive(),
  averageCost: z.number().nonnegative(),
  lastPrice: z.number().positive(),
  marketValue: z.number().nonnegative(),
  costBasis: z.number().nonnegative(),
  unrealizedPnl: z.number(),
  unrealizedPnlPercent: z.number(),
  portfolioWeight: z.number().min(0).max(100)
});
export type PortfolioHoldingAnalysis = z.infer<typeof PortfolioHoldingAnalysisSchema>;

export const SectorAllocationSchema = z.object({
  sector: z.string().min(1),
  marketValue: z.number().nonnegative(),
  weight: z.number().min(0).max(100)
});
export type SectorAllocation = z.infer<typeof SectorAllocationSchema>;

export const PortfolioAnalysisSchema = z.object({
  portfolioName: z.string().min(1),
  asOf: z.string().min(1),
  totalMarketValue: z.number().nonnegative(),
  totalCostBasis: z.number().nonnegative(),
  unrealizedPnl: z.number(),
  unrealizedPnlPercent: z.number(),
  holdings: z.array(PortfolioHoldingAnalysisSchema),
  sectorAllocation: z.array(SectorAllocationSchema),
  riskNotes: z.array(z.string())
});
export type PortfolioAnalysis = z.infer<typeof PortfolioAnalysisSchema>;

export const DataRefreshResponseSchema = z.object({
  provider: z.string().min(1),
  asOf: z.string().min(1),
  snapshots: z.array(MarketSnapshotSchema)
});
export type DataRefreshResponse = z.infer<typeof DataRefreshResponseSchema>;

export const DoctorResponseSchema = z.object({
  status: z.literal("ok"),
  pythonVersion: z.string().min(1),
  pydanticVersion: z.string().min(1),
  provider: z.string().min(1),
  universe: z.string().min(1),
  symbols: z.number().int().nonnegative()
});
export type DoctorResponse = z.infer<typeof DoctorResponseSchema>;

export const EngineEnvelopeSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    data: z.unknown()
  }),
  z.object({
    ok: z.literal(false),
    error: z.object({
      type: z.string().min(1),
      message: z.string().min(1)
    })
  })
]);
export type EngineEnvelope = z.infer<typeof EngineEnvelopeSchema>;

