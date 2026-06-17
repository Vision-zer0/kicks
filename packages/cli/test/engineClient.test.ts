import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { SymbolSearchResultSchema } from "@kicks/contracts";
import { PythonEngineClient } from "../src/services/engineClient.js";

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(packageDir, "../..");

describe("PythonEngineClient", () => {
  it("calls the fixture-backed engine through JSON stdio", async () => {
    process.env.KICKS_MARKET_PROVIDER = "fixture";
    const client = new PythonEngineClient({
      pythonExecutable: resolvePython(),
      enginePath: path.join(repoRoot, "engine/kicks_engine/main.py")
    });

    const results = await client.call("symbol_search", { query: "apple", limit: 5 }, z.array(SymbolSearchResultSchema));
    expect(results[0]?.symbol).toBe("AAPL");
  });
});

function resolvePython(): string {
  const candidates = [
    process.env.KICKS_PYTHON,
    path.join(os.homedir(), ".cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3"),
    path.join(repoRoot, ".venv/bin/python"),
    "python3"
  ].filter((candidate): candidate is string => Boolean(candidate));

  return candidates.find((candidate) => candidate === "python3" || existsSync(candidate)) ?? "python3";
}
