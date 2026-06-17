import { DoctorService } from "./doctorService.js";
import { PythonEngineClient } from "./engineClient.js";
import { MarketService } from "./marketService.js";
import { PortfolioService } from "./portfolioService.js";
import { getDatabasePath, getEnginePath, getPythonExecutable } from "./paths.js";
import { KicksStorage } from "./storage.js";

export type ServiceOptions = {
  dbPath?: string;
  pythonExecutable?: string;
  enginePath?: string;
};

export type KicksServices = {
  storage: KicksStorage;
  engine: PythonEngineClient;
  market: MarketService;
  portfolio: PortfolioService;
  doctor: DoctorService;
  close: () => void;
};

export function createServices(options: ServiceOptions = {}): KicksServices {
  const dbPath = getDatabasePath(options.dbPath);
  const pythonExecutable = getPythonExecutable(options.pythonExecutable);
  const enginePath = getEnginePath(options.enginePath);
  const storage = new KicksStorage(dbPath);
  const engine = new PythonEngineClient({ pythonExecutable, enginePath });
  const market = new MarketService(storage, engine);
  const portfolio = new PortfolioService(storage, engine);
  const doctor = new DoctorService(storage, engine, pythonExecutable);

  return {
    storage,
    engine,
    market,
    portfolio,
    doctor,
    close: () => storage.close()
  };
}

