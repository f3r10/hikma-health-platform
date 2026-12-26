/**
 * Ecuadorian cédula (natural person), módulo 10.
 *
 * 10 digits. Province code (first two) is 01–24 or 30. The third digit is
 * below 6. The check digit is módulo 10 with coefficients 2,1,2,1,2,1,2,1,2:
 * each product of 10 or more is reduced by 9, the nine products are summed,
 * and the check digit is (10 - sum mod 10) mod 10.
 */

const COEFFICIENTS = [2, 1, 2, 1, 2, 1, 2, 1, 2];

const PROVINCE_CODES = new Set([
  "01", "02", "03", "04", "05", "06", "07", "08", "09", "10",
  "11", "12", "13", "14", "15", "16", "17", "18", "19", "20",
  "21", "22", "23", "24", "30",
]);

const MESSAGES = {
  en: {
    length: "A cédula must be 10 digits.",
    province: "The cédula province code must be 01–24 or 30.",
    third_digit: "The third digit of a cédula must be below 6.",
    check_digit: "The cédula check digit is not valid.",
  },
  es: {
    length: "La cédula debe tener 10 dígitos.",
    province: "El código de provincia de la cédula debe ser 01–24 o 30.",
    third_digit: "El tercer dígito de la cédula debe ser menor que 6.",
    check_digit: "El dígito verificador de la cédula no es válido.",
  },
};

function digitsOf(input) {
  return String(input ?? "").replace(/[\s-]/g, "");
}

function checkDigit(firstNine) {
  let sum = 0;
  for (let i = 0; i < 9; i += 1) {
    let product = Number(firstNine[i]) * COEFFICIENTS[i];
    if (product >= 10) product -= 9;
    sum += product;
  }
  return (10 - (sum % 10)) % 10;
}

export function validateCedula(input) {
  const digits = digitsOf(input);
  if (!/^\d{10}$/.test(digits)) return { ok: false, code: "length" };
  if (!PROVINCE_CODES.has(digits.slice(0, 2))) {
    return { ok: false, code: "province" };
  }
  if (Number(digits[2]) >= 6) return { ok: false, code: "third_digit" };
  if (checkDigit(digits.slice(0, 9)) !== Number(digits[9])) {
    return { ok: false, code: "check_digit" };
  }
  return { ok: true };
}

/**
 * Build a synthetic cédula. `serial` is the six digits after the province
 * and third digit. Tests use this instead of any real person's number.
 */
export function generateCedula(options = {}) {
  const province = String(options.province ?? "17").padStart(2, "0");
  if (!PROVINCE_CODES.has(province)) {
    throw new Error(`Cannot generate a cédula for province ${province}`);
  }
  const third = options.thirdDigit ?? 5;
  if (!Number.isInteger(third) || third < 0 || third > 5) {
    throw new Error("thirdDigit must be an integer from 0 to 5");
  }
  const serial = String(options.serial ?? "000000");
  if (!/^\d{6}$/.test(serial)) throw new Error("serial must be 6 digits");
  const body = `${province}${third}${serial}`;
  return body + String(checkDigit(body));
}

export function normalizeDocumentType(value) {
  const stripped = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/á/g, "a")
    .replace(/é/g, "e")
    .replace(/í/g, "i")
    .replace(/ó/g, "o")
    .replace(/ú/g, "u");
  if (stripped === "cedula") return "cedula";
  if (stripped === "pasaporte" || stripped === "passport") return "pasaporte";
  return stripped;
}

/** Null when the value is not a cédula, including passports. */
export function identityDocumentError(documentType, number) {
  if (normalizeDocumentType(documentType) !== "cedula") return null;
  const result = validateCedula(number);
  return result.ok ? null : result.code;
}

export function identityDocumentMessage(documentType, number, language = "en") {
  const code = identityDocumentError(documentType, number);
  if (!code) return null;
  const table = MESSAGES[language] ?? MESSAGES.en;
  return table[code];
}

/**
 * Nurse intake: a 10-digit value is a cédula and must pass módulo 10.
 * Any other non-empty value is accepted as a passport.
 */
export function classifyIdentityNumber(number) {
  const raw = String(number ?? "").trim();
  if (!raw) {
    return { kind: "empty", type: "", value: "", error: "required" };
  }
  const digits = digitsOf(raw);
  if (/^\d{10}$/.test(digits)) {
    const result = validateCedula(digits);
    return {
      kind: "cedula",
      type: "cedula",
      value: digits,
      error: result.ok ? null : result.code,
    };
  }
  return { kind: "passport", type: "pasaporte", value: raw, error: null };
}
