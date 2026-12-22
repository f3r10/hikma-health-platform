import {
  listCantons,
  listParishes,
  listProvinces,
  parsePlace,
  serializePlace,
} from "@hikmahealth/ecuador";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppTranslation } from "@/i18n/use-app-translation";

const LEVELS = [
  { key: "province", labelKey: "patients.ecuador.province" },
  { key: "canton", labelKey: "patients.ecuador.canton" },
  { key: "parish", labelKey: "patients.ecuador.parish" },
] as const;

type EcuadorDpaInputsProps = {
  value: string;
  testId?: string;
  onChange: (next: string) => void;
};

/**
 * Provincia → cantón → parroquia. The stored value is a JSON string of the
 * official DPA codes, which rides in a text additional attribute.
 */
export function EcuadorDpaInputs({
  value,
  testId,
  onChange,
}: EcuadorDpaInputsProps) {
  const { t } = useAppTranslation();
  const place = parsePlace(value) ?? {
    province: "",
    canton: "",
    parish: "",
  };
  const provinces = listProvinces();
  const cantons = place.province ? listCantons(place.province) : [];
  const parishes = place.canton ? listParishes(place.canton) : [];
  const options = {
    province: provinces,
    canton: cantons,
    parish: parishes,
  };

  const choose = (level: "province" | "canton" | "parish", code: string) => {
    if (level === "province") {
      onChange(serializePlace({ province: code, canton: "", parish: "" }));
      return;
    }
    if (level === "canton") {
      onChange(
        serializePlace({ province: place.province, canton: code, parish: "" }),
      );
      return;
    }
    onChange(
      serializePlace({
        province: place.province,
        canton: place.canton,
        parish: code,
      }),
    );
  };

  return (
    <div className="grid gap-2 sm:grid-cols-3">
      {LEVELS.map((level) => (
        <Select
          key={level.key}
          value={place[level.key] || undefined}
          onValueChange={(code) => choose(level.key, code)}
          disabled={
            level.key !== "province" &&
            options[level.key].length === 0 &&
            !place[level.key]
          }
        >
          <SelectTrigger
            className="w-full"
            data-testid={testId ? `${testId}-${level.key}` : undefined}
          >
            <SelectValue placeholder={t(level.labelKey)} />
          </SelectTrigger>
          <SelectContent>
            {options[level.key].map((entry) => (
              <SelectItem key={entry.code} value={entry.code}>
                {entry.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ))}
    </div>
  );
}
