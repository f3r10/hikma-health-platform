/**
 * Build Hikma `events.form_data` in the same shape mobile writes, so a
 * consultation saved on the web station syncs without a schema change.
 *
 * Mobile stores one object per field:
 * `{ fieldId, fieldType, inputType, name, value }`.
 * Diagnosis and medicine values are arrays; multi-select is joined with `"; "`.
 */

import { safeJSONParse } from "@/lib/utils";

/** Same separator mobile uses in `joinMultiValues`. */
export const EVENT_MULTI_SEPARATOR = "; ";

export type EventFormFieldOption = {
  id?: string;
  label: string;
  value: string;
};

export type EventFormField = {
  id: string;
  name: string;
  description?: string;
  required?: boolean;
  fieldType: string;
  inputType?: string;
  length?: string;
  multi?: boolean;
  options?: Array<EventFormFieldOption | string>;
  content?: string;
  size?: string;
  addToProblems?: boolean;
};

export type EventFormDataItem = {
  fieldId: string;
  fieldType: string;
  inputType: string;
  name: string;
  value: unknown;
};

export type ICDEntry = { code: string; desc: string };

export type MedicineEntry = {
  id: string;
  name: string;
  route: string;
  form: string;
  frequency: number;
  intervals: number;
  dose: number;
  doseUnits: string;
  duration: number;
  durationUnits: string;
};

const DISPLAY_ONLY = new Set(["text", "separator"]);

export function isDisplayOnlyField(field: { fieldType: string }): boolean {
  return DISPLAY_ONLY.has(field.fieldType);
}

export function joinEventMultiValues(values: string[]): string {
  return values.join(EVENT_MULTI_SEPARATOR);
}

export function splitEventMultiValues(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map(String).filter(Boolean);
  }
  if (typeof raw !== "string" || raw.length === 0) return [];
  return raw.split(EVENT_MULTI_SEPARATOR).filter(Boolean);
}

function asOption(option: EventFormFieldOption | string): EventFormFieldOption {
  if (typeof option === "string") {
    return { label: option, value: option };
  }
  return {
    id: option.id,
    label: option.label ?? option.value,
    value: option.value ?? option.label,
  };
}

export function fieldOptions(field: EventFormField): EventFormFieldOption[] {
  if (!Array.isArray(field.options)) return [];
  return field.options.map(asOption);
}

/**
 * Normalise `event_forms.form_fields` from storage, including older rows
 * that stored the array as a JSON string or used `inputType: "textarea"`.
 */
export function normalizeEventFormFields(raw: unknown): EventFormField[] {
  let data: unknown = raw;
  if (typeof raw === "string") {
    data = safeJSONParse(raw, []);
  }
  if (!Array.isArray(data)) return [];

  return data
    .filter((field) => field && typeof field === "object")
    .map((field) => {
      const row = field as Record<string, unknown>;
      let inputType =
        typeof row.inputType === "string" ? row.inputType : undefined;
      let length = typeof row.length === "string" ? row.length : undefined;
      if (inputType === "textarea") {
        inputType = "text";
        length = "long";
      }
      return {
        id: String(row.id ?? ""),
        name: String(row.name ?? ""),
        description:
          typeof row.description === "string" ? row.description : undefined,
        required: Boolean(row.required),
        fieldType: String(row.fieldType ?? "free-text"),
        inputType,
        length,
        multi: Boolean(row.multi),
        options: Array.isArray(row.options)
          ? (row.options as Array<EventFormFieldOption | string>)
          : undefined,
        content: typeof row.content === "string" ? row.content : undefined,
        size: typeof row.size === "string" ? row.size : undefined,
        addToProblems: row.addToProblems === true,
      };
    })
    .filter((field) => field.id.length > 0);
}

function primitiveValue(value: unknown): unknown {
  if (value === undefined || value === null) return "";
  return value;
}

function diagnosisValue(value: unknown): ICDEntry[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry) => entry && typeof entry === "object")
    .map((entry) => {
      const row = entry as Record<string, unknown>;
      return {
        code: String(row.code ?? ""),
        desc: String(row.desc ?? row.description ?? ""),
      };
    })
    .filter((entry) => entry.code.length > 0 || entry.desc.length > 0);
}

function medicineValue(value: unknown): MedicineEntry[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry) => entry && typeof entry === "object")
    .map((entry) => {
      const row = entry as Record<string, unknown>;
      return {
        id: String(row.id ?? ""),
        name: String(row.name ?? ""),
        route: String(row.route ?? "oral"),
        form: String(row.form ?? "tablet"),
        frequency: Number(row.frequency ?? 1) || 1,
        intervals: Number(row.intervals ?? 1) || 1,
        dose: Number(row.dose ?? 0) || 0,
        doseUnits: String(row.doseUnits ?? "mg"),
        duration: Number(row.duration ?? 1) || 1,
        durationUnits: String(row.durationUnits ?? "days"),
      };
    })
    .filter((entry) => entry.name.length > 0);
}

