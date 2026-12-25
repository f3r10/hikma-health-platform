/**
 * Web portal role and path rules.
 *
 * Providers may sign into the web app for clinical station work. Admin
 * configuration stays limited to admin / super_admin. Registrars remain
 * mobile-only.
 */

import type User from "@/models/user";

export const ADMIN_WEB_ROLES = ["admin", "super_admin"] as const;
export const CLINICAL_WEB_ROLES = ["provider", "admin", "super_admin"] as const;

export const ADMIN_LANDING_PATH = "/app";
export const PROVIDER_LANDING_PATH = "/app/station";

const CLINICAL_PATH_PREFIXES = [
	"/app/station",
	"/app/patients",
	"/app/prescriptions",
] as const;

const ADMIN_ONLY_PATH_PREFIXES = [
	"/app/patients/customize-registration-form",
	"/app/users",
	"/app/clinics",
	"/app/settings",
	"/app/event-forms",
	"/app/inventory",
	"/app/appointments",
	"/app/education",
	"/app/reports",
	"/app/data",
	"/app/audit",
	"/app/entries",
] as const;

export function isAdminWebRole(
	role: string | null | undefined,
): role is (typeof ADMIN_WEB_ROLES)[number] {
	return role === "admin" || role === "super_admin";
}

export function isClinicalWebRole(
	role: string | null | undefined,
): role is (typeof CLINICAL_WEB_ROLES)[number] {
	return role === "provider" || isAdminWebRole(role);
}

export function webLandingPath(role: string | null | undefined): string {
	return role === "provider" ? PROVIDER_LANDING_PATH : ADMIN_LANDING_PATH;
}

function normalizePath(pathname: string): string {
	if (pathname.length > 1 && pathname.endsWith("/")) {
		return pathname.slice(0, -1);
	}
	return pathname;
}

function matchesPrefix(pathname: string, prefix: string): boolean {
	return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** True when a provider may open this `/app` URL. */
export function isClinicalWebPath(pathname: string): boolean {
	const path = normalizePath(pathname);
	if (path === "/app") return false;
	if (ADMIN_ONLY_PATH_PREFIXES.some((prefix) => matchesPrefix(path, prefix))) {
		return false;
	}
	return CLINICAL_PATH_PREFIXES.some((prefix) => matchesPrefix(path, prefix));
}

export function isAdminOnlyWebPath(pathname: string): boolean {
	const path = normalizePath(pathname);
	if (path === "/app") return true;
	return ADMIN_ONLY_PATH_PREFIXES.some((prefix) => matchesPrefix(path, prefix));
}

export function canAccessWebPath(
	role: User.RoleT | string | null | undefined,
	pathname: string,
): boolean {
	if (!isClinicalWebRole(role)) return false;
	if (isAdminWebRole(role)) return true;
	return isClinicalWebPath(pathname);
}
