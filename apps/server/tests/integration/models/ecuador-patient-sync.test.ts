import { afterEach, describe, expect, it, vi } from "vitest";
import { sql } from "kysely";
import { v1 as uuidV1 } from "uuid";
import { testDb } from "../setup";

vi.mock("@/db", () => ({ default: testDb }));

import Sync from "@/models/sync";
import type { RequestCaller } from "@/types";
import {
  BIRTH_PLACE_COLUMN,
  BIRTH_PLACE_FIELD_ID,
  CONTACT_PHONE_COLUMN,
  CONTACT_PHONE_FIELD_ID,
  DOCUMENT_TYPE_COLUMN,
  DOCUMENT_TYPE_FIELD_ID,
  RESIDENCE_PLACE_COLUMN,
  RESIDENCE_PLACE_FIELD_ID,
  generateCedula,
  serializePlace,
} from "@hikmahealth/ecuador";

/**
 * The Ecuador fields are additional attributes, so they travel on the
 * existing patient_additional_attributes sync. This checks both directions:
 * a mobile push lands them, and a later server edit is in the next pull.
 */

const createdIds: {
  attributes: string[];
  patients: string[];
  registrationForms: string[];
  users: string[];
  clinics: string[];
} = {
  attributes: [],
  patients: [],
  registrationForms: [],
  users: [],
  clinics: [],
};

const insertClinic = async (): Promise<string> => {
  const id = uuidV1();
  createdIds.clinics.push(id);
  await testDb
    .insertInto("clinics")
    .values({
      id,
      name: "Ecuador Sync Clinic",
      is_deleted: false,
      is_archived: false,
      created_at: sql`now()`,
      updated_at: sql`now()`,
      last_modified: sql`now()`,
      server_created_at: sql`now()`,
      deleted_at: null,
    })
    .execute();
  return id;
};

const insertUser = async (clinicId: string): Promise<string> => {
  const id = uuidV1();
  createdIds.users.push(id);
  await testDb
    .insertInto("users")
    .values({
      id,
      name: "Ecuador Sync User",
      role: "provider",
      email: `ecuador-${id}@example.com`,
      hashed_password: "not-a-real-hash",
      instance_url: null,
      clinic_id: clinicId,
      is_deleted: false,
      created_at: sql`now()`,
      updated_at: sql`now()`,
      last_modified: sql`now()`,
      server_created_at: sql`now()`,
      deleted_at: null,
    })
    .execute();
  return id;
};

const makeMobileCaller = (userId: string, clinicId: string): RequestCaller =>
  ({
    user: {
      id: userId,
      name: "Ecuador Sync User",
      role: "provider",
      email: "ecuador@test.com",
      clinic_id: clinicId,
    },
    clinic: { id: clinicId, name: "Ecuador Sync Clinic" },
    token: "test-token",
  }) as unknown as RequestCaller;

const patientPushRecord = (
  id: string,
  givenName: string,
  governmentId: string | null,
) => {
  const now = new Date().toISOString();
  return {
    id,
    given_name: givenName,
    surname: "Ecuador",
    date_of_birth: "1990-01-01",
    sex: "female",
    citizenship: null,
    hometown: null,
    phone: "0990000001",
    camp: null,
    additional_data: "{}",
    metadata: "{}",
    photo_url: null,
    government_id: governmentId,
    external_patient_id: null,
    is_deleted: false,
    created_at: now,
    updated_at: now,
    last_modified: now,
    server_created_at: now,
    deleted_at: null,
    primary_clinic_id: null,
    last_modified_by: null,
  };
};

const attributePushRecord = (
  id: string,
  patientId: string,
  attributeId: string,
  attribute: string,
  stringValue: string,
) => {
  const now = new Date().toISOString();
  return {
    id,
    patient_id: patientId,
    attribute_id: attributeId,
    attribute,
    number_value: null,
    string_value: stringValue,
    date_value: null,
    boolean_value: null,
    metadata: "{}",
    is_deleted: false,
    created_at: now,
    updated_at: now,
    last_modified: now,
    server_created_at: now,
    deleted_at: null,
  };
};

