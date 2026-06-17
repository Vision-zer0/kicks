import { type PortfolioAnalysis } from "@kicks/contracts";
import { type PythonEngineClient } from "./engineClient.js";
import { type KicksStorage } from "./storage.js";

export class PortfolioService {
  constructor(
    private readonly storage: KicksStorage,
    private readonly engine: PythonEngineClient
  ) {}

  async analyze(name: string): Promise<PortfolioAnalysis> {
    const portfolio = this.storage.getPortfolio(name);
    if (!portfolio) {
      throw new Error(`Portfolio not found: ${name}`);
    }
    if (portfolio.positions.length === 0) {
      throw new Error(`Portfolio has no positions: ${name}`);
    }

    return await this.engine.analyzePortfolio(portfolio.name, portfolio.positions);
  }
}

