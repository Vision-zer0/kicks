import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(packageDir, "../..");
const enginePath = path.join(repoRoot, "engine/kicks_engine/main.py");
const pythonExecutable = resolvePython();
const tempDirs: string[] = [];

describe("kicks CLI smoke flow", () => {
  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("creates local state and runs discovery plus portfolio analysis", () => {
    const home = mkdtempSync(path.join(os.tmpdir(), "kicks-cli-"));
    tempDirs.push(home);

    expect(run(["watchlist", "create", "core"], home).status).toBe(0);
    expect(run(["watchlist", "add", "core", "AAPL", "MSFT", "NVDA"], home).status).toBe(0);
    expect(run(["portfolio", "create", "long-term"], home).status).toBe(0);
    expect(run(["portfolio", "add", "long-term", "AAPL", "--quantity", "5", "--average-cost", "150"], home).status).toBe(0);
    expect(run(["data", "refresh"], home).status).toBe(0);

    const discovery = run(["discover", "--limit", "3"], home);
    expect(discovery.status).toBe(0);
    expect(JSON.parse(discovery.stdout)).toHaveLength(3);

    const analysis = run(["portfolio", "analyze", "long-term"], home);
    expect(analysis.status).toBe(0);
    expect(JSON.parse(analysis.stdout).portfolioName).toBe("long-term");
  });
});

function run(args: string[], kicksHome: string): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(process.execPath, ["--import", "tsx", "src/cli.ts", "--json", ...args], {
    cwd: packageDir,
    env: {
      ...process.env,
      KICKS_HOME: kicksHome,
      KICKS_ENGINE_PATH: enginePath,
      KICKS_PYTHON: pythonExecutable,
      KICKS_MARKET_PROVIDER: "fixture"
    },
    encoding: "utf8"
  });

  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr
  };
}

function resolvePython(): string {
  const candidates = [
    process.env.KICKS_PYTHON,
    path.join(os.homedir(), ".cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3"),
    path.join(repoRoot, ".venv/bin/python"),
    "python3"
  ].filter((candidate): candidate is string => Boolean(candidate));

  return candidates.find((candidate) => candidate === "python3" || existsSync(candidate)) ?? "python3";
}
