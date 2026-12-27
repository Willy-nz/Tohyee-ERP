import { coreDatabaseName } from "@/lib/db/connection";
import { grantRuntimeAccess } from "@/lib/db/grants";
import { coreMigrations } from "@/lib/db/migrations/core";
import { applyMigrations, type MigrationRunResult } from "@/lib/db/migrations/runner";
import { tenantMigrations } from "@/lib/db/migrations/tenant";
import { connectAsAdmin } from "@/lib/db/pools";

export const LATEST_TENANT_VERSION = tenantMigrations[tenantMigrations.length - 1].version;

/** Brings the core database up to date. Throws (and stops startup) on failure. */
export async function migrateCoreDatabase(): Promise<MigrationRunResult> {
  const databaseName = coreDatabaseName();
  const client = await connectAsAdmin(databaseName);
  try {
    const result = await applyMigrations(client, coreMigrations, "tohyee:core-migrations");
    await grantRuntimeAccess(client, databaseName);
    return result;
  } finally {
    await client.end();
  }
}

/** Applies tenant migrations to one organisation database (no status bookkeeping). */
export async function applyTenantMigrations(databaseName: string): Promise<MigrationRunResult> {
  const client = await connectAsAdmin(databaseName);
  try {
    const result = await applyMigrations(client, tenantMigrations, "tohyee:tenant-migrations");
    await grantRuntimeAccess(client, databaseName);
    return result;
  } finally {
    await client.end();
  }
}
