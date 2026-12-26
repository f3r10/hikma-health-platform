import { beforeEach, describe, expect, it, vi } from "vitest";
import { Option } from "effect";

const getCookieToken = vi.fn();
const getUser = vi.fn();
const deleteCookie = vi.fn();

vi.mock("@/lib/auth/request", () => ({
  getCookieToken: (...args: unknown[]) => getCookieToken(...args),
}));

vi.mock("@/models/token", () => ({
  default: { getUser: (...args: unknown[]) => getUser(...args) },
}));

vi.mock("@tanstack/react-start/server", () => ({
  deleteCookie: (...args: unknown[]) => deleteCookie(...args),
}));

vi.mock("@/models/user-clinic-permissions", () => ({
  default: { API: { getByUser: vi.fn() } },
}));

vi.mock("@sentry/tanstackstart-react", () => ({
  startSpan: (_opts: unknown, fn: () => unknown) => fn(),
}));

const { requireSessionRole } = await import("@/lib/auth/session-role");
const User = (await import("@/models/user")).default;

describe("requireSessionRole", () => {
  beforeEach(() => {
    getCookieToken.mockReset();
    getUser.mockReset();
    deleteCookie.mockReset();
  });

  it("lets a provider through the clinical gate and rejects them from admin", async () => {
    getCookieToken.mockReturnValue("provider-token");
    getUser.mockResolvedValue(
      Option.some({ id: "provider-1", role: User.ROLES.PROVIDER }),
    );

    await expect(
      requireSessionRole(
        [User.ROLES.PROVIDER, User.ROLES.ADMIN, User.ROLES.SUPER_ADMIN],
        "Unauthorized: clinical role required",
      ),
    ).resolves.toEqual({ userId: "provider-1", role: "provider" });

    await expect(
      requireSessionRole(
        [User.ROLES.ADMIN, User.ROLES.SUPER_ADMIN],
        "Unauthorized: admin role required",
      ),
    ).rejects.toThrow("Unauthorized: admin role required");
  });

  it("lets admin and super_admin through both clinical and admin gates", async () => {
    getCookieToken.mockReturnValue("admin-token");
    getUser.mockResolvedValue(
      Option.some({ id: "admin-1", role: User.ROLES.ADMIN }),
    );

    await expect(
      requireSessionRole(
        [User.ROLES.PROVIDER, User.ROLES.ADMIN, User.ROLES.SUPER_ADMIN],
        "Unauthorized: clinical role required",
      ),
    ).resolves.toEqual({ userId: "admin-1", role: "admin" });

    await expect(
      requireSessionRole(
        [User.ROLES.ADMIN, User.ROLES.SUPER_ADMIN],
        "Unauthorized: admin role required",
      ),
    ).resolves.toEqual({ userId: "admin-1", role: "admin" });

    getUser.mockResolvedValue(
      Option.some({ id: "super-1", role: User.ROLES.SUPER_ADMIN }),
    );

    await expect(
      requireSessionRole(
        [User.ROLES.ADMIN, User.ROLES.SUPER_ADMIN],
        "Unauthorized: admin role required",
      ),
    ).resolves.toEqual({ userId: "super-1", role: "super_admin" });
  });

  it("rejects registrars and missing sessions", async () => {
    getCookieToken.mockReturnValue("registrar-token");
    getUser.mockResolvedValue(
      Option.some({ id: "registrar-1", role: User.ROLES.REGISTRAR }),
    );

    await expect(
      requireSessionRole(
        [User.ROLES.PROVIDER, User.ROLES.ADMIN, User.ROLES.SUPER_ADMIN],
        "Unauthorized: clinical role required",
      ),
    ).rejects.toThrow("Unauthorized: clinical role required");

    getCookieToken.mockReturnValue(undefined);
    await expect(
      requireSessionRole(
        [User.ROLES.ADMIN, User.ROLES.SUPER_ADMIN],
        "Unauthorized: admin role required",
      ),
    ).rejects.toThrow("Unauthorized: no session token");
  });
});
