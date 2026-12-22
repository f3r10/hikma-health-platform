import CreatableSelect from "react-select/creatable";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { Button } from "@/components/ui/button";
import { useSelector } from "@xstate/store/react";
import eventFormStore from "@/stores/event-form-builder";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { LucideGripHorizontal, LucideTrash } from "lucide-react";
import { fieldOptionsUnion, listToFieldOptions } from "@/lib/utils";
import upperFirst from "lodash/upperFirst";
import uniq from "lodash/uniq";
import If from "@/components/if";
import EventForm from "@/models/event-form";
import type { FieldRuleSlots } from "@/models/form-rules";
import { Textarea } from "../ui/textarea";
import { SelectInput } from "@/components/select-input";
import { FieldTranslationPanel } from "@/components/form-builder/FieldTranslationPanel";
import { FieldLogicPanel } from "@/components/form-builder/FieldLogicPanel";

const HEADING_KEYS: Record<string, string> = {
  text: "formBuilder.fields.headings.text",
  number: "formBuilder.fields.headings.number",
  date: "formBuilder.fields.headings.date",
  select: "formBuilder.fields.headings.select",
  radio: "formBuilder.fields.headings.radio",
  checkbox: "formBuilder.fields.headings.checkbox",
  dropdown: "formBuilder.fields.headings.dropdown",
  file: "formBuilder.fields.headings.file",
  medicine: "formBuilder.fields.headings.medicine",
  diagnosis: "formBuilder.fields.headings.diagnosis",
  options: "formBuilder.fields.headings.options",
  binary: "formBuilder.fields.headings.binary",
  "input-group": "formBuilder.fields.headings.inputGroup",
};

const measurementOptions: EventForm.MeasurementUnit[] = uniq([
  "cm",
  "m",
  "kg",
  "lb",
  "in",
  "ft",
  "mmHg",
  "cmH2O",
  "mmH2O",
  "°C",
  "°F",
  "BPM",
  "P",
  "mmol/L",
  "mg/dL",
  "%",
  "units",
]);

type InputConfigProps = {
  fields: EventForm.FieldData[];
  onFieldChange: (fieldId: string, key: string, value: any) => void;
  onFieldOptionChange: (
    fieldId: string,
    options: EventForm.FieldOption[],
  ) => void;
  onFieldUnitChange: (
    fieldId: string,
    units: EventForm.DoseUnit[] | false,
  ) => void;
  onRemoveField: (fieldId: string) => void;
  translations?: EventForm.FieldTranslation[];
  primaryLanguage?: string;
  onTranslationChange?: (
    fieldId: string,
    lang: string,
    key: "name" | "description",
    value: string,
  ) => void;
  onOptionTranslationChange?: (
    fieldId: string,
    optionId: string,
    lang: string,
    value: string,
  ) => void;
  /**
   * Atomic write of the four FieldLogicPanel rule slots
   * (`visibleIf` / `requiredIf` / `validators` / `computedValue`) on
   * one field. The callback receives the *full* new slots object —
   * absent keys clear that slot.
   */
  onFieldRulesChange?: (fieldId: string, slots: FieldRuleSlots) => void;
};

/**
 * Format the input config item label
 * @param field
 * @returns string
 */
function inputLabel(field: InputConfigProps["fields"][number]): string {
  if (field.fieldType === "free-text") {
    return field.inputType;
  }

  return field?.fieldType ?? field?.inputType ?? "Unknown Input";
}

