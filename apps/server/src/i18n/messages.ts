export type MessageTree = {
  [key: string]: string | MessageTree;
};

/** Widen literal catalogs so Spanish strings type-check against English keys. */
export type DeepString<T> = T extends string
  ? string
  : T extends readonly unknown[]
    ? { [K in keyof T]: DeepString<T[K]> }
    : { [K in keyof T]: DeepString<T[K]> };

export const collectMessages = (
  node: unknown,
  prefix = "",
): Map<string, string> => {
  const out = new Map<string, string>();
  if (typeof node === "string") {
    if (prefix) out.set(prefix, node);
    return out;
  }
  if (Array.isArray(node)) {
    throw new Error(
      `Translation catalogs must be nested objects, not arrays (${prefix || "root"})`,
    );
  }
  if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      const next = prefix ? `${prefix}.${key}` : key;
      for (const [path, message] of collectMessages(value, next)) {
        out.set(path, message);
      }
    }
  }
  return out;
};
