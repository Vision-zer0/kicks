export function satisfiesNodeVersion(version: string, minimumMajor: number): boolean {
  const major = Number(version.split(".")[0]);
  return Number.isFinite(major) && major >= minimumMajor;
}