export function InputsConfiguration({
  fields,
  onFieldChange,
  onFieldOptionChange,
  onFieldUnitChange,
  onRemoveField,
  translations = [],
  primaryLanguage = "es",
  onTranslationChange,
  onOptionTranslationChange,
  onFieldRulesChange,
}: InputConfigProps) {
  const { t } = useAppTranslation();
  const yesNoOptions = [
    { value: "yes", label: t("common.buttons.yes") },
    { value: "no", label: t("common.buttons.no") },
  ];
  const headingFor = (field: InputConfigProps["fields"][number]) => {
    const raw = inputLabel(field);
    if (raw === "Unknown Input") return t("formBuilder.fields.unknownInput");
    const key = HEADING_KEYS[raw];
    return key ? t(key) : `${upperFirst(raw)} Input`;
  };
  // Build the abstracted LogicField list once per render — the panel
  // needs every field's id/name to populate its field picker, and we
  // want to pass the full form context (caller said "immutable copy of
  // the entire form").
  const logicFields = EventForm.toLogicFields(fields);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  function handleDragEnd(event: any) {
    const { active, over } = event;

    if (active.id !== over.id) {
      eventFormStore.send({
        type: "reorder-two-fields",
        payload: { fieldIds: [active.id, over.id] },
      });
    }
  }

  const allFieldNames = fields.map((field) => field.name.trim().toLowerCase());

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <div className="space-y-10">
        <SortableContext items={fields} strategy={verticalListSortingStrategy}>
          {fields.map((field) => {
            const fieldNameExists =
              field.name.trim().length > 0 &&
              allFieldNames.filter(
                (allField) => allField === field.name.trim().toLowerCase(),
              ).length > 1;

            const nameErrorMessage = (() => {
              if (fieldNameExists) {
                return t("formBuilder.fields.nameExists");
              } else if (
                EventForm.RESERVED_FIELD_NAMES.includes(
                  field.name.trim().toLowerCase(),
                )
              ) {
                return t("formBuilder.fields.nameReserved", {
                  name: field.name,
                });
              }
              return null;
            })();
            // Separator: minimal config - just a label and remove button
            if (field.fieldType === "separator") {
              return (
                <SortableItem id={field.id} key={field.id}>
                  <div
                    className="space-y-2 bg-muted/50 p-4 rounded-lg border"
                    data-testid="field-card"
                    data-field-id={field.id}
                    data-field-name={field.name ?? ""}
                    data-field-type={field.fieldType ?? field.inputType}
                    data-input-type={field.inputType}
                  >
                    <h3 className="text-lg font-bold">
                      {t("formBuilder.fields.separatorLine")}
                    </h3>
                    <div className="pt-2">
                      <Button
                        onClick={() => onRemoveField(field.id)}
                        variant="outline"
                        color="red"
                        type="button"
                        data-testid="field-remove"
                      >
                        <LucideTrash size="1rem" />
                        {t("common.buttons.remove")}
                      </Button>
                    </div>
                  </div>
                </SortableItem>
              );
            }

            // Text Display Block: content + size, no name/description/required
            if (field.fieldType === "text") {
              return (
                <SortableItem id={field.id} key={field.id}>
                  <div
                    className="space-y-4 bg-muted/50 p-4 rounded-lg border"
                    data-testid="field-card"
                    data-field-id={field.id}
                    data-field-name={field.name ?? ""}
                    data-field-type={field.fieldType ?? field.inputType}
                    data-input-type={field.inputType}
                  >
                    <div className="w-full space-y-2">
                      <h3 className="text-lg font-bold">
                        {t("formBuilder.fields.textBlock")}
                      </h3>
                      <Textarea
                        rows={3}
                        value={field.content ?? ""}
                        onChange={(e) =>
                          onFieldChange(
                            field.id,
                            "content",
                            e.currentTarget.value,
                          )
                        }
                        label={t("formBuilder.fields.textContent")}
                        placeholder={t("formBuilder.fields.textContentPlaceholder")}
                      />
                      <SelectInput
                        label={t("formBuilder.fields.textSize")}
                        value={field.size ?? "md"}
                        onChange={(value) =>
                          value && onFieldChange(field.id, "size", value)
                        }
                        data={[
                          { value: "xxl", label: "XXL" },
                          { value: "xl", label: "XL" },
                          { value: "lg", label: t("formBuilder.fields.sizeLarge") },
                          { value: "md", label: t("formBuilder.fields.sizeMedium") },
                          { value: "sm", label: t("formBuilder.fields.sizeSmall") },
                        ]}
                      />
                      {onTranslationChange && onOptionTranslationChange && (
                        <FieldTranslationPanel
                          field={field}
                          primaryLanguage={primaryLanguage}
                          translation={EventForm.getFieldTranslation(
                            translations,
                            field.id,
                          )}
                          onTranslationChange={onTranslationChange}
                          onOptionTranslationChange={onOptionTranslationChange}
                        />
                      )}
                      {onFieldRulesChange && (
                        <FieldLogicPanel
                          form={logicFields}
                          fieldId={field.id}
                          initial={EventForm.getRuleSlots(field)}
                          onSave={(slots) =>
                            onFieldRulesChange(field.id, slots)
                          }
                        />
                      )}
                      <div className="pt-4">
                        <Button
                          onClick={() => onRemoveField(field.id)}
                          variant="outline"
                          color="red"
                          type="button"
                          data-testid="field-remove"
                        >
                          <LucideTrash size="1rem" />
                          {t("common.buttons.remove")}
                        </Button>
                      </div>
                    </div>
                  </div>
                </SortableItem>
              );
            }

            return (
              <SortableItem id={field.id} key={field.id}>
                <div
                  className="space-y-4 bg-muted/50 p-4 rounded-lg border"
                  data-testid="field-card"
                  data-field-id={field.id}
                  data-field-name={field.name ?? ""}
                  data-field-type={field.fieldType ?? field.inputType}
                  data-input-type={field.inputType}
                >
                  <div className="w-full space-y-2">
                    <h3 className="text-lg font-bold">{headingFor(field)}</h3>
                    <Input
                      label={t("formBuilder.fields.name")}
                      value={field.name}
                      onChange={(e) =>
                        onFieldChange(field.id, "name", e.currentTarget.value)
                      }
                      error={nameErrorMessage}
                    />
                    <Input
                      label={t("formBuilder.fields.descriptionOptional")}
                      value={field.description}
                      onChange={(e) =>
                        onFieldChange(
                          field.id,
                          "description",
                          e.currentTarget.value,
                        )
                      }
                    />
                    <p className="text-muted-foreground text-sm">
                      {t("formBuilder.fields.type", { type: field.inputType })}
                    </p>

                    {/* IF the field type is medicine, then show the textarea for medication options the doctor can choose from. This is optional. */}
                    <If show={field.fieldType === "medicine"}>
                      <Textarea
                        rows={4}
                        value={field.options?.join("; ") || " "}
                        onChange={(e) =>
                          onFieldOptionChange(
                            field.id,
                            e.currentTarget.value
                              .replaceAll("  ", " ")
                              .split(";"),
                            // Filtering is ideal to remove empty strings but prevents entry of semi colon. Have to do trims and filters in the submission
                            // .map((opt) => opt.trim()),
                            // .filter((option) => option.trim() !== ""),
                          )
                        }
                        label={t("formBuilder.fields.medicationOptions")}
                        placeholder={t(
                          "formBuilder.fields.medicationOptionsPlaceholder",
                        )}
                      />
                    </If>

                    {/* IF the field type is a select, dropdown, checkbox, or radio, then show the options input */}
                    <If
                      show={
                        ["select", "dropdown", "checkbox", "radio"].includes(
                          field.inputType,
                        ) && field.fieldType !== "diagnosis"
                      }
                    >
                      <div className="py-4">
                        <p className="text-sm">
                          {t("formBuilder.fields.addOptions")}
                        </p>
                        <CreatableSelect
                          value={field.options}
                          isMulti
                          isSearchable
                          onChange={(newValue, _) =>
                            onFieldOptionChange(field.id, newValue)
                          }
                          name="colors"
                          options={fieldOptionsUnion(
                            yesNoOptions,
                            field.options || [],
                          )}
                        />
                      </div>
                    </If>

                    {/* IF the field is a diagnosis field, ask if this result should be promoted to the patient chart within the patient problems */}
                    <If show={field.fieldType === "diagnosis"}>
                      <Checkbox
                        value={
                          (field as EventForm.DiagnosisField2).addToProblems
                            ? "on"
                            : "off"
                        }
                        checked={
                          (field as EventForm.DiagnosisField2).addToProblems ===
                          true
                        }
                        onClick={(e) => {
                          onFieldChange(
                            field.id,
                            "addToProblems",
                            // Toggle: `value` carries the pre-click state
                            e.currentTarget.value === "off",
                          );
                        }}
                        label={t("formBuilder.fields.recordProblems")}
                      />
                    </If>

                    {field.inputType === "number" && (
                      <Checkbox
                        onClick={(e) =>
                          onFieldUnitChange(
                            field.id,
                            e.currentTarget.value === "on"
                              ? listToFieldOptions(measurementOptions)
                              : false,
                          )
                        }
                        value={
                          field.units && field.units.length > 0 ? "on" : "off"
                        }
                        label={t("formBuilder.fields.hasUnits")}
                      />
                    )}

                    {field.inputType === "select" && (
                      <Checkbox
                        onClick={(e) =>
                          onFieldChange(
                            field.id,
                            "multi",
                            e.currentTarget.value === "on" ? false : true,
                          )
                        }
                        value={field.multi ? "on" : "off"}
                        checked={field.multi}
                        label={t("formBuilder.fields.multipleOptions")}
                      />
                    )}

                    {field.fieldType === "file" && (
                      <FileItemsConfiguration
                        field={field}
                        onFieldChange={onFieldChange}
                      />
                    )}

                    <Checkbox
                      onCheckedChange={(checked) =>
                        onFieldChange(field.id, "required", checked)
                      }
                      checked={field.required}
                      label={t("formBuilder.fields.requiredField")}
                    />

                    {onTranslationChange && onOptionTranslationChange && (
                      <FieldTranslationPanel
                        field={field}
                        primaryLanguage={primaryLanguage}
                        translation={EventForm.getFieldTranslation(
                          translations,
                          field.id,
                        )}
                        onTranslationChange={onTranslationChange}
                        onOptionTranslationChange={onOptionTranslationChange}
                      />
                    )}
                    {onFieldRulesChange && (
                      <FieldLogicPanel
                        form={logicFields}
                        fieldId={field.id}
                        initial={EventForm.getRuleSlots(field)}
                        onSave={(slots) => onFieldRulesChange(field.id, slots)}
                      />
                    )}

                    <div className="pt-4">
                      <Button
                        onClick={() => onRemoveField(field.id)}
                        variant="outline"
                        color="red"
                        type="button"
                        data-testid="field-remove"
                      >
                        <LucideTrash size="1rem" />
                        {t("common.buttons.remove")}
                      </Button>
                    </div>
                  </div>
                </div>
              </SortableItem>
            );
          })}
        </SortableContext>
      </div>
    </DndContext>
  );
}

