import { beforeEach, describe, expect, it, vi } from "vitest";

type Handler = (args: { data: unknown; context: unknown }) => Promise<unknown>;

const { registry, setUserAreaAssignments, listClinicAreas } = vi.hoisted(() => ({
  registry: [] as { method: string; handler: Handler; name: string }[],
  setUserAreaAssignments: vi.fn(),
  listClinicAreas: vi.fn(),
}));

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    createServerFn: () => {
      const builder = {
        validator: () => builder,
        middleware: () => builder,
        handler: (handler: Handler) => {
          const name =
            /(?:const|export const)\s+(\w+)\s*=/.exec(
              new Error().stack ?? "",
            )?.[1] ?? "";
          registry.push({ method: "POST", handler, name });
          return handler;
        },
      };
      return builder;
    },
    createServerOnlyFn: (fn: unknown) => fn,
  };
});
vi.mock("@/db", () => ({ default: {} }));
vi.mock("@/middleware/auth", () => ({
  adminMiddleware: {},
  permissionsMiddleware: {},
  superAdminMiddleware: {},
}));
vi.mock("@/lib/server-functions/audit", () => ({
  logAdminAudit: vi.fn(),
}));
vi.mock("@/lib/user-area-assignment", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/user-area-assignment")>()),
  setUserAreaAssignments,
  listClinicAreas,
  getUserAreaAssignments: vi.fn(),
  listUserAreaAssignmentsByUserId: vi.fn(),
}));
vi.mock("@/models/user-clinic-permissions", () => ({
  default: {
    API: {
      isAuthorizedWithClinic: vi.fn().mockResolvedValue(true),
    },
  },
}));

const PROVIDER = {
  userId: "provider-1",
  role: "provider",
  permissions: {},
};
const ADMIN = {
  userId: "admin-1",
  role: "admin",
  permissions: { "clinic-1": { is_clinic_admin: true } },
};

describe("user area assignment server enforcement", () => {
  beforeEach(() => {
    registry.length = 0;
    setUserAreaAssignments.mockReset();
    listClinicAreas.mockReset();
    setUserAreaAssignments.mockResolvedValue([]);
    listClinicAreas.mockResolvedValue([]);
  });

  it("rejects providers from assigning or listing brigade areas", async () => {
    const users = await import("@/lib/server-functions/users");
    await expect(
      (users.saveUserAreaAssignments as unknown as Handler)({
        data: {
          userId: "doc-a",
          clinicId: "clinic-1",
          departmentIds: ["med"],
        },
        context: PROVIDER,
      }),
    ).rejects.toMatchObject({
      message: "Unauthorized: Insufficient permissions",
    });
    await expect(
      (users.getClinicAreasForAssignment as unknown as Handler)({
        data: { clinicId: "clinic-1" },
        context: PROVIDER,
      }),
    ).rejects.toMatchObject({
      message: "Unauthorized: Insufficient permissions",
    });
    expect(setUserAreaAssignments).not.toHaveBeenCalled();
    expect(listClinicAreas).not.toHaveBeenCalled();
  });

  it("lets a clinic admin assign areas", async () => {
    const users = await import("@/lib/server-functions/users");
    await (users.saveUserAreaAssignments as unknown as Handler)({
      data: {
        userId: "doc-a",
        clinicId: "clinic-1",
        departmentIds: ["med"],
      },
      context: ADMIN,
    });
    expect(setUserAreaAssignments).toHaveBeenCalledTimes(1);
  });
});
