import * as XLSX from "xlsx";

export type DefectStatus = "OVERDUE" | "OPEN" | "IN PROGRESS" | "CLOSED";
export type DefectPriority = "URGENT" | "IMPORTANT" | "NORMAL" | "DRY DOCK";

export type DefectItem = {
  id: string;
  number: string;
  inspectionDate: string | null;
  inspectedBy: string;
  category: string;
  description: string;
  priority: DefectPriority;
  actionPlan: string;
  requisitionNo: string;
  actionTaken: string;
  targetDate: string | null;
  actualDate: string | null;
  status: DefectStatus;
};

export type ParsedDefectReport = {
  vesselName: string;
  sourceFileName: string;
  sourcePath: string;
  sheetName: string;
  defects: DefectItem[];
};

export type StoredDefectReport = ParsedDefectReport & {
  reportId: string;
  normalizedVesselName: string;
  importedAt: string;
};

type SheetRow = unknown[];

const LOCAL_DB_NAME = "bks-heri-control-defects";
const LOCAL_DB_VERSION = 1;
const LOCAL_REPORT_STORE = "defect_reports";

function cleanText(value: unknown) {
  return value == null ? "" : String(value).replace(/\s+/g, " ").trim();
}

function normalize(value: unknown) {
  return cleanText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizedVesselName(value: string) {
  return value.replace(/^:\s*/, "").replace(/\s+/g, " ").trim().toUpperCase();
}

function dateToIso(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(
      value.getDate(),
    ).padStart(2, "0")}`;
  }
  if (typeof value === "number" && value > 20_000) {
    const parsed = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86_400_000);
    return `${parsed.getUTCFullYear()}-${String(parsed.getUTCMonth() + 1).padStart(2, "0")}-${String(
      parsed.getUTCDate(),
    ).padStart(2, "0")}`;
  }

  const text = cleanText(value);
  if (!text) return null;
  const direct = text.match(/^(\d{1,2})[-/\s]([a-z]{3,9}|\d{1,2})[-/\s](\d{2,4})$/i);
  if (!direct) return null;
  const months: Record<string, number> = {
    jan: 1,
    january: 1,
    feb: 2,
    february: 2,
    mar: 3,
    march: 3,
    apr: 4,
    april: 4,
    may: 5,
    jun: 6,
    june: 6,
    jul: 7,
    july: 7,
    aug: 8,
    august: 8,
    sep: 9,
    sept: 9,
    september: 9,
    oct: 10,
    october: 10,
    nov: 11,
    november: 11,
    dec: 12,
    december: 12,
  };
  const monthToken = direct[2].toLowerCase();
  const month = /^\d+$/.test(monthToken) ? Number(monthToken) : months[monthToken];
  let year = Number(direct[3]);
  if (year < 100) year += 2000;
  if (!month || month > 12 || year < 2000) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(Number(direct[1])).padStart(2, "0")}`;
}

function findColumn(headers: SheetRow, patterns: RegExp[], fallback = -1) {
  const index = headers.findIndex((value) =>
    patterns.some((pattern) => pattern.test(normalize(value))),
  );
  return index >= 0 ? index : fallback;
}

function detectPriority(value: unknown): DefectPriority {
  const text = cleanText(value).toUpperCase();
  if (text === "U" || text.includes("URGENT")) return "URGENT";
  if (text === "I" || text.includes("IMPORTANT")) return "IMPORTANT";
  if (text === "DD" || text.includes("DRY DOCK")) return "DRY DOCK";
  return "NORMAL";
}

function detectStatus(value: unknown, targetDate: string | null, actualDate: string | null) {
  const status = normalize(value);
  if (status.includes("closed") || status.includes("complete") || actualDate) return "CLOSED";
  if (status.includes("over due") || status.includes("overdue")) return "OVERDUE";
  if (status.includes("progress") || status.includes("ongoing")) return "IN PROGRESS";
  if (targetDate && targetDate < new Date().toISOString().slice(0, 10)) return "OVERDUE";
  return "OPEN";
}

function detectVesselName(rows: SheetRow[], filename: string) {
  for (let rowIndex = 0; rowIndex < Math.min(rows.length, 15); rowIndex += 1) {
    const row = rows[rowIndex];
    const vesselIndex = row.findIndex((value) => /^vessel(?:\s+name)?$/i.test(cleanText(value)));
    if (vesselIndex >= 0) {
      const nearby = row
        .slice(vesselIndex + 1)
        .map(cleanText)
        .find(Boolean);
      if (nearby) return normalizedVesselName(nearby);
    }
  }
  return normalizedVesselName(
    filename
      .replace(/\.(xlsx|xlsm|xls)$/i, "")
      .replace(/\b(?:form|master|defect|list|new)\b/gi, " ")
      .replace(/[-_]+/g, " "),
  );
}

