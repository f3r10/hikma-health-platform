/**
 * Standard Ecuador MSP / INEC self-identification list used on the nurse
 * intake form. Stored values are stable codes, not the display labels.
 */

export const ETHNICITY_COLUMN = "ethnicity";
export const ETHNICITY_FIELD_ID = "c0ec0005-ec0a-4000-8000-000000000005";

export const ECUADOR_ETHNICITY_OPTIONS = [
  { code: "indigena", es: "Indígena", en: "Indigenous", ar: "السكان الأصليون" },
  {
    code: "afroecuatoriano",
    es: "Afroecuatoriano/a",
    en: "Afro-Ecuadorian",
    ar: "أفروإكوادوري",
  },
  { code: "negro", es: "Negro/a", en: "Black", ar: "أسود" },
  { code: "mulato", es: "Mulato/a", en: "Mulatto", ar: "مولاتو" },
  { code: "montubio", es: "Montubio/a", en: "Montubio", ar: "مونتوبيو" },
  { code: "mestizo", es: "Mestizo/a", en: "Mestizo", ar: "مستيزو" },
  { code: "blanco", es: "Blanco/a", en: "White", ar: "أبيض" },
  { code: "otro", es: "Otro", en: "Other", ar: "آخر" },
];

const CODES = new Set(ECUADOR_ETHNICITY_OPTIONS.map((option) => option.code));

export function isEcuadorEthnicity(value) {
  return typeof value === "string" && CODES.has(value);
}

export function ethnicityLabel(code, language = "es") {
  const option = ECUADOR_ETHNICITY_OPTIONS.find((item) => item.code === code);
  if (!option) return String(code ?? "");
  if (language === "en") return option.en;
  if (language === "ar") return option.ar;
  return option.es;
}