/**
 * Item-count settings for a file field. The count inputs only appear once the
 * field accepts multiple files — a single-file field has no bounds to author,
 * and the renderers pin it to exactly one regardless of what is stored.
 */
function FileItemsConfiguration({
  field,
  onFieldChange,
}: {
  field: EventForm.FileField2;
  onFieldChange: InputConfigProps["onFieldChange"];
}) {
  const { t } = useAppTranslation();
  const applyBounds = (change: { minItems?: number; maxItems?: number }) => {
    const bounds = EventForm.withFileItemBounds(field, change);
    onFieldChange(field.id, "minItems", bounds.minItems);
    onFieldChange(field.id, "maxItems", bounds.maxItems);
  };

  // `Number("")` is 0, which the bounds helper would take as a real edit. NaN
  // instead leaves the value alone while the author is mid-retype.
  const parseCount = (raw: string): number =>
    raw.trim() === "" ? Number.NaN : Number(raw);

  return (
    <div className="flex flex-col gap-2">
      <Checkbox
        onCheckedChange={(checked) =>
          onFieldChange(field.id, "multiple", checked === true)
        }
        checked={field.multiple}
        label={t("formBuilder.fields.allowMultipleFiles")}
        data-testid="file-multiple"
      />

      <If show={field.multiple}>
        <div className="flex gap-3">
          <Input
            label={t("formBuilder.fields.minimumFiles")}
            type="number"
            min={0}
            max={EventForm.FILE_FIELD_ITEMS_MAX}
            value={String(field.minItems)}
            onChange={(e) =>
              applyBounds({ minItems: parseCount(e.currentTarget.value) })
            }
            data-testid="file-min-items"
          />
          <Input
            label={t("formBuilder.fields.maximumFiles")}
            type="number"
            min={1}
            max={EventForm.FILE_FIELD_ITEMS_MAX}
            value={String(field.maxItems)}
            onChange={(e) =>
              applyBounds({ maxItems: parseCount(e.currentTarget.value) })
            }
            data-testid="file-max-items"
          />
        </div>
      </If>
    </div>
  );
}

function SortableItem(props: { id: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id: props.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes}>
      <div
        {...listeners}
        className="flex items-center content-center justify-center cursor-move -mb-2"
      >
        <LucideGripHorizontal
          className="text-muted-foreground self-center"
          color="var(--foreground)"
          size="1rem"
        />
      </div>
      {props.children}
    </div>
  );
}