export function parseDefectArrayBuffer(
  buffer: ArrayBuffer,
  filename: string,
  sourcePath = filename,
): ParsedDefectReport {
  if (!/\.(xlsx|xlsm|xls)$/i.test(filename)) {
    throw new Error("Format file harus .xlsx, .xlsm, atau .xls");
  }
  const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
  const defectSheetName = workbook.SheetNames.find(
    (sheetName) => normalize(sheetName) === "defect list bks",
  );
  if (!defectSheetName) {
    throw new Error('Sheet "Defect List BKS" tidak ditemukan');
  }

  let vesselRows: SheetRow[] = [];
  const fallbackSheets: { sheetName: string; rows: SheetRow[]; headerIndex: number }[] = [];
  for (const sheetName of [defectSheetName]) {
    const rows = XLSX.utils.sheet_to_json<SheetRow>(workbook.Sheets[sheetName], {
      header: 1,
      defval: null,
      raw: true,
    });
    if (rows.some((row) => row.some((value) => /^vessel(?:\s+name)?$/i.test(cleanText(value))))) {
      vesselRows = rows;
    }
    const headerIndex = rows.findIndex((row) => {
      const labels = row.map(normalize);
      return (
        labels.some((label) => label === "no" || label === "number") &&
        labels.some((label) => /deficien|description|finding/.test(label))
      );
    });
    const simpleHeaderIndex = rows.findIndex((row) =>
      row.some((value) => /deficien.*description|^description$|finding/.test(normalize(value))),
    );
    if (simpleHeaderIndex >= 0)
      fallbackSheets.push({ sheetName, rows, headerIndex: simpleHeaderIndex });
    if (headerIndex < 0) continue;

    const headers = rows[headerIndex];
    const numberCol = findColumn(headers, [/^no$/, /^number$/], 0);
    const inspectionCol = findColumn(
      headers,
      [/date of inspection/, /^inspection date$/, /^date$/],
      1,
    );
    const inspectorCol = findColumn(headers, [/inspected by/, /inspector/], 2);
    const categoryCol = findColumn(headers, [/^category$/, /defect category/], 3);
    const descriptionCol = findColumn(
      headers,
      [/deficien.*description/, /^description$/, /finding/],
      4,
    );
    const priorityCol = findColumn(headers, [/^priority$/], 5);
    const actionPlanCol = findColumn(headers, [/action plan/, /current condition/], 6);
    const requisitionCol = findColumn(headers, [/requisition/, /^req/], 7);
    const actionTakenCol = findColumn(
      headers,
      [/action taken/, /job carried out/, /corrective action/],
      8,
    );
    const completionCol = findColumn(headers, [/completion date/, /target date/, /due date/], 9);
    const statusCol = findColumn(headers, [/^status$/], 11);
    const secondHeader = rows[headerIndex + 1] ?? [];
    let targetCol = completionCol;
    let actualCol = completionCol + 1;
    for (let index = completionCol; index <= completionCol + 3; index += 1) {
      const label = normalize(secondHeader[index]);
      if (label.includes("expected") || label.includes("target")) targetCol = index;
      if (label.includes("actual") || label.includes("complete")) actualCol = index;
    }

    const defects: DefectItem[] = [];
    for (let rowIndex = headerIndex + 1; rowIndex < rows.length; rowIndex += 1) {
      const row = rows[rowIndex];
      const description = cleanText(row[descriptionCol]);
      const number = cleanText(row[numberCol]);
      if (!description || (!number && !cleanText(row[statusCol]))) continue;
      const targetDate = dateToIso(row[targetCol]);
      const actualDate = dateToIso(row[actualCol]);
      defects.push({
        id: crypto.randomUUID(),
        number: number || String(defects.length + 1),
        inspectionDate: dateToIso(row[inspectionCol]),
        inspectedBy: cleanText(row[inspectorCol]),
        category: cleanText(row[categoryCol]) || "Uncategorized",
        description,
        priority: detectPriority(row[priorityCol]),
        actionPlan: cleanText(row[actionPlanCol]),
        requisitionNo: cleanText(row[requisitionCol]),
        actionTaken: cleanText(row[actionTakenCol]),
        targetDate,
        actualDate,
        status: detectStatus(row[statusCol], targetDate, actualDate),
      });
    }

    if (defects.length > 0) {
      return {
        vesselName: detectVesselName(rows, filename),
        sourceFileName: filename,
        sourcePath,
        sheetName,
        defects,
      };
    }
  }

  for (const fallback of fallbackSheets) {
    const headers = fallback.rows[fallback.headerIndex];
    const descriptionCol = findColumn(headers, [
      /deficien.*description/,
      /^description$/,
      /finding/,
    ]);
    if (descriptionCol < 0) continue;
    const numberCol = findColumn(headers, [/^no defect$/, /^no$/, /^number$/]);
    const inspectorCol = findColumn(headers, [/inspected by/, /inspector/]);
    const requisitionCol = findColumn(headers, [/requisition/, /^req/]);
    const statusCol = findColumn(headers, [/^status$/]);
    const sheetStatus = fallback.rows
      .slice(0, fallback.headerIndex)
      .flat()
      .map(cleanText)
      .find((value) => /over\s*due|open|closed|progress/i.test(value));
    const defects = fallback.rows
      .slice(fallback.headerIndex + 1)
      .map((row, index): DefectItem | null => {
        const description = cleanText(row[descriptionCol]);
        if (!description) return null;
        return {
          id: crypto.randomUUID(),
          number: cleanText(row[numberCol]) || String(index + 1),
          inspectionDate: null,
          inspectedBy: cleanText(row[inspectorCol]),
          category: "Uncategorized",
          description,
          priority: "NORMAL",
          actionPlan: "",
          requisitionNo: cleanText(row[requisitionCol]),
          actionTaken: "",
          targetDate: null,
          actualDate: null,
          status: detectStatus(row[statusCol] ?? sheetStatus, null, null),
        };
      })
      .filter((item): item is DefectItem => item !== null);
    if (defects.length > 0) {
      return {
        vesselName: detectVesselName(vesselRows, filename),
        sourceFileName: filename,
        sourcePath,
        sheetName: fallback.sheetName,
        defects,
      };
    }
  }

  return {
    vesselName: detectVesselName(vesselRows, filename),
    sourceFileName: filename,
    sourcePath,
    sheetName: defectSheetName,
    defects: [],
  };
}

