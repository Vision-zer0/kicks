import { spawn } from "node:child_process";
import path from "node:path";
import { z } from "zod";
import {
  DataRefreshResponseSchema,
  DiscoveryResultSchema,
  DoctorResponseSchema,
  EngineEnvelopeSchema,
  MarketOverviewResponseSchema,
  PortfolioAnalysisSchema,
  SymbolSearchResultSchema,
  type DataRefreshResponse,
  type DiscoveryCriteria,
  type DiscoveryResult,
  type DoctorResponse,
  type MarketOverviewResponse,
  type PortfolioAnalysis,
  type PortfolioPosition,
  type SymbolSearchRequest,
  type SymbolSearchResult
} from "@kicks/contracts";

export type EngineClientOptions = {
  pythonExecutable: string;
  enginePath: string;
  timeoutMs?: number;
};

export class PythonEngineClient {
  private readonly timeoutMs: number;

  constructor(private readonly options: EngineClientOptions) {
    this.timeoutMs = options.timeoutMs ?? 15000;
  }

  search(request: SymbolSearchRequest): Promise<SymbolSearchResult[]> {
    return this.call("symbol_search", request, z.array(SymbolSearchResultSchema));
  }

  overview(): Promise<MarketOverviewResponse> {
    return this.call("market_overview", {}, MarketOverviewResponseSchema);
  }

  discover(criteria: DiscoveryCriteria): Promise<DiscoveryResult[]> {
    return this.call("discover", criteria, z.array(DiscoveryResultSchema));
  }

  refresh(): Promise<DataRefreshResponse> {
    return this.call("data_refresh", {}, DataRefreshResponseSchema);
  }

  analyzePortfolio(portfolioName: string, positions: PortfolioPosition[]): Promise<PortfolioAnalysis> {
    return this.call("portfolio_analyze", { portfolioName, positions }, PortfolioAnalysisSchema);
  }

  doctor(): Promise<DoctorResponse> {
    return this.call("doctor", {}, DoctorResponseSchema);
  }

  async call<T>(action: string, payload: unknown, schema: z.ZodType<T>): Promise<T> {
    const input = JSON.stringify({ action, payload });

    return await new Promise<T>((resolve, reject) => {
      const child = spawn(this.options.pythonExecutable, [this.options.enginePath], {
        stdio: ["pipe", "pipe", "pipe"],
        env: {
          ...process.env,
          PYTHONPATH: [
            path.dirname(path.dirname(this.options.enginePath)),
            process.env.PYTHONPATH
          ].filter(Boolean).join(path.delimiter)
        }
      });

      let stdout = "";
      let stderr = "";
      let settled = false;

      const timeout = setTimeout(() => {
        settled = true;
        child.kill("SIGTERM");
        reject(new Error(`Python engine timed out after ${this.timeoutMs}ms`));
      }, this.timeoutMs);

      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (chunk: string) => {
        stdout += chunk;
      });
      child.stderr.on("data", (chunk: string) => {
        stderr += chunk;
      });

      child.on("error", (error) => {
        clearTimeout(timeout);
        if (!settled) {
          settled = true;
          reject(error);
        }
      });

      child.on("close", (code) => {
        clearTimeout(timeout);
        if (settled) {
          return;
        }
        settled = true;

        let parsed: unknown;
        try {
          parsed = JSON.parse(stdout);
        } catch {
          reject(new Error(`Python engine returned invalid JSON. Exit ${code ?? "unknown"}. ${stderr}`.trim()));
          return;
        }

        const envelope = EngineEnvelopeSchema.parse(parsed);
        if (!envelope.ok) {
          reject(new Error(`${envelope.error.type}: ${envelope.error.message}`));
          return;
        }

        try {
          resolve(schema.parse(envelope.data));
        } catch (error) {
          reject(error);
        }
      });

      child.stdin.end(input);
    });
  }
}

