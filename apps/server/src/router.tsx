import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { routeTree } from "./routeTree.gen";

import { getContext } from "./integrations/tanstack-query/root-provider";

function PendingScreen() {
  const { t } = useTranslation();
  return <p>{t("common.loading")}</p>;
}

export function getRouter() {
  const router = createTanStackRouter({
    routeTree,

    context: {
      ...getContext(),
      language: "es",
    },

    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    defaultPendingComponent: PendingScreen,
  });

  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
