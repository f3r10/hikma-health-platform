import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppTranslation } from "@/i18n/use-app-translation";

export function BrigadeSelect({
  clinics,
  clinicId,
  onChange,
}: {
  clinics: { id: string; name: string }[];
  clinicId: string | null;
  onChange: (clinicId: string) => void;
}) {
  const { t } = useAppTranslation();

  if (clinics.length <= 1) {
    const clinic = clinics[0];
    return clinic ? (
      <p className="text-sm text-muted-foreground">
        {t("station.hub.brigade")}: {clinic.name}
      </p>
    ) : null;
  }

  return (
    <div className="flex max-w-sm flex-col gap-2">
      <Label>{t("station.hub.brigade")}</Label>
      <Select
        value={clinicId ?? undefined}
        onValueChange={(value) => onChange(value)}
      >
        <SelectTrigger>
          <SelectValue placeholder={t("station.hub.brigadePlaceholder")} />
        </SelectTrigger>
        <SelectContent>
          {clinics.map((clinic) => (
            <SelectItem key={clinic.id} value={clinic.id}>
              {clinic.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
