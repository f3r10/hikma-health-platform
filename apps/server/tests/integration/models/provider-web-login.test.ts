import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { v1 as uuidV1 } from "uuid";
import bcrypt from "bcrypt";
import { testDb } from "../setup";
import {
  canAccessWebPath,
  PROVIDER_LANDING_PATH,
  webLandingPath,
} from "@/lib/auth/web-access";

vi.mock("@/db", () => ({ default: testDb }));

import User from "@/models/user";
import Token from "@/models/token";
import { Option } from "effect";

const PASSWORD = "synthetic-test-password";
const clinicId = uuidV1();
const users = {
  provider: { id: uuidV1(), email: `provider-${clinicId}@example.com` },
  admin: { id: uuidV1(), email: `admin-${clinicId}@example.com` },
  superAdmin: { id: uuidV1(), email: `super-${clinicId}@example.com` },
  registrar: { id: uuidV1(), email: `registrar-${clinicId}@example.com` },
};

async function insertUser(
  id: string,
  email: string,
  role: User.RoleT,
): Promise<void> {
  await testDb
    .insertInto("users")
    .values({
      id,
      name: `Synthetic ${role}`,
      role,
      email,
      hashed_password: bcrypt.hashSync(PASSWORD, 4),
      instance_url: null,
      clinic_id: clinicId,
      is_deleted: false,
    })
    .execute();
}

beforeAll(async () => {
  await testDb
    .insertInto("clinics")
    .values({
      id: clinicId,
      name: "Synthetic Brigade",
      is_deleted: false,
      is_archived: false,
    })
    .execute();

  await insertUser(users.provider.id, users.provider.email, "provider");
  await insertUser(users.admin.id, users.admin.email, "admin");
  await insertUser(users.superAdmin.id, users.superAdmin.email, "super_admin");
  await insertUser(users.registrar.id, users.registrar.email, "registrar");
});

afterAll(async () => {
  const ids = Object.values(users).map((user) => user.id);
  await testDb.deleteFrom("tokens").where("user_id", "in", ids).execute();
  await testDb.deleteFrom("users").where("id", "in", ids).execute();
  await testDb.deleteFrom("clinics").where("id", "=", clinicId).execute();
});

describe("provider web sign-in", () => {
  it("issues a session for a provider and lands them on Estaciones", async () => {
    const { user, token } = await User.signIn(users.provider.email, PASSWORD);
    expect(user.role).toBe("provider");

    const sessionUser = await Token.getUser(token);
    expect(Option.isSome(sessionUser)).toBe(true);
    if (Option.isNone(sessionUser)) return;
    expect(sessionUser.value.role).toBe("provider");

    expect(webLandingPath(sessionUser.value.role)).toBe(PROVIDER_LANDING_PATH);
    expect(canAccessWebPath(sessionUser.value.role, "/app")).toBe(false);
    expect(canAccessWebPath(sessionUser.value.role, "/app/station")).toBe(true);
    expect(canAccessWebPath(sessionUser.value.role, "/app/station/triage")).toBe(
      true,
    );
    expect(
      canAccessWebPath(sessionUser.value.role, "/app/station/pharmacy"),
    ).toBe(true);
    expect(canAccessWebPath(sessionUser.value.role, "/app/patients")).toBe(true);
    expect(
      canAccessWebPath(sessionUser.value.role, "/app/patients/register"),
    ).toBe(true);
    expect(canAccessWebPath(sessionUser.value.role, "/app/prescriptions")).toBe(
      true,
    );
  });

  it("keeps admin and super_admin landing on /app and blocks registrars from the web portal", async () => {
    const admin = await User.signIn(users.admin.email, PASSWORD);
    const superAdmin = await User.signIn(users.superAdmin.email, PASSWORD);
    const registrar = await User.signIn(users.registrar.email, PASSWORD);

    expect(webLandingPath(admin.user.role)).toBe("/app");
    expect(webLandingPath(superAdmin.user.role)).toBe("/app");
    expect(canAccessWebPath(admin.user.role, "/app/users")).toBe(true);
    expect(canAccessWebPath(superAdmin.user.role, "/app/clinics")).toBe(true);
    expect(canAccessWebPath(registrar.user.role, "/app/station")).toBe(false);
  });

  it("rejects provider sessions from admin-only web paths", async () => {
    const { user } = await User.signIn(users.provider.email, PASSWORD);
    const blocked = [
      "/app/users",
      "/app/clinics",
      "/app/settings/devices",
      "/app/settings/configurations",
      "/app/event-forms",
      "/app/patients/customize-registration-form",
      "/app/inventory/clinic-inventory",
    ];
    for (const path of blocked) {
      expect(canAccessWebPath(user.role, path), path).toBe(false);
    }
  });
});
