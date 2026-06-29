import * as XLSX from "xlsx";

export type NoonFuelData = {
  hsfo: number | null;
  lsfo: number | null;
  mfo: number | null;
  mdo: number | null;
  hsd: number | null;
  lo: number | null;
  freshWater: number | null;
};

export type NoonCargoData = {
  grade: string;
  cargoName: string;
  currentRob: number | null;
  pumpRate: number | null;
};

export type ParsedNoonReport = {
  vesselName: string;
  reportDate: string;
  voyageNumber: string;
  from: string;
  to: string;
  currentLocation: string;
  latitude: string;
  longitude: string;
  course: number | null;
  distanceRun: number | null;
  totalDistanceRun: number | null;
  steamingTime: number | null;
  totalSteamingTime: number | null;
  averageSpeed: number | null;
  generalAverageSpeed: number | null;
  bySpeed: number | null;
  distanceToGo: number | null;
  etaDate: string | null;
  etaTime: string;
  rpm: number | null;
  weather: string;
  rob: NoonFuelData;
  supply: NoonFuelData;
  consumption: NoonFuelData;
  cargo: NoonCargoData[];
  sourceFileName: string;
  sourcePath: string;
  sheetName: string;
};

export type StoredNoonReport = ParsedNoonReport & {
  reportId: string;
  importedAt: string;
};

type SheetRow = unknown[];

const DB_NAME = "bks-heri-control-noon";
const DB_VERSION = 2;
const STORE_NAME = "noon_reports";

function text(value: unknown) {
  return value == null ? "" : String(value).replace(/\s+/g, " ").trim();
}

function normalized(value: unknown) {
  return text(value).toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
}

function normalizedVesselName(value: string) {
  return normalized(value)
    .replace(/^(MT|MV|LPGC)\s+/, "")
    .replace(/\bXXXVII\b/, "XXXVII");
}

function numberValue(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const cleaned = text(value).replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  return cleaned ? Number(cleaned[0]) : null;
}

