import * as XLSX from "xlsx";

export type CriticalSpareStatus = "SUFFICIENT" | "BELOW MINIMUM" | "ROB NOT UPDATED" | "N/A";

export type CriticalSpareItem = {
  id: string;
  groupNumber: string;
  equipment: string;
  component: string;
  spare: string;
  minimumStock: number | null;
  rob: number | null;
  robLabel: string;
  unit: string;
  remarks: string;
};

export type ParsedCriticalSpareReport = {
  vesselName: string;
  vesselType: string;
  updateDate: string | null;
  documentNumber: string;
  revision: string;
  sheetName: string;
  sourceFileName: string;
  items: CriticalSpareItem[];
};

export type StoredCriticalSpareReport = ParsedCriticalSpareReport & {
  reportId: string;
  importedAt: string;
};

type SheetRow = unknown[];

const DB_NAME = "bks-heri-control-critical-spares";
const DB_VERSION = 1;
const STORE_NAME = "critical_spare_reports";

function cleanText(value: unknown) {
  return value == null ? "" : String(value).replace(/\s+/g, " ").trim();
}

function normalize(value: unknown) {
  return cleanText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function numeric(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const text = cleanText(value).replace(",", ".");
  if (!text || /^n\/?a$/i.test(text)) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function dateToIso(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(
      value.getDate(),
    ).padStart(2, "0")}`;
  }
  if (typeof value === "number" && value > 20_000) {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86_400_000);
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(
      date.getUTCDate(),
    ).padStart(2, "0")}`;
  }
  const text = cleanText(value);
  if (!text) return null;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return null;
  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(
    parsed.getDate(),
  ).padStart(2, "0")}`;
}

function metadataValue(rows: SheetRow[], label: RegExp) {
  for (const row of rows.slice(0, 12)) {
    const index = row.findIndex((value) => label.test(normalize(value)));
    if (index < 0) continue;
    const value = row
      .slice(index + 1)
      .map(cleanText)
      .find(Boolean);
    if (value) return value;
  }
  return "";
}

function findColumn(headers: SheetRow, patterns: RegExp[], fallback: number) {
  const index = headers.findIndex((value) => {
    const label = normalize(value);
    return patterns.some((pattern) => pattern.test(label));
  });
  return index >= 0 ? index : fallback;
}

function parseSheet(
  rows: SheetRow[],
  sheetName: string,
  filename: string,
): ParsedCriticalSpareReport | null {
  const headerIndex = rows.findIndex((row) => {
    const labels = row.map(normalize);
    return (
      labels.some((label) => label === "component") &&
      labels.some((label) => label === "spares" || label === "spare") &&
      labels.some((label) => label === "rob")
    );
  });
  if (headerIndex < 0) return null;

  const headers = rows[headerIndex];
  const numberCol = findColumn(headers, [/^no$/, /^number$/], 0);
  const componentCol = findColumn(headers, [/^component$/, /^machinery$/], 1);
  const spareCol = findColumn(headers, [/^spares?$/, /part description/], 2);
  const minimumCol = findColumn(headers, [/min stock/, /minimum stock/], 3);
  const robCol = findColumn(headers, [/^rob$/, /remaining on board/, /on board/], 4);
  const unitCol = findColumn(headers, [/^unit$/, /^uom$/], 5);
  const remarksCol = findColumn(headers, [/^remarks?$/, /^note/], 6);
  const items: CriticalSpareItem[] = [];
  let groupNumber = "";
  let equipment = "";

  for (const row of rows.slice(headerIndex + 1)) {
    const number = cleanText(row[numberCol]);
    const component = cleanText(row[componentCol]);
    const spare = cleanText(row[spareCol]);
    if (number && component && !spare) {
      groupNumber = number;
      equipment = component;
      continue;
    }
    if (!spare) continue;
    const robLabel = cleanText(row[robCol]);
    items.push({
      id: crypto.randomUUID(),
      groupNumber,
      equipment: equipment || component || "OTHER",
      component,
      spare,
      minimumStock: numeric(row[minimumCol]),
      rob: numeric(row[robCol]),
      robLabel,
      unit: cleanText(row[unitCol]),
      remarks: cleanText(row[remarksCol]),
    });
  }
  if (!items.length) return null;

  const vesselName =
    metadataValue(rows, /^vessel name$/) ||
    filename.replace(/\.(xlsx|xlsm|xls)$/i, "").replace(/\s*-\s*critical.*$/i, "");
  const updateRaw = metadataValue(rows, /^date update$/);
  const revisionCell = rows
    .slice(0, 12)
    .flat()
    .map(cleanText)
    .find((value) => /^rev(?:ision)?\s*:/i.test(value));
  const documentNumber = rows
    .slice(0, 4)
    .flat()
    .map(cleanText)
    .find((value) => /^m\d+-\d+\/bks\/\d{4}$/i.test(value));
  const dateCandidate = rows.slice(0, 4).flat().map(dateToIso).find(Boolean);

  return {
    vesselName,
    vesselType: metadataValue(rows, /^vessel type$/),
    updateDate: dateToIso(updateRaw) ?? dateCandidate ?? null,
    documentNumber: documentNumber ?? "",
    revision: revisionCell?.replace(/^rev(?:ision)?\s*:\s*/i, "") ?? "",
    sheetName,
    sourceFileName: filename,
    items,
  };
}

export async function parseCriticalSpareWorkbook(file: File) {
  if (!/\.(xlsx|xlsm|xls)$/i.test(file.name)) {
    throw new Error("Format file harus .xlsx, .xlsm, atau .xls");
  }
  const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
  for (const sheetName of workbook.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<SheetRow>(workbook.Sheets[sheetName], {
      header: 1,
      defval: null,
      raw: true,
    });
    const report = parseSheet(rows, sheetName, file.name);
    if (report) return report;
  }
  throw new Error(
    "Tabel Critical Spare dengan kolom Component, Spares, Min.Stock, ROB tidak ditemukan",
  );
}

export function criticalSpareStatus(item: CriticalSpareItem): CriticalSpareStatus {
  if (/^n\/?a$/i.test(item.robLabel)) return "N/A";
  if (item.rob === null) return "ROB NOT UPDATED";
  if (item.minimumStock !== null && item.rob < item.minimumStock) return "BELOW MINIMUM";
  return "SUFFICIENT";
}

export const gasAltheaSample: StoredCriticalSpareReport = {
  reportId: "sample-gas-althea",
  vesselName: "GAS ALTHEA",
  vesselType: "GAS",
  updateDate: "2024-03-01",
  documentNumber: "M0-1/BKS/2024",
  revision: "0",
  sheetName: "Critical spares",
  sourceFileName: "GAS ALTHEA - Critical Spares Standardized list.xlsx",
  importedAt: "",
  items: [
    ["1", "EMERGENCY GENERATOR", "Emergency generator engine", "EXHAUST VALVE", 2, "", "Pcs", ""],
    [
      "1",
      "EMERGENCY GENERATOR",
      "Emergency generator engine",
      "FUEL VALVE NOZZLE",
      1,
      "",
      "Pcs",
      "",
    ],
    ["1", "EMERGENCY GENERATOR", "Emergency generator engine", "PISTON RING", 1, "", "Set", ""],
    ["1", "EMERGENCY GENERATOR", "Emergency generator engine", "SUCTION VALVE", 2, "", "Pcs", ""],
    ["2", "MAIN ENGINE", "Main engine", "PISTON, ROD and STUFFING BOX ASSEMBLY", 1, "", "Set", ""],
    ["2", "MAIN ENGINE", "Main engine", "STUFFING BOX ASSEMBLY", 1, "", "Set", ""],
    ["2", "MAIN ENGINE", "Main engine", "PISTON RING", 2, "", "Set", ""],
    ["2", "MAIN ENGINE", "Main engine", "LINER", 1, "", "Pc", ""],
    ["2", "MAIN ENGINE", "Main engine", "CRANKPIN BEARING SHELL", 1, "", "Set", ""],
    ["2", "MAIN ENGINE", "Main engine", "CROSSHEAD BEARING SHELL", 1, "", "Set", ""],
    ["2", "MAIN ENGINE", "Main engine", "MAIN BEARING SHELL", 1, "", "Set", ""],
    ["2", "MAIN ENGINE", "Main engine", "CYLINDER HEAD", 1, "", "Pc", ""],
    [
      "3",
      "PUMP ROOM BLOWER & MOTOR",
      "Pump room blower and el. Motor",
      "BALL BEARING DE",
      1,
      "N/A",
      "Pcs",
      "Only for tanker with one blower",
    ],
    [
      "3",
      "PUMP ROOM BLOWER & MOTOR",
      "Pump room blower and el. Motor",
      "BALL BEARING NDE",
      1,
      "N/A",
      "Pcs",
      "Only for tanker with one blower",
    ],
    [
      "3",
      "PUMP ROOM BLOWER & MOTOR",
      "Pump room blower and el. Motor",
      "SHAFT",
      1,
      "N/A",
      "Pcs",
      "Only for tanker with one blower",
    ],
    [
      "3",
      "PUMP ROOM BLOWER & MOTOR",
      "Pump room blower and el. Motor",
      "IMPELLER",
      1,
      "N/A",
      "Pcs",
      "Only for tanker with one blower",
    ],
    [
      "4",
      "EMERGENCY FIRE PUMP",
      "Emergency fire pump el. Motor",
      "BALL BEARING DE",
      1,
      "",
      "Pcs",
      "",
    ],
    [
      "4",
      "EMERGENCY FIRE PUMP",
      "Emergency fire pump el. Motor",
      "BALL BEARING NDE",
      1,
      "",
      "Pcs",
      "",
    ],
    ["4", "EMERGENCY FIRE PUMP", "Emergency fire pump", "LINE BEARING", 1, "", "Set", ""],
    ["4", "EMERGENCY FIRE PUMP", "Emergency fire pump", "MECHANICAL SEAL", 1, "", "Set", ""],
    ["4", "EMERGENCY FIRE PUMP", "Emergency fire pump", "WEAR RING", 1, "", "Set", ""],
    [
      "5",
      "OILY WATER SEPARATOR",
      "Oily water separator (OWS)",
      "Filter or Coalescer",
      1,
      "",
      "Set",
      "If OWS maker is pure bilge type - check the next sheet for spares to be marked critical. If the OWS maker is JOWA Filter type, Jowa filter media is critical.",
    ],
    ["6", "SEAWAGE", "Seawage Plant aeration blower", "Blower Complete", 1, "", "Set", ""],
    ["6", "SEAWAGE", "Sewage discharge pump", "Pump MECHANICAL SEAL", 1, "", "Pc", ""],
    ["6", "SEAWAGE", "Sewage discharge pump", "Pump WEAR RING", 1, "", "Pc", ""],
    [
      "6",
      "SEAWAGE",
      "Sewage discharge pump el. Motor",
      "Pump Motor BALL BEARING set",
      1,
      "",
      "Set",
      "",
    ],
    ["7", "OMDE", "ODME system", "ODME Pump Mechanical Seal", 1, "", "Set", ""],
  ].map(
    ([groupNumber, equipment, component, spare, minimumStock, robLabel, unit, remarks], index) => ({
      id: `gas-althea-${index + 1}`,
      groupNumber: String(groupNumber),
      equipment: String(equipment),
      component: String(component),
      spare: String(spare),
      minimumStock: Number(minimumStock),
      rob: numeric(robLabel),
      robLabel: String(robLabel),
      unit: String(unit),
      remarks: String(remarks),
    }),
  ),
};

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Penyimpanan lokal browser tidak tersedia"));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "reportId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Database lokal tidak dapat dibuka"));
  });
}

function result<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Operasi database lokal gagal"));
  });
}

function completed(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Transaksi database gagal"));
    transaction.onabort = () => reject(transaction.error ?? new Error("Transaksi dibatalkan"));
  });
}

export async function listCriticalSpareReports(): Promise<StoredCriticalSpareReport[]> {
  if (typeof window === "undefined") return [];
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, "readonly");
    return await result(
      transaction.objectStore(STORE_NAME).getAll() as IDBRequest<StoredCriticalSpareReport[]>,
    );
  } finally {
    database.close();
  }
}

export async function saveCriticalSpareReport(report: ParsedCriticalSpareReport) {
  const reports = await listCriticalSpareReports();
  const previous = reports.find(
    (item) => item.vesselName.toUpperCase() === report.vesselName.toUpperCase(),
  );
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put({
      ...report,
      reportId: previous?.reportId ?? crypto.randomUUID(),
      importedAt: new Date().toISOString(),
    } satisfies StoredCriticalSpareReport);
    await completed(transaction);
  } finally {
    database.close();
  }
}

export async function deleteCriticalSpareReport(reportId: string) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(reportId);
    await completed(transaction);
  } finally {
    database.close();
  }
}
