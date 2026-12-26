/** One-decimal BMI for station screens. Null when height or weight is missing. */
export function displayBmi(
  storedBmi: unknown,
  heightCm: unknown,
  weightKg: unknown,
): number | null {
  const stored = positiveNumber(storedBmi);
  if (stored != null) return Number(stored.toFixed(1));

  const height = positiveNumber(heightCm);
  const weight = positiveNumber(weightKg);
  if (height == null || weight == null) return null;
  return Number((weight / (height / 100) ** 2).toFixed(1));
}

function positiveNumber(value: unknown): number | null {
  const numeric =
    typeof value === "string"
      ? value.trim() === ""
        ? null
        : Number(value)
      : value;
  if (typeof numeric !== "number" || !Number.isFinite(numeric) || numeric <= 0) {
    return null;
  }
  return numeric;
}
