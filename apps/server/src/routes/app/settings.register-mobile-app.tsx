import { createFileRoute, redirect } from "@tanstack/react-router";
import { requireAdminRoute } from "@/lib/auth/web-route-guards";

/**
 * Retired — the registration QR now lives on the Devices page. Kept as a
 * redirect so existing bookmarks do not 404.
 */
export const Route = createFileRoute("/app/settings/register-mobile-app")({
  beforeLoad: async () => {
    await requireAdminRoute();
    throw redirect({ to: "/app/settings/devices", replace: true });
  },
});
