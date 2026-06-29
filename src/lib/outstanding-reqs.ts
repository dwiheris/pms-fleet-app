import * as XLSX from "xlsx";

export type ReqDepartment = "DECK" | "ENGINE";

export type OutstandingReqItem = {
  id: string;
  department: ReqDepartment;
  prNumber: string;
  category: string;
  reqDate: string | null;
  defectNumber: string;
  description: string;
  status: string;
  deliveryPlace: string;
  receivedDate: string | null;
  remarks: string;
};

export type ParsedOutstandingReqReport = {
  vesselName: string;
  sourceFileName: string;
  sourcePath: string;
  sheetNames: string[];
  items: OutstandingReqItem[];
};

export type StoredOutstandingReqReport = ParsedOutstandingReqReport & {
  reportId: string;
  normalizedVesselName: string;
  importedAt: string;
};

type SheetRow = unknown[];

const LOCAL_DB_NAME = "bks-heri-control-outstanding-reqs";
const LOCAL_DB_VERSION = 1;
const LOCAL_REPORT_STORE = "outstanding_req_reports";

function cleanText(value: unknown) {
  return value == null ? "" : String(value).replace(/\s+/g, " ").trim();
}

function normalize(value: unknown) {
  return cleanText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizeVesselName(value: string) {
  return value
    .replace(/^:\s*/, "")
    .replace(/^(?:BKS\s+)?(?:OUTSTANDING|OUTSTADING)\s+(?:PR|REQ|REQUISITION)?\s*/i, "")
    .replace(/^BKS\s+/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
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
  const direct = text.match(/^(\d{1,2})[-/.\s]([a-z]{3,9}|\d{1,2})[-/.\s](\d{2,4})$/i);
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

function detectVesselName(allRows: SheetRow[][], filename: string) {
  for (const rows of allRows) {
    for (let rowIndex = 0; rowIndex < Math.min(rows.length, 25); rowIndex += 1) {
      const row = rows[rowIndex];
      for (let cellIndex = 0; cellIndex < row.length; cellIndex += 1) {
        const label = normalize(row[cellIndex]);
        if (!/^(vessel|vessel name|ship|ship name)$/.test(label)) continue;
        const sameRow = row
          .slice(cellIndex + 1)
          .map(cleanText)
          .find(Boolean);
        if (sameRow) return normalizeVesselName(sameRow);
        const nextRow = cleanText(rows[rowIndex + 1]?.[cellIndex]);
        if (nextRow) return normalizeVesselName(nextRow);
      }
    }
  }

  return normalizeVesselName(
    filename
      .replace(/\.(xlsx|xlsm|xls)$/i, "")
      .replace(/\b(?:outstanding|pr|req|requisition|list|deck|engine|new|update)\b/gi, " ")
      .replace(/[-_]+/g, " "),
  );
}

function mergeHeaderRows(rows: SheetRow[], startIndex: number, endIndex: number) {
  const width = Math.max(...rows.slice(startIndex, endIndex + 1).map((row) => row.length), 0);
  return Array.from({ length: width }, (_, columnIndex) =>
    rows
      .slice(startIndex, endIndex + 1)
      .map((row) => cleanText(row[columnIndex]))
      .filter(Boolean)
      .join(" "),
  );
}

function findHeader(rows: SheetRow[]) {
  const maxRows = Math.min(rows.length, 120);
  for (let rowIndex = 0; rowIndex < maxRows; rowIndex += 1) {
    for (let span = 1; span <= 3 && rowIndex + span <= maxRows; span += 1) {
      const headers = mergeHeaderRows(rows, rowIndex, rowIndex + span - 1);
      const labels = headers.map(normalize);
      const hasPrNumber = labels.some((label) =>
        /(?:^|\b)(?:pr|req|requisition)(?: po)?(?: number| no)?(?:\b|$)/.test(label),
      );
      const hasDescription = labels.some((label) =>
        /description|particular|detail of requisition|name of item|material|goods/.test(label),
      );
      const supportingColumns = labels.filter((label) =>
        /category|date|status|delivery|remark|defect/.test(label),
      ).length;
      if (hasDescription && (hasPrNumber || supportingColumns >= 2)) {
        return { headers, dataStartIndex: rowIndex + span };
      }
    }
  }
  return null;
}

function parseSheet(rows: SheetRow[], department: ReqDepartment) {
  const header = findHeader(rows);
  if (!header) return [];

  const headers = header.headers;
  const prNumberCol = findColumn(headers, [
    /^pr number$/,
    /^pr no$/,
    /^pr$/,
    /^req number$/,
    /^req no$/,
    /pr.*(?:number|no)/,
    /requisition.*(?:number|no)/,
    /pr.*po.*(?:number|no)/,
  ]);
  const categoryCol = findColumn(headers, [
    /^category$/,
    /^categori$/,
    /^kategori$/,
    /item category/,
    /material category/,
  ]);
  const reqDateCol = findColumn(headers, [
    /^req date$/,
    /^request date$/,
    /^requisition date$/,
    /^date req$/,
    /pr date/,
    /date.*requisition/,
  ]);
  const defectNumberCol = findColumn(headers, [
    /^defect num$/,
    /^defect number$/,
    /^defect no$/,
    /^def no$/,
    /defect.*(?:number|no)/,
  ]);
  const descriptionCol = findColumn(headers, [
    /^description$/,
    /item description/,
    /pr description/,
    /particular/,
    /detail of requisition/,
    /description of goods/,
    /material description/,
    /name of item/,
  ]);
  const statusCol = findColumn(headers, [/^status$/, /pr status/, /req status/]);
  const deliveryPlaceCol = findColumn(headers, [
    /^delivery place$/,
    /^place delivery$/,
    /delivery port/,
    /deliver place/,
  ]);
  const receivedDateCol = findColumn(headers, [
    /^recie date$/,
    /^receive date$/,
    /^received date$/,
    /^receipt date$/,
    /^rec date$/,
  ]);
  const remarksCol = findColumn(headers, [/^remarks?$/, /^remark$/, /^comments?$/, /^notes?$/]);

  const items: OutstandingReqItem[] = [];
  for (let rowIndex = header.dataStartIndex; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex];
    const prNumber = cleanText(row[prNumberCol]);
    const description = cleanText(row[descriptionCol]);
    if (!description) continue;

    const rowText = row.map(cleanText).join(" ").toLowerCase();
    if (/^total\b/.test(rowText) || rowText.includes("end of report")) continue;

    items.push({
      id: crypto.randomUUID(),
      department,
      prNumber,
      category: cleanText(row[categoryCol]),
      reqDate: dateToIso(row[reqDateCol]),
      defectNumber: cleanText(row[defectNumberCol]),
      description,
      status: cleanText(row[statusCol]) || "OUTSTANDING",
      deliveryPlace: cleanText(row[deliveryPlaceCol]),
      receivedDate: dateToIso(row[receivedDateCol]),
      remarks: cleanText(row[remarksCol]),
    });
  }
  return items;
}

export function isReqCompleted(item: OutstandingReqItem) {
  if (item.receivedDate) return true;
  const status = normalize(item.status);
  return /received|delivered|complete|completed|closed|done/.test(status);
}

export function parseOutstandingReqArrayBuffer(
  buffer: ArrayBuffer,
  filename: string,
  sourcePath = filename,
): ParsedOutstandingReqReport {
  if (!/\.(xlsx|xlsm|xls)$/i.test(filename)) {
    throw new Error("Format file harus .xlsx, .xlsm, atau .xls");
  }

  const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
  const matchingSheets = workbook.SheetNames.flatMap((sheetName) => {
    const normalized = normalize(sheetName);
    const department = normalized.includes("deck")
      ? "DECK"
      : normalized.includes("engine")
        ? "ENGINE"
        : null;
    return department ? [{ sheetName, department }] : [];
  });
  if (!matchingSheets.length) {
    throw new Error('Sheet "DECK" atau "ENGINE" tidak ditemukan');
  }

  const parsedSheets = matchingSheets.map(({ sheetName, department }) => {
    const rows = XLSX.utils.sheet_to_json<SheetRow>(workbook.Sheets[sheetName], {
      header: 1,
      defval: null,
      raw: true,
    });
    return { sheetName, items: parseSheet(rows, department), rows };
  });
  const items = parsedSheets.flatMap((sheet) => sheet.items);

  return {
    vesselName: detectVesselName(
      parsedSheets.map((sheet) => sheet.rows),
      filename,
    ),
    sourceFileName: filename,
    sourcePath,
    sheetNames: parsedSheets.map((sheet) => sheet.sheetName),
    items,
  };
}

export async function parseOutstandingReqWorkbook(file: File) {
  const sourcePath =
    (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
  return parseOutstandingReqArrayBuffer(await file.arrayBuffer(), file.name, sourcePath);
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

export async function listOutstandingReqReports(): Promise<StoredOutstandingReqReport[]> {
  if (typeof window === "undefined") return [];
  const database = await openLocalDatabase();
  try {
    const transaction = database.transaction(LOCAL_REPORT_STORE, "readonly");
    const reports = await requestResult(
      transaction.objectStore(LOCAL_REPORT_STORE).getAll() as IDBRequest<
        StoredOutstandingReqReport[]
      >,
    );
    return reports
      .map((report) => {
        const vesselName = normalizeVesselName(report.vesselName);
        return {
          ...report,
          vesselName,
          normalizedVesselName: vesselName,
          items: report.items.filter((item) => cleanText(item.description)),
        };
      })
      .sort((a, b) => a.vesselName.localeCompare(b.vesselName));
  } finally {
    database.close();
  }
}

export async function saveOutstandingReqReports(reports: ParsedOutstandingReqReport[]) {
  const existing = await listOutstandingReqReports();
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
        normalizedVesselName: normalizeVesselName(report.vesselName),
        importedAt: new Date().toISOString(),
      } satisfies StoredOutstandingReqReport);
    }
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}

export async function deleteOutstandingReqReport(reportId: string) {
  const database = await openLocalDatabase();
  try {
    const transaction = database.transaction(LOCAL_REPORT_STORE, "readwrite");
    transaction.objectStore(LOCAL_REPORT_STORE).delete(reportId);
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}

export async function deleteAllOutstandingReqReports() {
  const database = await openLocalDatabase();
  try {
    const transaction = database.transaction(LOCAL_REPORT_STORE, "readwrite");
    transaction.objectStore(LOCAL_REPORT_STORE).clear();
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}