afterEach(async () => {
  for (const id of createdIds.attributes) {
    await testDb
      .deleteFrom("patient_additional_attributes")
      .where("id", "=", id)
      .execute();
  }
  for (const id of createdIds.patients) {
    await testDb.deleteFrom("patients").where("id", "=", id).execute();
  }
  for (const id of createdIds.registrationForms) {
    await testDb
      .deleteFrom("patient_registration_forms")
      .where("id", "=", id)
      .execute();
  }
  for (const id of createdIds.users) {
    await testDb.deleteFrom("users").where("id", "=", id).execute();
  }
  for (const id of createdIds.clinics) {
    await testDb.deleteFrom("clinics").where("id", "=", id).execute();
  }
  createdIds.attributes.length = 0;
  createdIds.patients.length = 0;
  createdIds.registrationForms.length = 0;
  createdIds.users.length = 0;
  createdIds.clinics.length = 0;
  delete process.env.HIKMA_ECUADOR_PROFILE;
});

describe("Ecuador patient fields sync both ways", () => {
  it("stores a mobile push, then returns a server edit on the next pull", async () => {
    const clinicId = await insertClinic();
    const userId = await insertUser(clinicId);
    const caller = makeMobileCaller(userId, clinicId);
    const patientId = uuidV1();
    createdIds.patients.push(patientId);

    const cedula = generateCedula({ serial: "100001" });
    const birth = serializePlace({
      province: "17",
      canton: "1701",
      parish: "170150",
    });
    const residence = serializePlace({
      province: "09",
      canton: "0901",
      parish: "090150",
    });
    const rows = [
      [uuidV1(), DOCUMENT_TYPE_FIELD_ID, DOCUMENT_TYPE_COLUMN, "cedula"],
      [uuidV1(), CONTACT_PHONE_FIELD_ID, CONTACT_PHONE_COLUMN, "0991112233"],
      [uuidV1(), BIRTH_PLACE_FIELD_ID, BIRTH_PLACE_COLUMN, birth],
      [uuidV1(), RESIDENCE_PLACE_FIELD_ID, RESIDENCE_PLACE_COLUMN, residence],
    ] as const;
    for (const [id] of rows) createdIds.attributes.push(id);

    const outcome = await Sync.persistClientChanges(
      {
        patients: {
          created: [patientPushRecord(patientId, "Ana", cedula)],
          updated: [],
          deleted: [],
        },
        patient_additional_attributes: {
          created: rows.map(([id, attributeId, attribute, value]) =>
            attributePushRecord(id, patientId, attributeId, attribute, value),
          ),
          updated: [],
          deleted: [],
        },
      } as any,
      "mobile",
      caller,
    );

    expect(outcome.rejected.patients ?? []).not.toContain(patientId);
    const stored = await testDb
      .selectFrom("patients")
      .select(["government_id"])
      .where("id", "=", patientId)
      .executeTakeFirst();
    expect(stored?.government_id).toBe(cedula);

    const attributes = await testDb
      .selectFrom("patient_additional_attributes")
      .select(["attribute", "string_value"])
      .where("patient_id", "=", patientId)
      .execute();
    expect(attributes).toEqual(
      expect.arrayContaining([
        { attribute: DOCUMENT_TYPE_COLUMN, string_value: "cedula" },
        { attribute: CONTACT_PHONE_COLUMN, string_value: "0991112233" },
        { attribute: BIRTH_PLACE_COLUMN, string_value: birth },
        { attribute: RESIDENCE_PLACE_COLUMN, string_value: residence },
      ]),
    );

    const editedPhone = "0987654321";
    const editedAt = new Date("2099-01-02T00:00:00.000Z");
    await testDb
      .updateTable("patient_additional_attributes")
      .set({
        string_value: editedPhone,
        updated_at: editedAt,
        last_modified: editedAt,
      })
      .where("patient_id", "=", patientId)
      .where("attribute", "=", CONTACT_PHONE_COLUMN)
      .execute();

    const delta = await Sync.getDeltaRecords(
      new Date("2099-01-01T00:00:00.000Z").getTime(),
      "mobile",
      caller,
    );
    const pulled = [
      ...(delta.patient_additional_attributes?.created ?? []),
      ...(delta.patient_additional_attributes?.updated ?? []),
    ].find(
      (row) =>
        row.patient_id === patientId && row.attribute === CONTACT_PHONE_COLUMN,
    );
    expect(pulled?.string_value).toBe(editedPhone);
  });

  it("rejects a bad cédula and accepts a passport", async () => {
    const clinicId = await insertClinic();
    const userId = await insertUser(clinicId);
    const caller = makeMobileCaller(userId, clinicId);
    const badId = uuidV1();
    const passportId = uuidV1();
    const badAttributeId = uuidV1();
    const passportAttributeId = uuidV1();
    createdIds.patients.push(badId, passportId);
    createdIds.attributes.push(badAttributeId, passportAttributeId);

    const outcome = await Sync.persistClientChanges(
      {
        patients: {
          created: [
            patientPushRecord(badId, "Bad", "1750000001"),
            patientPushRecord(passportId, "Passport", "AB123456"),
          ],
          updated: [],
          deleted: [],
        },
        patient_additional_attributes: {
          created: [
            attributePushRecord(
              badAttributeId,
              badId,
              DOCUMENT_TYPE_FIELD_ID,
              DOCUMENT_TYPE_COLUMN,
              "cedula",
            ),
            attributePushRecord(
              passportAttributeId,
              passportId,
              DOCUMENT_TYPE_FIELD_ID,
              DOCUMENT_TYPE_COLUMN,
              "pasaporte",
            ),
          ],
          updated: [],
          deleted: [],
        },
      } as any,
      "mobile",
      caller,
    );

    expect(outcome.rejected.patients).toContain(badId);
    const bad = await testDb
      .selectFrom("patients")
      .select("id")
      .where("id", "=", badId)
      .executeTakeFirst();
    expect(bad).toBeUndefined();
    const orphan = await testDb
      .selectFrom("patient_additional_attributes")
      .select("id")
      .where("id", "=", badAttributeId)
      .executeTakeFirst();
    expect(orphan).toBeUndefined();

    const passport = await testDb
      .selectFrom("patients")
      .select("government_id")
      .where("id", "=", passportId)
      .executeTakeFirst();
    expect(passport?.government_id).toBe("AB123456");
  });

  it("adds the Ecuador fields to a registration-form pull when the profile is on", async () => {
    const clinicId = await insertClinic();
    const userId = await insertUser(clinicId);
    const caller = makeMobileCaller(userId, clinicId);
    const formId = uuidV1();
    createdIds.registrationForms.push(formId);
    await testDb
      .insertInto("patient_registration_forms")
      .values({
        id: formId,
        clinic_id: clinicId,
        name: "Clinic form",
        fields: sql`'[]'::jsonb`,
        metadata: sql`'{}'::jsonb`,
        is_deleted: false,
        created_at: sql`now()`,
        updated_at: sql`now()`,
        last_modified: sql`now()`,
        server_created_at: sql`now()`,
        deleted_at: null,
      })
      .execute();

    process.env.HIKMA_ECUADOR_PROFILE = "1";
    const delta = await Sync.getDeltaRecords(0, "mobile", caller);
    const forms = [
      ...(delta.registration_forms?.created ?? []),
      ...(delta.registration_forms?.updated ?? []),
    ];
    const form = forms.find((row) => row.id === formId);
    const fields = Array.isArray(form?.fields) ? form.fields : [];
    expect(fields.map((field: { column: string }) => field.column)).toEqual(
      expect.arrayContaining([
        DOCUMENT_TYPE_COLUMN,
        CONTACT_PHONE_COLUMN,
        BIRTH_PLACE_COLUMN,
        RESIDENCE_PLACE_COLUMN,
      ]),
    );

    const stored = await testDb
      .selectFrom("patient_registration_forms")
      .select("fields")
      .where("id", "=", formId)
      .executeTakeFirst();
    expect(stored?.fields).toEqual([]);
  });
});
