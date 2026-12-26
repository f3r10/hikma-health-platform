import { describe, expect, it } from "vitest";
import {
  buildEventFormData,
  missingRequiredEventFields,
  normalizeEventFormFields,
  summarizeFormData,
} from "@/lib/event-form-data";

const fields = normalizeEventFormFields([
  {
    id: "dx",
    name: "Diagnóstico",
    fieldType: "diagnosis",
    inputType: "select",
  },
  {
    id: "notes",
    name: "Motivo",
    fieldType: "free-text",
    inputType: "text",
    length: "long",
  },
  {
    id: "weight",
    name: "Peso",
    fieldType: "free-text",
    inputType: "number",
  },
  {
    id: "plan",
    name: "Plan",
    fieldType: "options",
    inputType: "select",
    options: [
      { label: "Alta", value: "alta" },
      { label: "Control", value: "control" },
    ],
  },
  {
    id: "onset",
    name: "Inicio",
    fieldType: "date",
    inputType: "date",
  },
  {
    id: "symptoms",
    name: "Síntomas",
    fieldType: "options",
    inputType: "checkbox",
    multi: true,
    options: [
      { label: "Fiebre", value: "fiebre" },
      { label: "Tos", value: "tos" },
    ],
  },
  {
    id: "pregnant",
    name: "Embarazo",
    fieldType: "binary",
    inputType: "checkbox",
  },
  {
    id: "heading",
    name: "Encabezado",
    fieldType: "text",
    content: "Consulta",
  },
]);

describe("event form_data builder", () => {
  it("normalizes textarea fields and skips display-only rows", () => {
    const normalized = normalizeEventFormFields([
      {
        id: "story",
        name: "Historia",
        fieldType: "free-text",
        inputType: "textarea",
      },
    ]);
    expect(normalized[0]?.inputType).toBe("text");
    expect(normalized[0]?.length).toBe("long");
    expect(fields.some((field) => field.fieldType === "text")).toBe(true);
  });

  it("saves diagnosis, text, number, select, and date values in the mobile form_data shape", () => {
    const formData = buildEventFormData(fields, {
      dx: [{ code: "BA00", desc: "Hipertensión esencial" }],
      notes: "Cefalea de dos días",
      weight: 64,
      plan: "control",
      onset: "2026-12-25",
      symptoms: ["fiebre", "tos"],
      pregnant: false,
    });

    expect(formData.find((item) => item.fieldType === "text")).toBeUndefined();
    expect(formData).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fieldId: "dx",
          fieldType: "diagnosis",
          inputType: "input-group",
          name: "Diagnóstico",
          value: [{ code: "BA00", desc: "Hipertensión esencial" }],
        }),
        expect.objectContaining({
          fieldId: "notes",
          fieldType: "free-text",
          name: "Motivo",
          value: "Cefalea de dos días",
        }),
        expect.objectContaining({
          fieldId: "weight",
          inputType: "number",
          value: 64,
        }),
        expect.objectContaining({
          fieldId: "plan",
          fieldType: "options",
          value: "control",
        }),
        expect.objectContaining({
          fieldId: "symptoms",
          value: "fiebre; tos",
        }),
        expect.objectContaining({
          fieldId: "pregnant",
          fieldType: "binary",
          value: false,
        }),
      ]),
    );

    const onset = formData.find((item) => item.fieldId === "onset");
    expect(typeof onset?.value).toBe("string");
    expect(String(onset?.value)).toContain("2026-12-25");
    expect(summarizeFormData(formData)).toContain("Hipertensión esencial");
    expect(summarizeFormData(formData)).toContain("Inicio: 2026-12-25");
  });

  it("keeps addToProblems and reports missing required diagnosis values", () => {
    const normalized = normalizeEventFormFields([
      {
        id: "dx",
        name: "Diagnóstico",
        fieldType: "diagnosis",
        inputType: "select",
        required: true,
        addToProblems: true,
      },
    ]);
    expect(normalized[0]?.addToProblems).toBe(true);
    expect(missingRequiredEventFields(normalized, {})).toEqual(["Diagnóstico"]);
    expect(
      missingRequiredEventFields(normalized, {
        dx: [{ code: "BA00", desc: "Essential hypertension" }],
      }),
    ).toEqual([]);
  });
});