function isoDate(value: unknown): string | null {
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
  const valueText = text(value);
  const match = valueText.match(/(\d{1,3})[-/\s]([A-Za-z]+|\d{1,2})[-/\s](\d{2,4})/);
  if (!match) return null;
  const months: Record<string, number> = {
    JAN: 1,
    JANUARY: 1,
    JANUARI: 1,
    FEB: 2,
    FEBRUARY: 2,
    FEBRUARI: 2,
    MAR: 3,
    MARCH: 3,
    MARET: 3,
    APR: 4,
    APRIL: 4,
    MAY: 5,
    MEI: 5,
    MEY: 5,
    JUN: 6,
    JUNE: 6,
    JUNI: 6,
    JUL: 7,
    JULY: 7,
    JULI: 7,
    AUG: 8,
    AUGUST: 8,
    AGUSTUS: 8,
    SEP: 9,
    SEPTEMBER: 9,
    OCT: 10,
    OCTOBER: 10,
    OKTOBER: 10,
    NOV: 11,
    NOVEMBER: 11,
    DEC: 12,
    DECEMBER: 12,
    DESEMBER: 12,
  };
  const monthToken = match[2].toUpperCase();
  const month = /^\d+$/.test(monthToken) ? Number(monthToken) : months[monthToken];
  let year = Number(match[3]);
  if (year < 100) year += 2000;
  const day = Math.min(Number(match[1]), 31);
  if (!month || year < 2000) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function findLabel(rows: SheetRow[], label: string, start = 0, end = rows.length) {
  const expected = normalized(label);
  for (let rowIndex = start; rowIndex < Math.min(end, rows.length); rowIndex += 1) {
    const columnIndex = rows[rowIndex].findIndex((value) => normalized(value) === expected);
    if (columnIndex >= 0) return { rowIndex, columnIndex };
  }
  return null;
}

function rowValue(rows: SheetRow[], label: string, start = 0, end = rows.length) {
  const found = findLabel(rows, label, start, end);
  if (!found) return "";
  const row = rows[found.rowIndex];
  return (
    row
      .slice(found.columnIndex + 1)
      .map(text)
      .find(
        (value) =>
          value &&
          !/^(MT|NM|NMILE|HOUR|KNOT|RPM|DEGREE|LITRE|MT\/DAY|LITRE\/DAY|LT)$/i.test(value),
      ) ?? ""
  );
}

function rowValuesAfter(rows: SheetRow[], label: string) {
  const found = findLabel(rows, label);
  if (!found) return [];
  return rows[found.rowIndex].slice(found.columnIndex + 1).map(text).filter(Boolean);
}

// Helper function to try multiple label variations
function rowValueWithFallback(rows: SheetRow[], labels: string[]): string {
  for (const label of labels) {
    const value = rowValue(rows, label);
    if (value) return value;
  }
  return "";
}

function fuelRows(rows: SheetRow[], sectionLabel: string) {
  let section = findLabel(rows, sectionLabel);
  const dailyRateRow = rows.findIndex((row) =>
    row.some((value) => /^(MT|LITRE)\/DAY$/i.test(text(value))),
  );
  if (!section && sectionLabel === "CURRENT CONSUMPTION RATE" && dailyRateRow >= 0) {
    section = { rowIndex: Math.max(0, dailyRateRow - 1), columnIndex: 0 };
  }
  const nextSectionLabels = {
    "CURRENT ROB (REMAIN ON BOARD)": [
      "SUPPLY ACTUAL RECEIVED (IN LAST 24 HOUR)",
      "CURRENT CONSUMPTION RATE",
    ],
    "SUPPLY ACTUAL RECEIVED (IN LAST 24 HOUR)": ["CURRENT CONSUMPTION RATE"],
    "CURRENT CONSUMPTION RATE": ["NOON CARGO OPERATION REPORT", "CARGO"],
  }[sectionLabel] ?? ["NOON CARGO OPERATION REPORT", "CARGO"];
  let end = rows.length;
  for (const nextLabel of nextSectionLabels) {
    const next = findLabel(rows, nextLabel, (section?.rowIndex ?? 0) + 1);
    if (next) end = Math.min(end, next.rowIndex);
  }
  if (
    sectionLabel === "SUPPLY ACTUAL RECEIVED (IN LAST 24 HOUR)" &&
    dailyRateRow > (section?.rowIndex ?? -1)
  ) {
    end = Math.min(end, dailyRateRow);
  }
  const data: NoonFuelData = {
    hsfo: null,
    lsfo: null,
    mfo: null,
    mdo: null,
    hsd: null,
    lo: null,
    freshWater: null,
  };
  if (!section) return data;
  for (const row of rows.slice(section.rowIndex + 1, end)) {
    const labels = row.map(normalized);
    const fuelIndex = labels.findIndex((label) =>
      /^(HSFO|LSFO|MFO|MDO|HSD(?: B\d+)?|LO|FW)$/.test(label),
    );
    if (fuelIndex < 0) continue;
    const fuelValue =
      row
        .slice(fuelIndex + 1)
        .map(numberValue)
        .find((value) => value !== null) ?? null;
    const fuelLabel = labels[fuelIndex];
    if (fuelLabel === "HSFO") data.hsfo = fuelValue;
    else if (fuelLabel === "LSFO") data.lsfo = fuelValue;
    else if (fuelLabel === "MFO") data.mfo = fuelValue;
    else if (fuelLabel === "MDO") data.mdo = fuelValue;
    else if (/^HSD(?: B\d+)?$/.test(fuelLabel)) data.hsd = fuelValue;
    else if (fuelLabel === "LO") data.lo = fuelValue;
    else if (fuelLabel === "FW") data.freshWater = fuelValue;
  }
  return data;
}

function cargoRows(rows: SheetRow[]): NoonCargoData[] {
  const header = findLabel(rows, "CARGO");
  if (!header) return [];
  const headerRow = rows[header.rowIndex].map(normalized);
  const cargoNameColumn = headerRow.findIndex((value) => value === "CARGO NAME");
  const currentRobColumn = headerRow.findIndex((value) => value === "CURRENT ROB");
  const pumpRateColumn = headerRow.findIndex((value) => value === "PUMP RATE");
  if (cargoNameColumn < 0 || currentRobColumn < 0 || pumpRateColumn < 0) return [];

  const cargo: NoonCargoData[] = [];
  for (const row of rows.slice(header.rowIndex + 1, header.rowIndex + 10)) {
    const gradeColumn = row.findIndex((value) => /^GRADE [A-D]$/i.test(text(value)));
    if (gradeColumn < 0) continue;
    const cargoName = text(row[cargoNameColumn]);
    const currentRob = numberValue(row[currentRobColumn]);
    const pumpRate = numberValue(row[pumpRateColumn]);
    if (!cargoName && currentRob === null && pumpRate === null) continue;
    cargo.push({
      grade: text(row[gradeColumn]).toUpperCase(),
      cargoName,
      currentRob,
      pumpRate,
    });
  }
  return cargo;
}

function vesselFromRows(rows: SheetRow[], filename: string) {
  const filenameMatch = filename.match(
    /\b(?:MT|MV|LPGC|GAS)\s+[A-Z][A-Z0-9 ]+?(?=\s+\d{1,3}\s|$)/i,
  );
  const values = rowValuesAfter(rows, "NOON POSITION REPORT OF").filter(
    (value) => !/^OF$/i.test(value),
  );
  const vessel = values.slice(0, 3).join(" ").replace(/\s+/g, " ").trim();
  if (vessel.length > 2 && !/[=]/.test(vessel) && !/^\d/.test(vessel)) {
    if (!/^(MT|MV|LPGC|GAS)\b/i.test(vessel) && filenameMatch) {
      return filenameMatch[0].trim().toUpperCase();
    }
    return vessel.toUpperCase().replace(/^(MT|MV|LPGC)\./, "$1 ");
  }
  return (filenameMatch?.[0] ?? filename.replace(/\.(xlsx|xlsm|xls)$/i, ""))
    .trim()
    .toUpperCase()
    .replace(/^(MT|MV|LPGC)\./, "$1 ");
}

function timeValue(value: unknown) {
  if (value instanceof Date) {
    return `${String(value.getHours()).padStart(2, "0")}:${String(value.getMinutes()).padStart(
      2,
      "0",
    )}`;
  }
  if (typeof value === "number" && value >= 0 && value < 1) {
    const minutes = Math.round(value * 24 * 60);
    return `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(
      minutes % 60,
    ).padStart(2, "0")}`;
  }
  const match = text(value).match(/\b(\d{1,2}):(\d{2})\b/);
  return match ? `${match[1].padStart(2, "0")}:${match[2]}` : "";
}

function parseSheet(
  rows: SheetRow[],
  sheetName: string,
  filename: string,
  sourcePath: string,
): ParsedNoonReport | null {
  if (!findLabel(rows, "NOON POSITION REPORT OF")) return null;
  const sheetDate = isoDate(rowValue(rows, "DATE"));
  const filenameDate = /NOON\s+REPORT/i.test(filename) ? isoDate(filename) : null;
  const date = filenameDate ?? sheetDate;
  if (!date) return null;
  const eta = findLabel(rows, "ETA DATE") ?? findLabel(rows, "ATA DATE");
  const etaRow = eta ? rows[eta.rowIndex] : [];
  const etaValues = eta ? etaRow.slice(eta.columnIndex + 1) : [];
  const etaDate = etaValues.map(isoDate).find(Boolean) ?? null;
  const etaTime = etaValues.map(timeValue).find(Boolean) ?? "";

  const report: ParsedNoonReport = {
    vesselName: vesselFromRows(rows, filename),
    reportDate: date,
    voyageNumber: rowValue(rows, "VOYAGE NUMBER"),
    from: rowValue(rows, "FROM"),
    to: rowValue(rows, "TO"),
    currentLocation: rowValue(rows, "CURRENT LOCATION"),
    latitude: rowValuesAfter(rows, "LATITUDE").slice(0, 2).join(" "),
    longitude: rowValuesAfter(rows, "LONGITUDE").slice(0, 2).join(" "),
    course: numberValue(rowValueWithFallback(rows, [
      "COURSE",
      "HEADING",
      "COURSE STEERED",
      "SHIP COURSE",
    ])),
    distanceRun: numberValue(rowValueWithFallback(rows, [
      "DISTANCE TO RUN",
      "DISTANCE RUN",
      "DISTANCE",
      "DIST TO RUN",
      "DIST RUN",
      "ACTUAL DISTANCE",
      "DAILY DISTANCE",
    ])),
    totalDistanceRun: numberValue(rowValue(rows, "TOTAL DISTANCE TO RUN")),
    steamingTime: numberValue(rowValue(rows, "STEAMING TIME")),
    totalSteamingTime: numberValue(rowValue(rows, "TOTAL STEAMING TIME")),
    averageSpeed: numberValue(rowValueWithFallback(rows, [
      "AVERAGE SPEED",
      "AVG SPEED",
      "AVERAGE",
      "SPEED",
      "SPEED AVERAGE",
      "ACTUAL SPEED",
      "ACT SPEED",
    ])),
    generalAverageSpeed: numberValue(rowValueWithFallback(rows, [
      "GENERAL AVERAGE SPEED",
      "GENERAL AVG SPEED",
      "GENERAL AVERAGE",
      "GEN AVERAGE SPEED",
      "GEN AVG SPEED",
    ])),
    bySpeed: numberValue(rowValueWithFallback(rows, [
      "BY SPEED",
      "SPEED BY",
      "SPEED (BY SITE)",
      "SPEED REFERENCE",
      "SPEED REF",
      "REFERENCE SPEED",
      "REF SPEED",
      "SPREED REFERENCE",
      "SPREED REF",
    ])),
    distanceToGo: numberValue(rowValueWithFallback(rows, [
      "DISTANCE TO GO",
      "DISTANCE GO",
      "DIST TO GO",
      "REMAINING DISTANCE",
      "DISTANCE REMAINING",
    ])),
    etaDate,
    etaTime,
    rpm: numberValue(rowValueWithFallback(rows, [
      "RPM (REV PER MINUTE)",
      "RPM",
      "REV PER MINUTE",
      "MAIN ENGINE RPM",
      "ENGINE RPM",
      "REVOLUTION PER MINUTE",
    ])),
    weather: rowValue(rows, "WEATHER CONDITION"),
    rob: fuelRows(rows, "CURRENT ROB (REMAIN ON BOARD)"),
    supply: fuelRows(rows, "SUPPLY ACTUAL RECEIVED (IN LAST 24 HOUR)"),
    consumption: fuelRows(rows, "CURRENT CONSUMPTION RATE"),
    cargo: cargoRows(rows),
    sourceFileName: filename,
    sourcePath,
    sheetName,
  };
  if (
    report.distanceRun === null &&
    report.totalDistanceRun !== null &&
    report.totalDistanceRun > 0
  ) {
    report.distanceRun = report.totalDistanceRun;
  }
  if (
    (report.averageSpeed === null || report.averageSpeed <= 0) &&
    report.distanceRun !== null &&
    report.distanceRun > 0 &&
    report.steamingTime !== null &&
    report.steamingTime > 0
  ) {
    report.averageSpeed = Math.round((report.distanceRun / report.steamingTime) * 10) / 10;
  }
  const hasOperationalData =
    Boolean(report.currentLocation || report.weather) ||
    report.averageSpeed !== null ||
    report.distanceRun !== null ||
    Object.values(report.rob).some((value) => value !== null);
  return hasOperationalData ? report : null;
}

export function parseNoonArrayBuffer(
  buffer: ArrayBuffer,
  filename: string,
  sourcePath = filename,
): ParsedNoonReport[] {
  if (!/\.(xlsx|xlsm|xls)$/i.test(filename)) {
    throw new Error("Format file harus .xlsx, .xlsm, atau .xls");
  }
  const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
  const reports = workbook.SheetNames.flatMap((sheetName) => {
    const rows = XLSX.utils.sheet_to_json<SheetRow>(workbook.Sheets[sheetName], {
      header: 1,
      defval: null,
      raw: false,
    });
    const report = parseSheet(rows, sheetName, filename, sourcePath);
    return report ? [report] : [];
  });
  if (!reports.length) throw new Error("Sheet Noon Report berisi data tidak ditemukan");
  return reports;
}

export async function parseNoonWorkbook(file: File) {
  const sourcePath =
    (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
  return parseNoonArrayBuffer(await file.arrayBuffer(), file.name, sourcePath);
}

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
        const store = database.createObjectStore(STORE_NAME, { keyPath: "reportId" });
        store.createIndex("vesselDate", ["vesselName", "reportDate"], { unique: false });
      } else {
        const store = request.transaction!.objectStore(STORE_NAME);
        if (store.indexNames.contains("vesselDate") && store.index("vesselDate").unique) {
          store.deleteIndex("vesselDate");
          store.createIndex("vesselDate", ["vesselName", "reportDate"], { unique: false });
        }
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

export async function listNoonReports(): Promise<StoredNoonReport[]> {
  if (typeof window === "undefined") return [];
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const reports = await result(
      transaction.objectStore(STORE_NAME).getAll() as IDBRequest<StoredNoonReport[]>,
    );
    return reports.sort(
      (a, b) => b.reportDate.localeCompare(a.reportDate) || a.vesselName.localeCompare(b.vesselName),
    );
  } finally {
    database.close();
  }
}

export async function saveNoonReports(reports: ParsedNoonReport[]) {
  const existing = await listNoonReports();
  const uniqueReports = new Map<string, ParsedNoonReport>();
  for (const report of reports) {
    const key = `${normalizedVesselName(report.vesselName)}|${report.reportDate}`;
    const previous = uniqueReports.get(key);
    if (!previous || report.sourceFileName.localeCompare(previous.sourceFileName) > 0) {
      uniqueReports.set(key, report);
    }
  }

  const existingByKey = new Map<string, StoredNoonReport>();
  for (const report of existing) {
    existingByKey.set(
      `${normalizedVesselName(report.vesselName)}|${report.reportDate}`,
      report,
    );
  }
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    for (const [key, report] of uniqueReports) {
      const previous = existingByKey.get(key);
      for (const duplicate of existing) {
        if (
          duplicate.reportId !== previous?.reportId &&
          `${normalizedVesselName(duplicate.vesselName)}|${duplicate.reportDate}` === key
        ) {
          store.delete(duplicate.reportId);
        }
      }
      store.put({
        ...report,
        reportId: previous?.reportId ?? crypto.randomUUID(),
        importedAt: new Date().toISOString(),
      } satisfies StoredNoonReport);
    }
    await completed(transaction);
  } finally {
    database.close();
  }
}

export async function deleteNoonReport(reportId: string) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(reportId);
    await completed(transaction);
  } finally {
    database.close();
  }
}

export async function deleteAllNoonReports() {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).clear();
    await completed(transaction);
  } finally {
    database.close();
  }
}
