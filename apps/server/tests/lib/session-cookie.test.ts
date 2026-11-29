// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const deleteCookie = vi.fn();
vi.mock("@tanstack/react-start/server", () => ({
  deleteCookie: (...args: unknown[]) => deleteCookie(...args),
}));

import {
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  readCookieSecure,
  sessionCookieAttributes,
  sessionCookieSecure,
} from "@/lib/auth/session-cookie";

const filesUnder = (dir: string): string[] => {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...filesUnder(path));
    else if (path.endsWith(".ts") || path.endsWith(".tsx")) out.push(path);
  }
  return out;
};

describe("sessionCookieSecure", () => {
  const previous = process.env.COOKIE_SECURE;

  afterEach(() => {
    if (previous === undefined) delete process.env.COOKIE_SECURE;
    else process.env.COOKIE_SECURE = previous;
  });

  it("is secure in production when the variable is unset", () => {
    delete process.env.COOKIE_SECURE;
    expect(sessionCookieSecure(undefined, false)).toBe(true);
  });

  it("is not secure in dev when the variable is unset", () => {
    delete process.env.COOKIE_SECURE;
    expect(sessionCookieSecure(undefined, true)).toBe(false);
  });

  it.each(["", "   ", "\n"])(
    "treats blank %j as unset",
    (raw) => {
      expect(sessionCookieSecure(raw, false)).toBe(true);
      expect(sessionCookieSecure(raw, true)).toBe(false);
    },
  );

  it("accepts true even in dev", () => {
    expect(sessionCookieSecure("true", true)).toBe(true);
    expect(sessionCookieSecure("  true\n", true)).toBe(true);
  });

  it("accepts false even in production", () => {
    expect(sessionCookieSecure("false", false)).toBe(false);
    expect(sessionCookieSecure(" false ", false)).toBe(false);
  });

  it.each(["TRUE", "FALSE", "1", "0", "yes", "no", "secure"])(
    "ignores invalid value %j and keeps the default",
    (raw) => {
      expect(sessionCookieSecure(raw, false)).toBe(true);
      expect(sessionCookieSecure(raw, true)).toBe(false);
    },
  );

  describe("process.env", () => {
    const previous = process.env.COOKIE_SECURE;

    afterEach(() => {
      if (previous === undefined) delete process.env.COOKIE_SECURE;
      else process.env.COOKIE_SECURE = previous;
    });

    it("reads COOKIE_SECURE at call time when no value is passed", () => {
      process.env.COOKIE_SECURE = "false";
      expect(sessionCookieSecure()).toBe(false);
      // An omitted argument and an explicit undefined both take the default,
      // which reads the environment on that call.
      expect(sessionCookieSecure(undefined, false)).toBe(false);

      process.env.COOKIE_SECURE = "true";
      expect(sessionCookieSecure()).toBe(true);

      delete process.env.COOKIE_SECURE;
      expect(sessionCookieSecure()).toBe(!import.meta.env.DEV);
      expect(sessionCookieSecure(undefined, false)).toBe(true);
    });

    it("prefers an explicit true or false over the environment", () => {
      process.env.COOKIE_SECURE = "true";
      expect(sessionCookieSecure("false", false)).toBe(false);
      process.env.COOKIE_SECURE = "false";
      expect(sessionCookieSecure("true", true)).toBe(true);
    });
  });
});

describe("readCookieSecure", () => {
  it("looks up COOKIE_SECURE and nothing else", () => {
    expect(readCookieSecure({ COOKIE_SECURE: "false" })).toBe("false");
    expect(readCookieSecure({ COOKIE_SECURE: "" })).toBe("");
    expect(readCookieSecure({})).toBeUndefined();
    expect(readCookieSecure({ cookie_secure: "false" })).toBeUndefined();
  });
});

describe("session cookie attributes", () => {
  const previous = process.env.COOKIE_SECURE;

  afterEach(() => {
    deleteCookie.mockReset();
    if (previous === undefined) delete process.env.COOKIE_SECURE;
    else process.env.COOKIE_SECURE = previous;
  });

  it("uses one attribute set for the cookie name, path, and Secure flag", () => {
    process.env.COOKIE_SECURE = "false";
    expect(sessionCookieAttributes()).toEqual({
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      path: "/",
    });

    process.env.COOKIE_SECURE = "true";
    clearSessionCookie();
    expect(deleteCookie).toHaveBeenCalledWith(SESSION_COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
    });
  });
});

describe("token cookie call sites", () => {
  const src = join(__dirname, "../../src");

  it("sets and clears the session cookie only through the helper", () => {
    const hits = filesUnder(src).flatMap((file) => {
      const text = readFileSync(file, "utf8");
      const rel = file.slice(src.length + 1);
      const notes: string[] = [];
      if (rel !== "lib/auth/session-cookie.ts" && text.includes("deleteCookie(")) {
        notes.push(`${rel} calls deleteCookie`);
      }
      if (rel !== "lib/auth/sign-in.ts" && text.includes("setCookie(")) {
        notes.push(`${rel} calls setCookie`);
      }
      if (
        rel !== "lib/auth/session-cookie.ts" &&
        /secure:\s*import\.meta\.env/.test(text)
      ) {
        notes.push(`${rel} inlines the Secure flag`);
      }
      return notes;
    });

    expect(hits).toEqual([]);
  });
});
