import { execFileSync } from "node:child_process";
import { satisfiesNodeVersion } from "../utils/version.js";
import { type PythonEngineClient } from "./engineClient.js";
import { type KicksStorage } from "./storage.js";

export type DoctorCheck = {
  name: string;
  ok: boolean;
  detail: string;
};

export type DoctorReport = {
  status: "ok" | "error";
  checks: DoctorCheck[];
};

export class DoctorService {
  constructor(
    private readonly storage: KicksStorage,
    private readonly engine: PythonEngineClient,
    private readonly pythonExecutable: string
  ) {}

  async run(): Promise<DoctorReport> {
    const checks: DoctorCheck[] = [];
    const nodeOk = satisfiesNodeVersion(process.versions.node, 24);
    checks.push({
      name: "node",
      ok: nodeOk,
      detail: `${process.version}${nodeOk ? "" : " (Node 24+ required)"}`
    });

    try {
      const sqliteVersion = this.storage.sqliteVersion();
      checks.push({ name: "sqlite", ok: true, detail: sqliteVersion });
    } catch (error) {
      checks.push({ name: "sqlite", ok: false, detail: error instanceof Error ? error.message : String(error) });
    }

    try {
      const version = execFileSync(this.pythonExecutable, ["--version"], {
        encoding: "utf8"
      }).trim();
      checks.push({ name: "python", ok: true, detail: version });
    } catch (error) {
      checks.push({ name: "python", ok: false, detail: error instanceof Error ? error.message : String(error) });
    }

    try {
      const doctor = await this.engine.doctor();
      checks.push({
        name: "provider",
        ok: true,
        detail: `${doctor.provider}, ${doctor.universe}, ${doctor.symbols} symbols`
      });
      checks.push({
        name: "pydantic",
        ok: true,
        detail: doctor.pydanticVersion
      });
    } catch (error) {
      checks.push({ name: "provider", ok: false, detail: error instanceof Error ? error.message : String(error) });
    }

    return {
      status: checks.every((check) => check.ok) ? "ok" : "error",
      checks
    };
  }
}

