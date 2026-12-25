import {
	PROVIDER_LANDING_PATH,
	isAdminWebRole,
	isClinicalWebRole,
} from "@/lib/auth/web-access";
import { getCurrentUser } from "@/lib/server-functions/auth";
import { redirect } from "@tanstack/react-router";

/** Server-side gate for admin-only `/app` routes. */
export async function requireAdminRoute() {
	const user = await getCurrentUser();
	if (!user) {
		throw redirect({ to: "/", replace: true });
	}
	if (!isAdminWebRole(user.role)) {
		throw redirect({
			to: isClinicalWebRole(user.role) ? PROVIDER_LANDING_PATH : "/",
			replace: true,
		});
	}
	return user;
}

/** Server-side gate for clinical `/app` routes used by providers and admins. */
export async function requireClinicalRoute() {
	const user = await getCurrentUser();
	if (!user) {
		throw redirect({ to: "/", replace: true });
	}
	if (!isClinicalWebRole(user.role)) {
		throw redirect({ to: "/", replace: true });
	}
	return user;
}
