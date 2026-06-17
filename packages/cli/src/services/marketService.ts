import {
  DiscoveryCriteriaSchema,
  SymbolSearchRequestSchema,
  type DataRefreshResponse,
  type DiscoveryCriteria,
  type DiscoveryResult,
  type MarketOverviewResponse,
  type SymbolSearchRequest,
  type SymbolSearchResult
} from "@kicks/contracts";
import { type PythonEngineClient } from "./engineClient.js";
import { type KicksStorage } from "./storage.js";

export class MarketService {
  constructor(
    private readonly storage: KicksStorage,
    private readonly engine: PythonEngineClient
  ) {}

  search(request: SymbolSearchRequest): Promise<SymbolSearchResult[]> {
    return this.engine.search(SymbolSearchRequestSchema.parse(request));
  }

  overview(): Promise<MarketOverviewResponse> {
    return this.engine.overview();
  }

  discover(criteria: DiscoveryCriteria): Promise<DiscoveryResult[]> {
    return this.engine.discover(DiscoveryCriteriaSchema.parse(criteria));
  }

  async refresh(): Promise<DataRefreshResponse> {
    const response = await this.engine.refresh();
    this.storage.upsertMarketSnapshots(response.snapshots);
    return response;
  }
}

