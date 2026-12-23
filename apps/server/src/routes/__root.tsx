import {
  Outlet,
  HeadContent,
  Scripts,
  createRootRouteWithContext,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { TanStackDevtools } from "@tanstack/react-devtools";

import TanStackQueryLayout from "../integrations/tanstack-query/layout.tsx";

import appCss from "../styles.css?url";

import type { QueryClient } from "@tanstack/react-query";

import type { AppRouter } from "@/integrations/trpc/router";
import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { Toaster } from "@/components/ui/sonner.tsx";
import TanStackQueryProvider from "@/integrations/tanstack-query/root-provider";
import { LanguageProvider, useLanguage } from "@/i18n/language-context";
import { getRequestLanguage } from "@/i18n/request-language";
import type { AppLanguage } from "@/i18n/language";
import { useAppTranslation } from "@/i18n/use-app-translation";

interface MyRouterContext {
  queryClient: QueryClient;
  trpc: TRPCOptionsProxy<AppRouter>;
  language: AppLanguage;
}

export const Route = createRootRouteWithContext<MyRouterContext>()({
  beforeLoad: async () => {
    const language = await getRequestLanguage();
    return { language };
  },
  head: () => ({
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
      {
        title: "Hikma Health EHR",
      },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
    ],
  }),

  component: () => (
    <AppShell>
      <TanStackQueryProvider>
        <Outlet />
        <TanStackDevtools
          config={{
            position: "bottom-right",
          }}
          plugins={[
            {
              name: "Tanstack Router",
              render: <TanStackRouterDevtoolsPanel />,
            },
          ]}
        />
        <TanStackQueryLayout />
        <Toaster />
      </TanStackQueryProvider>
    </AppShell>
  ),

  errorComponent: ({ error, reset }) => (
    <AppShell>
      <ErrorScreen error={error} reset={reset} />
    </AppShell>
  ),
});

function AppShell({ children }: { children: React.ReactNode }) {
  const { language } = Route.useRouteContext();
  return (
    <LanguageProvider initialLanguage={language}>
      <HtmlDocument>{children}</HtmlDocument>
    </LanguageProvider>
  );
}

function HtmlDocument({ children }: { children: React.ReactNode }) {
  const { language } = useLanguage();
  return (
    <html lang={language}>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function ErrorScreen({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  const { t } = useAppTranslation();
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="max-w-md rounded-lg border p-6 text-center">
        <h1 className="mb-2 text-xl font-semibold">{t("common.errorTitle")}</h1>
        <p className="mb-4 text-sm text-muted-foreground">{t("common.errorBody")}</p>
        {import.meta.env.DEV && (
          <pre className="mb-4 overflow-auto rounded bg-muted p-2 text-left text-xs">
            {error.message}
          </pre>
        )}
        <button
          type="button"
          onClick={reset}
          className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground"
        >
          {t("common.tryAgain")}
        </button>
      </div>
    </div>
  );
}