export async function parseDefectWorkbook(file: File) {
  const sourcePath =
    (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
  return parseDefectArrayBuffer(await file.arrayBuffer(), file.name, sourcePath);
}

function openLocalDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Penyimpanan lokal browser tidak tersedia"));
      return;
    }
    const request = indexedDB.open(LOCAL_DB_NAME, LOCAL_DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(LOCAL_REPORT_STORE)) {
        const store = database.createObjectStore(LOCAL_REPORT_STORE, { keyPath: "reportId" });
        store.createIndex("sourcePath", "sourcePath", { unique: true });
        store.createIndex("normalizedVesselName", "normalizedVesselName", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Database lokal tidak dapat dibuka"));
  });
}

function requestResult<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Operasi database lokal gagal"));
  });
}

function transactionComplete(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Transaksi database gagal"));
    transaction.onabort = () => reject(transaction.error ?? new Error("Transaksi dibatalkan"));
  });
}

export async function listDefectReports(): Promise<StoredDefectReport[]> {
  if (typeof window === "undefined") return [];
  const database = await openLocalDatabase();
  try {
    const transaction = database.transaction(LOCAL_REPORT_STORE, "readonly");
    const reports = await requestResult(
      transaction.objectStore(LOCAL_REPORT_STORE).getAll() as IDBRequest<StoredDefectReport[]>,
    );
    return reports.sort((a, b) => a.vesselName.localeCompare(b.vesselName));
  } finally {
    database.close();
  }
}

export async function saveDefectReports(reports: ParsedDefectReport[]) {
  const existing = await listDefectReports();
  const database = await openLocalDatabase();
  try {
    const transaction = database.transaction(LOCAL_REPORT_STORE, "readwrite");
    const store = transaction.objectStore(LOCAL_REPORT_STORE);
    for (const report of reports) {
      const previous = existing.find(
        (item) => item.sourcePath.toLowerCase() === report.sourcePath.toLowerCase(),
      );
      store.put({
        ...report,
        reportId: previous?.reportId ?? crypto.randomUUID(),
        normalizedVesselName: normalizedVesselName(report.vesselName),
        importedAt: new Date().toISOString(),
      } satisfies StoredDefectReport);
    }
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}

export async function deleteDefectReport(reportId: string) {
  const database = await openLocalDatabase();
  try {
    const transaction = database.transaction(LOCAL_REPORT_STORE, "readwrite");
    transaction.objectStore(LOCAL_REPORT_STORE).delete(reportId);
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}

export async function deleteAllDefectReports() {
  const database = await openLocalDatabase();
  try {
    const transaction = database.transaction(LOCAL_REPORT_STORE, "readwrite");
    transaction.objectStore(LOCAL_REPORT_STORE).clear();
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}
