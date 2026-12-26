import { getCookieToken } from "@/lib/auth/request";
import Token from "@/models/token";
import { createServerOnlyFn } from "@tanstack/react-start";
import { deleteCookie } from "@tanstack/react-start/server";
import { Option } from "effect";

/**
 * Resolve the cookie session and require one of `allowed` roles.
 * Throws rather than returning a flag, so callers fail closed.
 */
export const requireSessionRole = createServerOnlyFn(
	async (allowed: readonly string[], failureMessage: string) => {
		const token = getCookieToken();
		if (!token) {
			throw new Error("Unauthorized: no session token");
		}

		const caller = await Token.getUser(token);

		if (Option.isNone(caller)) {
			deleteCookie("token");
		}

		const role = Option.map(caller, (c) => c.role);

		// None is checked explicitly so an absent role can't pass by comparing
		// undefined against the allowed values.
		if (Option.isNone(role) || !allowed.includes(role.value)) {
			throw new Error(failureMessage);
		}

		return {
			userId: Option.getOrNull(Option.map(caller, (c) => c.id)),
			role: role.value,
		};
	},
);
