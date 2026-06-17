import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(moduleDir, "../../../../");

export function getKicksHome(): string {
  return process.env.KICKS_HOME ?? path.join(os.homedir(), ".kicks");
}

export function getDatabasePath(override?: string): string {
  return override ?? process.env.KICKS_DB_PATH ?? path.join(getKicksHome(), "kicks.sqlite");
}

export function getPythonExecutable(override?: string): string {
  const candidates = [
    override,
    process.env.KICKS_PYTHON,
    path.join(repoRoot, ".venv/bin/python"),
    "python3"
  ].filter((candidate): candidate is string => Boolean(candidate));

  return candidates.find((candidate) => candidate === "python3" || existsSync(candidate)) ?? "python3";
}

export function getEnginePath(override?: string): string {
  const candidates = [
    override,
    process.env.KICKS_ENGINE_PATH,
    path.resolve(process.cwd(), "engine/kicks_engine/main.py"),
    path.join(repoRoot, "engine/kicks_engine/main.py")
  ].filter((candidate): candidate is string => Boolean(candidate));

  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) {
    throw new Error("Unable to locate Python engine. Set KICKS_ENGINE_PATH.");
  }

  return found;
}
