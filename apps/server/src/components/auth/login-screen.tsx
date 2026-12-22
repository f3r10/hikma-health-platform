import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LanguageSwitcher } from "@/i18n/language-switcher";
import { useAppTranslation } from "@/i18n/use-app-translation";
import type User from "@/models/user";
import { Logger } from "@hikmahealth/js-utils";

export function LoginScreen({ onSuccess }: { onSuccess: () => void }) {
  const { t } = useAppTranslation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(false);

  const handleLogin = async () => {
    Logger.log({ email, password });
    setLoadingAuth(true);
    const res = await fetch(`/api/auth/sign-in`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: email.toLowerCase(),
        password,
      }),
    });
    const data: { user: User.T; token: string } | { error: string } =
      await res.json();
    Logger.log({ data });
    if ("error" in data) {
      setLoadingAuth(false);
      Logger.error(data);
      alert(
        data.error === "Invalid credentials"
          ? t("auth.invalidCredentials")
          : data.error,
      );
    } else {
      onSuccess();
    }
    setLoadingAuth(false);
  };

  return (
    <div className="container mx-auto flex flex-col items-center justify-center min-h-screen p-4">
      <div className="absolute right-4 top-4">
        <LanguageSwitcher />
      </div>
      <div className="w-full max-w-md">
        <h1 className="text-center text-2xl font-bold mb-8">{t("auth.title")}</h1>

        <div className="bg-white rounded-lg shadow-md p-6 border border-gray-200">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">{t("auth.email")}</Label>
              <Input
                id="email"
                type="email"
                value={email}
                data-testid="email-input"
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t("auth.emailPlaceholder")}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">{t("auth.password")}</Label>
              <Input
                id="password"
                type="password"
                data-testid="password-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t("auth.passwordPlaceholder")}
                required
              />
            </div>

            <div className="flex items-center space-x-2">
              <div
                role="checkbox"
                aria-checked={remember}
                tabIndex={0}
                className={`h-4 w-4 border rounded cursor-pointer flex items-center justify-center ${remember ? "bg-primary border-primary" : "border-gray-300"}`}
                onClick={() => setRemember(!remember)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    setRemember(!remember);
                  }
                }}
              >
                {remember && <span className="text-white text-xs">✓</span>}
              </div>
              <Label
                htmlFor="remember"
                className="text-sm cursor-pointer"
                onClick={() => setRemember(!remember)}
              >
                {t("auth.rememberMe")}
              </Label>
            </div>

            <Button
              id="login-button"
              disabled={loadingAuth}
              onClick={handleLogin}
              className="w-full"
            >
              {loadingAuth ? t("auth.signingIn") : t("auth.signIn")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
