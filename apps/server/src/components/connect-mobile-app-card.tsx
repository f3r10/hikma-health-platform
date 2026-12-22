import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { Check, Copy, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAppTranslation } from "@/i18n/use-app-translation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const QR_SIZE = 200;

/**
 * The payload is the bare origin string and must stay that way. Mobile's
 * `qrParser` only recognises JSON as a `sync_hub` envelope and matches a cloud
 * server as a plain URL, so wrapping this in JSON makes `parseQRCode` return
 * null and the caller then `fetch`es the JSON text itself — which surfaces as
 * a misleading "URL is not reachable".
 */
function isUnreachableFromPhone(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "0.0.0.0" ||
      hostname === "[::1]" ||
      hostname.endsWith(".local")
    );
  } catch {
    return false;
  }
}

const STEP_KEYS = [
  "settings.connect.stepOpen",
  "settings.connect.stepRegister",
  "settings.connect.stepCamera",
  "settings.connect.stepSignIn",
] as const;

export function ConnectMobileAppCard() {
  const { t } = useAppTranslation();
  // `window` does not exist during SSR, so the origin can only be read once the
  // component has hydrated. The QR box below is reserved at its final size so
  // the page does not shift when the value arrives.
  const [origin, setOrigin] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const handleCopy = async () => {
    if (!origin) return;
    await navigator.clipboard.writeText(origin);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const unreachable = origin !== null && isUnreachableFromPhone(origin);
  const insecure = origin !== null && origin.startsWith("http://");

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>{t("settings.connect.title")}</CardTitle>
        <CardDescription>
          {t("settings.connect.descriptionBefore")}{" "}
          <span className="font-medium">{t("settings.devices.registerNew")}</span>{" "}
          {t("settings.connect.descriptionAfter")}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-6 md:flex-row md:items-start">
        <div
          className="flex shrink-0 items-center justify-center rounded-lg border bg-white p-3"
          style={{ width: QR_SIZE + 24, height: QR_SIZE + 24 }}
        >
          {origin ? (
            <QRCodeSVG
              value={origin}
              bgColor="#fff"
              level="M"
              size={QR_SIZE}
              marginSize={0}
            />
          ) : (
            <div className="h-full w-full animate-pulse rounded bg-muted" />
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <ol className="list-decimal space-y-1.5 pl-5 text-sm">
            {STEP_KEYS.map((step) => (
              <li key={step}>{t(step)}</li>
            ))}
          </ol>

          <div className="space-y-1.5">
            <div className="text-sm font-medium">{t("settings.connect.serverAddress")}</div>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-md border bg-muted px-3 py-2 font-mono text-sm">
                {origin ?? " "}
              </code>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopy}
                disabled={!origin}
                aria-label={t("settings.connect.copy")}
                className="shrink-0"
              >
                {copied ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {t("settings.connect.addressHint")}
            </p>
          </div>

          {unreachable && (
            <div className="flex gap-2 rounded-md border border-yellow-400 bg-yellow-50 p-3 text-sm text-yellow-900">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {t("settings.connect.unreachable")}
              </span>
            </div>
          )}

          {insecure && !unreachable && (
            <div className="flex gap-2 rounded-md border border-yellow-400 bg-yellow-50 p-3 text-sm text-yellow-900">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {t("settings.connect.insecure")}
              </span>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
