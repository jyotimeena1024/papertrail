export const DEFAULT_DATABASE_URL = "file:./dev.db";

export function getDatabaseUrl(): string {
  return process.env.DATABASE_URL?.trim() || DEFAULT_DATABASE_URL;
}
