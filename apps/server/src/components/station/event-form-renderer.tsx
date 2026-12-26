import type { ICDEntry } from "@/components/form-builder/DiagnosisPicker";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioInput } from "@/components/radio-input";
import { SelectInput } from "@/components/select-input";
import { useAppTranslation } from "@/i18n/use-app-translation";
import {
  fieldOptions,
  isDisplayOnlyField,
  splitEventMultiValues,
  type EventFormField,
  type MedicineEntry,
} from "@/lib/event-form-data";
import EventForm from "@/models/event-form";
import { Suspense, lazy, useState } from "react";

const DiagnosisSelectLazy = lazy(() =>
  import("@/components/form-builder/DiagnosisPicker").then((mod) => ({
    default: mod.DiagnosisSelect,
  })),
);

type Props = {
  fields: EventFormField[];
  values: Record<string, unknown>;
  onChange: (fieldId: string, value: unknown) => void;
};

function newMedicine(): MedicineEntry {
  return {
    id: crypto.randomUUID(),
    name: "",
    route: "oral",
    form: "tablet",
    frequency: 1,
    intervals: 1,
    dose: 0,
    doseUnits: "mg",
    duration: 1,
    durationUnits: "days",
  };
}

export function EventFormRenderer({ fields, values, onChange }: Props) {
  const { t } = useAppTranslation();

  return (
    <div className="grid gap-4">
      {fields.map((field) => (
        <div key={field.id} className="grid gap-1">
          {renderField(field, values[field.id], (value) =>
            onChange(field.id, value), t)}
        </div>
      ))}
    </div>
  );
}

function renderField(
  field: EventFormField,
  value: unknown,
  onChange: (value: unknown) => void,
  t: (key: string) => string,
) {
  if (isDisplayOnlyField(field)) {
    if (field.fieldType === "separator") {
      return <hr className="my-2" />;
    }
    return (
      <p className="text-sm text-muted-foreground">
        {field.content || field.name}
      </p>
    );
  }

  const required = Boolean(field.required);
  const label = field.name;

  if (field.fieldType === "diagnosis") {
    const entries = Array.isArray(value) ? (value as ICDEntry[]) : [];
    return (
      <Suspense fallback={<p>{t("station.consult.loadingDiagnoses")}</p>}>
        <DiagnosisSelectLazy
          name={label}
          description={field.description ?? ""}
          withAsterisk={required}
          required={required}
          multi
          value={entries}
          onChange={onChange}
        />
      </Suspense>
    );
  }

  if (field.fieldType === "medicine") {
    return (
      <MedicineField
        field={field}
        value={Array.isArray(value) ? (value as MedicineEntry[]) : []}
        onChange={onChange}
      />
    );
  }

  if (field.fieldType === "binary") {
    return (
      <Checkbox
        label={label}
        description={field.description}
        required={required}
        checked={value === true}
        onCheckedChange={(checked) => onChange(checked === true)}
      />
    );
  }

  if (field.fieldType === "date") {
    const dateValue =
      typeof value === "string" && value.length >= 10 ? value.slice(0, 10) : "";
    return (
      <Input
        type="date"
        label={label}
        description={field.description}
        required={required}
        withAsterisk={required}
        value={dateValue}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }

  if (field.fieldType === "options") {
    const options = fieldOptions(field).map((option) => ({
      label: option.label,
      value: option.value,
    }));
    if (field.inputType === "radio") {
      return (
        <RadioInput
          label={label}
          description={field.description}
          withAsterisk={required}
          data={options}
          value={typeof value === "string" ? value : undefined}
          onChange={(next) => onChange(next)}
        />
      );
    }
    if (field.multi || field.inputType === "checkbox") {
      const selected = splitEventMultiValues(value);
      return (
        <div className="grid gap-2">
          <Label>
            {label}
            {required && <span className="text-destructive">*</span>}
          </Label>
          {field.description && (
            <p className="text-sm text-muted-foreground">{field.description}</p>
          )}
          {options.map((option) => {
            const checked = selected.includes(option.value);
            return (
              <Checkbox
                key={option.value}
                label={option.label}
                checked={checked}
                onCheckedChange={(next) => {
                  const set = new Set(selected);
                  if (next === true) set.add(option.value);
                  else set.delete(option.value);
                  onChange([...set]);
                }}
              />
            );
          })}
        </div>
      );
    }
    return (
      <SelectInput
        label={label}
        description={field.description}
        withAsterisk={required}
        data={options}
        value={typeof value === "string" ? value : null}
        onChange={(next) => onChange(next ?? "")}
        className="w-full"
      />
    );
  }

  if (field.fieldType === "file") {
    return (
      <p className="text-sm text-muted-foreground">
        {label}: {t("station.consult.fileUnsupported")}
      </p>
    );
  }

  const isLong =
    field.length === "long" || field.inputType === "textarea";
  if (isLong) {
    return (
      <Textarea
        label={label}
        description={field.description}
        required={required}
        withAsterisk={required}
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }

  return (
    <Input
      type={field.inputType === "number" ? "number" : "text"}
      label={label}
      description={field.description}
      required={required}
      withAsterisk={required}
      value={
        value === undefined || value === null ? "" : String(value)
      }
      onChange={(event) => {
        const raw = event.target.value;
        if (field.inputType === "number") {
          onChange(raw === "" ? "" : Number(raw));
          return;
        }
        onChange(raw);
      }}
    />
  );
}

function MedicineField({
  field,
  value,
  onChange,
}: {
  field: EventFormField;
  value: MedicineEntry[];
  onChange: (value: unknown) => void;
}) {
  const { t } = useAppTranslation();
  const [draft, setDraft] = useState<MedicineEntry>(newMedicine);

  return (
    <div className="grid gap-3 rounded-lg border p-3">
      <div>
        <Label>
          {field.name}
          {field.required && <span className="text-destructive">*</span>}
        </Label>
        {field.description && (
          <p className="text-sm text-muted-foreground">{field.description}</p>
        )}
      </div>
      {value.map((entry) => (
        <div
          key={entry.id}
          className="flex items-center justify-between gap-2 text-sm"
        >
          <span>
            {entry.name} · {entry.dose} {entry.doseUnits} · {entry.route}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange(value.filter((row) => row.id !== entry.id))}
          >
            {t("station.consult.removeMedicine")}
          </Button>
        </div>
      ))}
      <div className="grid gap-2 md:grid-cols-2">
        <Input
          label={t("formBuilder.medicine.name")}
          value={draft.name}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
        />
        <Input
          type="number"
          label={t("formBuilder.medicine.concentration")}
          value={draft.dose || ""}
          onChange={(event) =>
            setDraft({ ...draft, dose: Number(event.target.value) || 0 })
          }
        />
        <SelectInput
          label={t("formBuilder.medicine.unit")}
          data={EventForm.doseUnits.map((unit) => ({
            label: unit,
            value: unit,
          }))}
          value={draft.doseUnits}
          onChange={(next) =>
            setDraft({ ...draft, doseUnits: next ?? draft.doseUnits })
          }
        />
        <SelectInput
          label={t("formBuilder.medicine.route")}
          data={EventForm.medicineRoutes.map((route) => ({
            label: route,
            value: route,
          }))}
          value={draft.route}
          onChange={(next) =>
            setDraft({ ...draft, route: next ?? draft.route })
          }
        />
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!draft.name.trim()}
        onClick={() => {
          onChange([...value, { ...draft, id: crypto.randomUUID() }]);
          setDraft(newMedicine());
        }}
      >
        {t("station.consult.addMedicine")}
      </Button>
    </div>
  );
}
