/**
 * Opt-in Hikma-Ecuador PRAS setup. Not part of server start.
 *
 *   tsx scripts/seed-pras.ts departments --clinic <uuid> [--dry-run]
 *   tsx scripts/seed-pras.ts profile --clinic <uuid> --user <uuid> --profile enfermeria|medico|farmacia [--actor <uuid>] [--dry-run]
 *
 * `--actor` is the user id stored on the permission row. It defaults to
 * `--user`. Profiles replace every clinic permission flag and do not change
 * the account role.
 */

import { Kysely, PostgresDialect } from "kysely";
import { Pool } from "pg";
import { getDatabaseConfig } from "@hikmahealth/database/config";
import type { Database } from "../src/db/index";
import {
  PRAS_PERMISSION_KEYS,
  type PrasPermissionKey,
} from "../src/lib/pras/catalog";
import {
  applyPrasProfile,
  PrasSetupError,
  seedPrasDepartments,
  type ApplyPrasProfileResult,
  type PrasSeedResult,
} from "../src/lib/pras/seed";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type CliArgs = {
  clinic?: string;
  user?: string;
  profile?: string;
  actor?: string;
  dryRun: boolean;
};

function parseArgs(argv: readonly string[]): CliArgs {
  const args: CliArgs = { dryRun: false };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--dry-run") {
      args.dryRun = true;
      continue;
    }
    const value = argv[index + 1];
    if (token === "--clinic") args.clinic = value;
    else if (token === "--user") args.user = value;
    else if (token === "--profile") args.profile = value;
    else if (token === "--actor") args.actor = value;
    else throw new PrasSetupError(`Unknown argument ${token ?? ""}.`);

    if (!value || value.startsWith("--")) {
      throw new PrasSetupError(`${token} needs a value.`);
    }
    index += 1;
  }
  return args;
}

function requireUuid(value: string | undefined, flag: string): string {
  if (!value || !UUID_RE.test(value)) {
    throw new PrasSetupError(`${flag} must be a UUID.`);
  }
  return value;
}

function printDepartments(result: PrasSeedResult): void {
  const prefix = result.dryRun ? "dry-run" : "wrote";
  console.log(
    `${prefix} PRAS areas for clinic ${result.clinicId}: ${result.created.length} created, ${result.updated.length} updated, ${result.revived.length} restored`,
  );
  for (const row of result.created) console.log(`  create ${row.code} ${row.id}`);
  for (const row of result.updated) console.log(`  update ${row.code} ${row.id}`);
  for (const row of result.revived) console.log(`  restore ${row.code} ${row.id}`);
}

function printProfile(result: ApplyPrasProfileResult): void {
  const prefix = result.dryRun ? "dry-run" : result.created ? "created" : "updated";
  console.log(
    `${prefix} profile ${result.label} (${result.profileId}) for user ${result.userId} at clinic ${result.clinicId}`,
  );
  for (const key of PRAS_PERMISSION_KEYS) {
    console.log(`  ${key}: ${result.permissions[key as PrasPermissionKey]}`);
  }
}

async function main(): Promise<void> {
  const command = process.argv[2];
  const args = parseArgs(process.argv.slice(3));
  if (command !== "departments" && command !== "profile") {
    throw new PrasSetupError(
      "Usage: seed-pras.ts departments --clinic <uuid> [--dry-run]\n" +
        "       seed-pras.ts profile --clinic <uuid> --user <uuid> --profile <enfermeria|medico|farmacia> [--actor <uuid>] [--dry-run]",
    );
  }

  const clinicId = requireUuid(args.clinic, "--clinic");
  const db = new Kysely<Database>({
    dialect: new PostgresDialect({ pool: new Pool(getDatabaseConfig()) }),
  });

  try {
    if (command === "departments") {
      printDepartments(
        await seedPrasDepartments(db, clinicId, { dryRun: args.dryRun }),
      );
      return;
    }

    const userId = requireUuid(args.user, "--user");
    const actorId = args.actor ? requireUuid(args.actor, "--actor") : userId;
    if (!args.profile) {
      throw new PrasSetupError("--profile needs a value.");
    }
    printProfile(
      await applyPrasProfile(
        db,
        {
          userId,
          clinicId,
          profileId: args.profile,
          actorId,
        },
        { dryRun: args.dryRun },
      ),
    );
  } finally {
    await db.destroy();
  }
}

main().catch((error: unknown) => {
  if (error instanceof PrasSetupError) {
    console.error(error.message);
  } else {
    console.error(error);
  }
  process.exit(1);
});
