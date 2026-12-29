import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Stops `next dev` from editing AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  serverExternalPackages: ["better-sqlite3", "@prisma/adapter-better-sqlite3"],
};

export default nextConfig;
