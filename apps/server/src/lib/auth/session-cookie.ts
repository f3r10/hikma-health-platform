import { deleteCookie } from "@tanstack/react-start/server";

/**
 * Name of the admin session cookie. The mobile app does not read it;
 * `/api/login` still returns the token in the JSON body.
 */
export const SESSION_COOKIE_NAME = "token";

/**
 * Env var that overrides the Secure flag. Kept as a computed key so a
 * production Nitro build cannot replace `process.env.COOKIE_SECURE` with
 * the value from build time. `import.meta.env` is inlined and would freeze it.
 */
const COOKIE_SECURE_ENV = "COOKIE_SECURE";

/**
 * `COOKIE_SECURE` as set in the process environment, or undefined when absent.
 * Read on each call. A blank value is treated as unset by {@link sessionCookieSecure}.
 */
export function readCookieSecure(
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  return env[COOKIE_SECURE_ENV];
}

/**
 * Whether the admin session cookie should carry the Secure attribute.
 *
 * Only the exact strings `true` and `false` (surrounding whitespace ignored)
 * are accepted. Unset, blank, and every other value keep the previous
 * behaviour: Secure in a production build, not Secure under the Vite dev
 * server (`import.meta.env.DEV`).
 *
 * `false` is for an isolated network reached over plain HTTP. The default
 * stays Secure in production.
 */
export function sessionCookieSecure(
  raw: string | undefined = readCookieSecure(),
  dev: boolean = import.meta.env.DEV,
): boolean {
  const value = raw?.trim();
  if (value === "true") return true;
  if (value === "false") return false;
  return !dev;
}

/**
 * Attributes shared by setting and clearing the session cookie.
 *
 * Path and Secure have to match on the clear, or the browser keeps the
 * cookie that sign-in stored.
 *
 * sameSite is "lax" (not "strict") so the cookie is sent on top-level
 * navigations into the app (refresh, bookmarks, external links). Under
 * "strict" the SSR auth guard sees no token on these loads and bounces
 * the user to the login screen.
 */
export function sessionCookieAttributes(): {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: "/";
} {
  return {
    httpOnly: true,
    secure: sessionCookieSecure(),
    sameSite: "lax",
    path: "/",
  };
}

/** Clear the session cookie with the same Path and Secure flag it was set with. */
export function clearSessionCookie(): void {
  deleteCookie(SESSION_COOKIE_NAME, sessionCookieAttributes());
}
