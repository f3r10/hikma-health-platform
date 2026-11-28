/**
 * Regenerates packages/ecuador/data/dpa.json from the official
 * Organización Territorial Parroquial feature service.
 *
 * Source: Comité Nacional de Límites Internos (CONALI), Ministerio de
 * Gobierno del Ecuador. Layer OT_PARROQUIAL_17072026 (17 July 2026),
 * republished by the Servicio Nacional de Gestión de Riesgos y Emergencias.
 * Catalog: https://www.datosabiertos.gob.ec/dataset/organizacion-territorial-parroquial
 *
 * These are the official DPA codes (dpa_provin / dpa_canton / dpa_parroq)
 * used by INEC. The layer is one row per cabecera cantonal or parroquia
 * rural. INEC's Clasificador Geográfico Estadístico lists urban parroquias
 * as statistical subdivisions of the cabecera; they are not separate
 * circumscriptions here and this script does not invent them.
 *
 * Usage: node packages/ecuador/scripts/fetch-dpa.mjs
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const LAYER_URL =
  "https://sgrportal.gestionderiesgos.gob.ec/server/rest/services/Hosted/OT_PARROQUIAL_17072026/FeatureServer/0/query";

const SOURCE = {
  title: "Organización Territorial Parroquial",
  authority:
    "Comité Nacional de Límites Internos (CONALI), Ministerio de Gobierno del Ecuador",
  distributor: "Servicio Nacional de Gestión de Riesgos y Emergencias",
  layer: "Hosted/OT_PARROQUIAL_17072026",
  versionDate: "2026-07-17",
  dpaYear: "2026",
  url: "https://sgrportal.gestionderiesgos.gob.ec/server/rest/services/Hosted/OT_PARROQUIAL_17072026/FeatureServer/0",
  catalog:
    "https://www.datosabiertos.gob.ec/dataset/organizacion-territorial-parroquial",
  license: "CC BY",
  note: "Official political-administrative division: provincia, cantón, parroquia (cabecera cantonal or parroquia rural). Codes match the INEC DPA (dpa_provin, dpa_canton, dpa_parroq). Urban parroquias in the INEC Clasificador Geográfico Estadístico are subdivisions of the cabecera and are not separate rows.",
};

const PAGE = 1000;

async function fetchPage(offset) {
  const url = new URL(LAYER_URL);
  url.searchParams.set("where", "1=1");
  url.searchParams.set(
    "outFields",
    "dpa_parroq,dpa_despar,dpa_canton,dpa_descan,dpa_provin,dpa_despro,txt,dpa_anio",
  );
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("orderByFields", "dpa_parroq");
  url.searchParams.set("resultRecordCount", String(PAGE));
  url.searchParams.set("resultOffset", String(offset));
  url.searchParams.set("f", "json");
  const response = await fetch(url, {
    headers: { "User-Agent": "hikma-health-dpa-fetch" },
  });
  if (!response.ok) {
    throw new Error(`DPA query failed: HTTP ${response.status}`);
  }
  const body = await response.json();
  if (body.error) {
    throw new Error(`DPA query error: ${JSON.stringify(body.error)}`);
  }
  return body.features ?? [];
}

function kindOf(txt) {
  const value = String(txt ?? "").trim().toUpperCase();
  if (value === "CABECERA CANTONAL") return "cabecera";
  if (value === "PARROQUIA RURAL") return "rural";
  if (value === "ZONA EN ESTUDIO" || value === "NO APLICA") return "study";
  throw new Error(`Unexpected parroquia kind: ${txt}`);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const rows = [];
for (let offset = 0; ; offset += PAGE) {
  const page = await fetchPage(offset);
  rows.push(...page);
  if (page.length < PAGE) break;
}

const provinces = new Map();
const seenParishes = new Set();

for (const feature of rows) {
  const attr = feature.attributes ?? {};
  const parishCode = String(attr.dpa_parroq ?? "").trim();
  const cantonCode = String(attr.dpa_canton ?? "").trim();
  const provinceCode = String(attr.dpa_provin ?? "").trim();
  const parishName = String(attr.dpa_despar ?? "").trim();
  const cantonName = String(attr.dpa_descan ?? "").trim();
  const provinceName = String(attr.dpa_despro ?? "").trim();

  // The source layer includes a non-coded polygon ("ISLA"). Skip it.
  // Every real circumscription is zero-padded digits.
  if (!/^\d{6}$/.test(parishCode)) continue;
  assert(/^\d{4}$/.test(cantonCode), `Bad canton code ${cantonCode}`);
  assert(/^\d{2}$/.test(provinceCode), `Bad province code ${provinceCode}`);
  assert(parishCode.startsWith(cantonCode), `${parishCode} is not in canton ${cantonCode}`);
  assert(cantonCode.startsWith(provinceCode), `${cantonCode} is not in province ${provinceCode}`);
  assert(parishName && cantonName && provinceName, `Missing name for ${parishCode}`);
  assert(!seenParishes.has(parishCode), `Duplicate parroquia code ${parishCode}`);
  seenParishes.add(parishCode);

  let province = provinces.get(provinceCode);
  if (!province) {
    province = { code: provinceCode, name: provinceName, cantons: new Map() };
    provinces.set(provinceCode, province);
  } else if (province.name !== provinceName) {
    throw new Error(
      `Province ${provinceCode} renamed from ${province.name} to ${provinceName}`,
    );
  }

  let canton = province.cantons.get(cantonCode);
  if (!canton) {
    canton = { code: cantonCode, name: cantonName, parishes: [] };
    province.cantons.set(cantonCode, canton);
  } else if (canton.name !== cantonName) {
    throw new Error(
      `Canton ${cantonCode} renamed from ${canton.name} to ${cantonName}`,
    );
  }

  canton.parishes.push({
    code: parishCode,
    name: parishName,
    kind: kindOf(attr.txt),
  });
}

const provinceList = [...provinces.values()]
  .sort((a, b) => a.code.localeCompare(b.code))
  .map((province) => ({
    code: province.code,
    name: province.name,
    cantons: [...province.cantons.values()]
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((canton) => ({
        code: canton.code,
        name: canton.name,
        parishes: canton.parishes.sort((a, b) => a.code.localeCompare(b.code)),
      })),
  }));

const cantonCount = provinceList.reduce((n, p) => n + p.cantons.length, 0);
const parishCount = provinceList.reduce(
  (n, p) => n + p.cantons.reduce((m, c) => m + c.parishes.length, 0),
  0,
);

assert(provinceList.length >= 24, `Expected at least 24 provinces, got ${provinceList.length}`);
assert(cantonCount >= 200, `Expected at least 200 cantons, got ${cantonCount}`);
assert(parishCount >= 1000, `Expected at least 1000 parishes, got ${parishCount}`);
assert(
  provinceList.some((p) => p.code === "17" && p.name.includes("PICHINCHA")),
  "Pichincha (17) missing",
);
assert(
  provinceList
    .find((p) => p.code === "17")
    ?.cantons.some(
      (c) =>
        c.code === "1701" &&
        c.parishes.some((parish) => parish.code === "170150"),
    ),
  "Quito cabecera 170150 missing",
);

const document = {
  source: { ...SOURCE, retrieved: new Date().toISOString().slice(0, 10), rows: parishCount },
  provinces: provinceList,
};

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "dpa.json");
writeFileSync(out, JSON.stringify(document));
console.log(
  `Wrote ${out}: ${provinceList.length} provinces, ${cantonCount} cantons, ${parishCount} parishes`,
);
