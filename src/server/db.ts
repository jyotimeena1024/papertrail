import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { getDatabaseUrl } from "@/db-url";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  papertrailClients?: Map<string, PrismaClient>;
};

const clients =
  globalForPrisma.papertrailClients ?? new Map<string, PrismaClient>();
globalForPrisma.papertrailClients = clients;

export function getDb(): PrismaClient {
  const url = getDatabaseUrl();
  let client = clients.get(url);
  if (!client) {
    const adapter = new PrismaBetterSqlite3({ url });
    client = new PrismaClient({ adapter });
    clients.set(url, client);
  }
  return client;
}

export async function disconnectAllDbs(): Promise<void> {
  for (const client of clients.values()) {
    await client.$disconnect();
  }
  clients.clear();
}
