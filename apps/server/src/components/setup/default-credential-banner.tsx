import { Link } from "@tanstack/react-router";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { SEED_ADMIN_EMAIL } from "@/lib/setup/default-credential";
import { useAppTranslation } from "@/i18n/use-app-translation";

// Persistent warning while the seeded admin still has the published default password.
export function DefaultCredentialBanner({ userId }: { userId: string }) {
  const { t } = useAppTranslation();
  return (
    <Alert
      variant="destructive"
      className="mb-4 border-destructive"
      data-testid="default-credential-banner"
    >
      <AlertTitle>{t("shell.defaultLogin.title")}</AlertTitle>
      <AlertDescription>
        <p>
          {t("shell.defaultLogin.before")} <strong>{SEED_ADMIN_EMAIL}</strong>{" "}
          {t("shell.defaultLogin.after")}{" "}
          <Link
            to="/app/users/edit/$"
            params={{ _splat: userId }}
            className="font-medium underline"
          >
            {t("shell.defaultLogin.changePassword")}
          </Link>
          .
        </p>
      </AlertDescription>
    </Alert>
  );
}
