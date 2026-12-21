import { useAppTranslation } from "@/i18n/use-app-translation";
import { Input } from "@/components/ui/input";
import eq from "lodash/eq";
import upperFirst from "lodash/upperFirst";
import React from "react";
import { SelectInput } from "../select-input";
import EventForm from "@/models/event-form";

const concentationUnitOptions: EventForm.DoseUnit[] = [
  "mg",
  "g",
  "mcg",
  "mL",
  "L",
  "units",
];
const durationUnitOptions: EventForm.DurationUnit[] = [
  "days",
  "weeks",
  "months",
  "years",
];

const routeOptions: EventForm.MedicineRoute[] = [
  "oral",
  "sublingual",
  "rectal",
  "topical",
  "inhalation",
  "intravenous",
  "intramuscular",
  "intradermal",
  "subcutaneous",
  "nasal",
  "ophthalmic",
  "otic",
  "vaginal",
  "transdermal",
  "other",
];

const formOptions: EventForm.MedicineForm[] = [
  "tablet",
  "syrup",
  "ampule",
  "suppository",
  "cream",
  "drops",
  "bottle",
  "spray",
  "gel",
  "lotion",
  "inhaler",
  "capsule",
  "injection",
  "patch",
  "other",
];

type MedicineInputProps = {
  description: string;
  name: string;
};

export const MedicineInput = React.memo(
  ({ description, name }: MedicineInputProps) => {
    const { t } = useAppTranslation();
    const formLabel = (opt: string) => {
      const key = `formBuilder.medicine.forms.${opt}`;
      const label = t(key);
      return label === key ? upperFirst(opt) : label;
    };
    const routeLabel = (opt: string) => {
      const key = `formBuilder.medicine.routes.${opt}`;
      const label = t(key);
      return label === key ? upperFirst(opt) : label;
    };
    const unitLabel = (opt: string) =>
      opt === "units" ? t("formBuilder.medicine.units") : opt;
    return (
      <div className="w-full">
        <h4 className="text-lg font-bold">
          {name || t("formBuilder.medicine.fallbackName")}
        </h4>
        <h6 className={`text-sm text-gray-500`}>
          {description || t("formBuilder.medicine.fallbackDescription")}
        </h6>
        <div className="space-y-1 w-full">
          <div className={`grid grid-cols-2 space-between space-x-4 w-full`}>
            <Input className={`flex`} label={t("formBuilder.medicine.name")} />
            <SelectInput
              data={EventForm.medicineForms.map((opt) => ({
                label: formLabel(opt),
                value: opt,
              }))}
              label={t("formBuilder.medicine.form")}
              className="w-full"
            />
          </div>

          <div className={`grid grid-cols-2 space-between space-x-4 w-full`}>
            <Input
              type="number"
              className={`flex-1`}
              label={t("formBuilder.medicine.concentration")}
            />
            <SelectInput
              className={`w-full`}
              data={EventForm.doseUnits.map((opt) => ({
                label: unitLabel(opt),
                value: opt,
              }))}
              label={t("formBuilder.medicine.unit")}
            />
          </div>

          <div className={`grid grid-cols-2 space-between space-x-4 w-full`}>
            <Input
              className={`w-full`}
              label={t("formBuilder.medicine.frequency")}
              placeholder={t("formBuilder.medicine.frequencyPlaceholder")}
            />
            <SelectInput
              className={`w-full`}
              data={EventForm.medicineRoutes.map((opt) => ({
                label: routeLabel(opt),
                value: opt,
              }))}
              label={t("formBuilder.medicine.route")}
            />
          </div>
        </div>
      </div>
    );
  },
  (prevProps, nextProps) => eq(prevProps.name, nextProps.name)
);
