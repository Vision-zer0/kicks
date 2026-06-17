import { describe, expect, it } from "vitest";
import { splitCommandLine } from "../src/cli.js";

describe("interactive shell command parsing", () => {
  it("splits words and keeps quoted values together", () => {
    expect(splitCommandLine("discover --sectors \"Consumer Discretionary\" --limit 3")).toEqual([
      "discover",
      "--sectors",
      "Consumer Discretionary",
      "--limit",
      "3"
    ]);
  });

  it("throws on unclosed quotes", () => {
    expect(() => splitCommandLine("search \"apple")).toThrow("Unclosed quote");
  });
});