function dateValue(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === "string" && value.length > 0) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
    return value;
  }
  return "";
}

function optionsValue(field: EventFormField, value: unknown): unknown {
  if (field.multi || field.inputType === "checkbox") {
    if (Array.isArray(value)) {
      return joinEventMultiValues(value.map(String).filter(Boolean));
    }
    if (typeof value === "string") return value;
    return "";
  }
  return primitiveValue(value);
}

/**
 * Convert filled field values (keyed by field id) into the mobile
 * `form_data` array. Display-only fields are omitted, matching mobile.
 */
export function buildEventFormData(
  fields: EventFormField[],
  values: Record<string, unknown>,
): EventFormDataItem[] {
  const items: EventFormDataItem[] = [];

  for (const field of fields) {
    if (isDisplayOnlyField(field)) continue;

    if (field.fieldType === "diagnosis") {
      items.push({
        fieldId: field.id,
        fieldType: "diagnosis",
        inputType: "input-group",
        name: field.name,
        value: diagnosisValue(values[field.id]),
      });
      continue;
    }

    if (field.fieldType === "medicine") {
      items.push({
        fieldId: field.id,
        fieldType: "medicine",
        inputType: "input-group",
        name: field.name,
        value: medicineValue(values[field.id]),
      });
      continue;
    }

    if (field.fieldType === "file" || field.inputType === "file") {
      const raw = values[field.id];
      items.push({
        fieldId: field.id,
        fieldType: field.fieldType,
        inputType: "file",
        name: field.name,
        value: Array.isArray(raw) ? raw : [],
      });
      continue;
    }

    let value: unknown = values[field.id];
    if (field.fieldType === "date") {
      value = dateValue(value);
    } else if (field.fieldType === "options") {
      value = optionsValue(field, value);
    } else if (field.fieldType === "binary") {
      value = value === true || value === "true" || value === "yes";
    } else if (
      field.fieldType === "free-text" &&
      field.inputType === "number"
    ) {
      if (value === "" || value === undefined || value === null) {
        value = "";
      } else {
        const n = Number(value);
        value = Number.isNaN(n) ? String(value) : n;
      }
    } else {
      value = primitiveValue(value);
    }

    items.push({
      fieldId: field.id,
      fieldType: field.fieldType,
      inputType: field.inputType ?? "text",
      name: field.name,
      value,
    });
  }

  return items;
}

function isBlankValue(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim().length === 0;
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/** Names of required fields that still have no usable value. */
export function missingRequiredEventFields(
  fields: EventFormField[],
  values: Record<string, unknown>,
): string[] {
  const missing: string[] = [];
  for (const field of fields) {
    if (!field.required || isDisplayOnlyField(field)) continue;
    if (field.fieldType === "binary") continue;
    if (isBlankValue(values[field.id])) missing.push(field.name);
  }
  return missing;
}

export function formatFormDataValue(item: EventFormDataItem): string {
  if (item.fieldType === "diagnosis" && Array.isArray(item.value)) {
    return (item.value as ICDEntry[])
      .map((entry) =>
        entry.code && entry.desc
          ? `${entry.desc} (${entry.code})`
          : entry.desc || entry.code,
      )
      .filter(Boolean)
      .join(", ");
  }
  if (item.fieldType === "medicine" && Array.isArray(item.value)) {
    return (item.value as MedicineEntry[])
      .map((entry) => entry.name)
      .filter(Boolean)
      .join(", ");
  }
  if (item.fieldType === "date" && typeof item.value === "string") {
    return item.value.slice(0, 10);
  }
  if (typeof item.value === "boolean") return item.value ? "yes" : "no";
  if (typeof item.value === "string" || typeof item.value === "number") {
    return String(item.value);
  }
  return "";
}

/** Rebuild editor values from a saved `events.form_data` array. */
export function eventFormValuesFromFormData(
  formData: unknown,
): Record<string, unknown> {
  const items = Array.isArray(formData)
    ? formData
    : safeJSONParse<EventFormDataItem[]>(formData, []);
  const values: Record<string, unknown> = {};
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const row = item as EventFormDataItem;
    if (!row.fieldId) continue;
    values[row.fieldId] = row.value;
  }
  return values;
}

export function summarizeFormData(formData: unknown): string {
  const items = Array.isArray(formData)
    ? formData
    : safeJSONParse<EventFormDataItem[]>(formData, []);
  const parts: string[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const row = item as EventFormDataItem;
    const formatted = formatFormDataValue(row);
    if (!formatted) continue;
    parts.push(
      row.fieldType === "diagnosis" ? formatted : `${row.name}: ${formatted}`,
    );
  }
  return parts.join(" · ");
}
