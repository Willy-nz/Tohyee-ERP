import { applyTenantMigrations, migrateCoreDatabase } from "@/lib/db/migrations";
import type { MigrationRunResult } from "@/lib/db/migrations/runner";
import { coreQuery } from "@/lib/db/transactions";
import { startPayrollAccess } from "@/lib/organisations/payroll-access";

export type OrganisationMigrationResult = {
  organisationId: string;
  ok: boolean;
  applied: string[];
  error?: string;
};

/**
 * Migrates one organisation and records the outcome in the core registry. An
 * organisation whose migration fails is marked "failed" and blocked from use
 * until it succeeds; other organisations carry on.
 */
export async function migrateOrganisation(organisation: {
  id: string;
  database_name: string;
}): Promise<OrganisationMigrationResult> {
  try {
    const result = await applyTenantMigrations(organisation.database_name);
    // The first owner starts with payroll access, once (example PE9). A
    // failure here doesn't fail the organisation: it's retried on the next
    // migrate, since payroll_access_started_at is only set when it works.
    try {
      await startPayrollAccess({ id: organisation.id, databaseName: organisation.database_name });
    } catch (error) {
      console.error(`Couldn't start payroll access for organisation ${organisation.id}:`, error);
    }
    await coreQuery(
      `update organisations
          set migration_status = 'current', migration_error = null,
              schema_version = $2, updated_at = now()
        where id = $1`,
      [organisation.id, result.version],
    );
    return { organisationId: organisation.id, ok: true, applied: result.applied };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await coreQuery(
      `update organisations
          set migration_status = 'failed', migration_error = $2, updated_at = now()
        where id = $1`,
      [organisation.id, message.slice(0, 2000)],
    ).catch(() => undefined);
    return { organisationId: organisation.id, ok: false, applied: [], error: message };
  }
}

export async function migrateAllOrganisations(): Promise<OrganisationMigrationResult[]> {
  const organisations = await coreQuery<{ id: string; database_name: string }>(
    `select id, database_name from organisations
      where provisioning_status = 'ready'
      order by id`,
  );
  const results: OrganisationMigrationResult[] = [];
  for (const organisation of organisations.rows) {
    results.push(await migrateOrganisation(organisation));
  }
  return results;
}

/** Core first (fatal on failure), then every organisation (failures isolated). */
export async function migrateEverything(): Promise<{
  core: MigrationRunResult;
  organisations: OrganisationMigrationResult[];
}> {
  const core = await migrateCoreDatabase();
  const organisations = await migrateAllOrganisations();
  return { core, organisations };
}
