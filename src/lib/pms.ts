import * as XLSX from "xlsx";

export type PmsStatus = "CRITICAL" | "WARNING" | "OK" | "NO DATA";
export type PmsEngineType = "ME" | "AE";

export type PmsComponent = {
  name: string;
  total: number;
  overdue: number;
  completed: number;
  pct: number;
  status: PmsStatus;
};

export type PmsRunningHours = {
  rh: number | null;
  prevRh: number | null;
  thisMonth: number | null;
};

export type PmsOverdueJob = {
  engineType: PmsEngineType;
  aeUnit: string | null;
  description: string;
  count: number;
  interval: string;
  maxOverdue: number;
  minOverdue: number;
};

export type ParsedPmsVessel = {
  name: string;
  filename: string;
  reportDate: string | null;
  totalJobs: number;
  overdueJobs: number;
  completedJobs: number;
  overduePct: number;
  status: PmsStatus;
  me: PmsComponent;
  ae: PmsComponent;
  components: PmsComponent[];
  meRunningHours: PmsRunningHours;
  aeRunningHours: Record<string, PmsRunningHours>;
  meOverdueCount: number;
  aeOverdueCount: number;
  overdueJobsList: PmsOverdueJob[];
};

export type PmsVesselSummary = {
  vesselId: string;
  reportId: string;
  name: string;
  period: string;
  sourceFileName: string | null;
  reportDate: string | null;
  totalJobs: number;
  overdueJobs: number;
  completedJobs: number;
  overduePct: number;
  status: PmsStatus;
  me: PmsComponent;
  ae: PmsComponent;
  meRunningHours: PmsRunningHours;
  aeRunningHours: Record<string, PmsRunningHours>;
  meOverdueCount: number;
  aeOverdueCount: number;
};

export type PmsVesselDetail = PmsVesselSummary & {
  components: PmsComponent[];
  jobs: PmsOverdueJob[];
};

export type PmsFleetOverdueJob = PmsOverdueJob & {
  id: string;
  vesselId: string;
  vesselName: string;
  period: string;
};

type SheetRow = unknown[];

const STATUS_ORDER: Record<PmsStatus, number> = {
  CRITICAL: 0,
  WARNING: 1,
  OK: 2,
  "NO DATA": 3,
};

function roundOne(value: number) {
  return Math.round(value * 10) / 10;
}

function numeric(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function cleanText(value: unknown) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function statusFromPct(total: number, pct: number): PmsStatus {
  if (total === 0) return "NO DATA";
  if (pct <= 6) return "OK";
  if (pct <= 15) return "WARNING";
  return "CRITICAL";
}

function emptyComponent(name: string): PmsComponent {
  return { name, total: 0, overdue: 0, completed: 0, pct: 0, status: "NO DATA" };
}

function normalizeStatus(value: unknown, total: number, pct: number): PmsStatus {
  const status = cleanText(value).toUpperCase();
  if (status === "OK" || status === "WARNING" || status === "CRITICAL") return status;
  return statusFromPct(total, pct);
}

function findSheet(workbook: XLSX.WorkBook, expectedName: string) {
  const sheetName = workbook.SheetNames.find(
    (name) => name.trim().toUpperCase() === expectedName.toUpperCase(),
  );
  return sheetName ? workbook.Sheets[sheetName] : undefined;
}

function rowsFromSheet(sheet: XLSX.WorkSheet | undefined): SheetRow[] {
  if (!sheet) return [];
  return XLSX.utils.sheet_to_json<SheetRow>(sheet, {
    header: 1,
    defval: null,
    raw: true,
  });
}

function detectVesselName(workbook: XLSX.WorkBook, filename: string) {
  for (const sheetName of ["DASHBOARD", "ME", "AE"]) {
    const rows = rowsFromSheet(findSheet(workbook, sheetName));
    const maxRows = sheetName === "DASHBOARD" ? 5 : 3;
    for (const row of rows.slice(0, maxRows)) {
      for (const value of row) {
        const text = cleanText(value);
        if (text.length > 3 && /\b(?:MT|GAS|MV|KM|TB|LCT)\s+[A-Z0-9]/i.test(text)) {
          return text;
        }
      }
    }
  }

  return filename
    .replace(/\.(xlsx|xlsm)$/i, "")
    .replace(
      /summary[_\s-]*pms|pms[_\s-]*(?:priode|periode)?[_\s-]*(?:mei|may|april|june|juni)?|20\d{2}/gi,
      " ",
    )
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function dateToIso(value: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime()) && value.getFullYear() > 2020) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(
      value.getDate(),
    ).padStart(2, "0")}`;
  }
  const text = cleanText(value);
  const match = text.match(
    /(?:report\s+as\s+of|tanggal\s+laporan)?\s*(\d{1,2})\s+([a-z]+)\s+(20\d{2})/i,
  );
  if (!match) return null;
  const months: Record<string, number> = {
    january: 1,
    february: 2,
    march: 3,
    april: 4,
    may: 5,
    june: 6,
    july: 7,
    august: 8,
    september: 9,
    october: 10,
    november: 11,
    december: 12,
    januari: 1,
    februari: 2,
    maret: 3,
    mei: 5,
    juni: 6,
    juli: 7,
    agustus: 8,
    oktober: 10,
    desember: 12,
  };
  const month = months[match[2].toLowerCase()];
  if (!month) return null;
  return `${match[3]}-${String(month).padStart(2, "0")}-${String(Number(match[1])).padStart(2, "0")}`;
}

function detectReportDate(rows: SheetRow[]) {
  for (const row of rows) {
    const reportDateIndex = row.findIndex((value) => /report\s*date/i.test(cleanText(value)));
    if (reportDateIndex < 0) continue;
    for (const value of row.slice(reportDateIndex + 1)) {
      const date = dateToIso(value);
      if (date) return date;
    }
  }
  return null;
}

function parseDashboard(rows: SheetRow[]) {
  let totalJobs = 0;
  let overdueJobs = 0;
  let completedJobs = 0;
  let overduePct = 0;
  let reportDate: string | null = null;
  const components: PmsComponent[] = [];
  const componentHeader = rows.find((row) =>
    row.some((value) => cleanText(value).toUpperCase() === "COMPONENT"),
  );
  const componentColumns = componentHeader
    ? {
        number: componentHeader.findIndex((value) => cleanText(value).toUpperCase() === "NO."),
        name: componentHeader.findIndex((value) => cleanText(value).toUpperCase() === "COMPONENT"),
        total: componentHeader.findIndex(
          (value) => cleanText(value).toUpperCase() === "TOTAL JOBS",
        ),
        overdue: componentHeader.findIndex((value) => cleanText(value).toUpperCase() === "OVERDUE"),
        completed: componentHeader.findIndex(
          (value) => cleanText(value).toUpperCase() === "COMPLETED",
        ),
        pct: componentHeader.findIndex((value) => cleanText(value).toUpperCase() === "OVERDUE %"),
        status: componentHeader.findIndex((value) => cleanText(value).toUpperCase() === "STATUS"),
      }
    : null;

  for (const row of rows) {
    if (!reportDate) {
      reportDate = row.map(dateToIso).find(Boolean) ?? null;
    }

    if (totalJobs === 0) {
      const values = row.filter((value) => value !== null);
      const [total, overdue, completed, pct] = values;
      if (
        Number.isInteger(total) &&
        Number(total) > 10 &&
        Number.isInteger(overdue) &&
        Number.isInteger(completed) &&
        numeric(pct) !== null &&
        Number(pct) >= 0 &&
        Number(pct) <= 1
      ) {
        totalJobs = Number(total);
        overdueJobs = Number(overdue);
        completedJobs = Number(completed);
        overduePct = roundOne(Number(pct) * 100);
      }
    }

    const numberIndex = componentColumns?.number ?? 1;
    const nameIndex = componentColumns?.name ?? 2;
    const totalIndex = componentColumns?.total ?? 4;
    const overdueIndex = componentColumns?.overdue ?? 5;
    const completedIndex = componentColumns?.completed ?? 6;
    const pctIndex = componentColumns?.pct ?? 7;
    const statusIndex = componentColumns?.status ?? 8;
    if (
      numberIndex >= 0 &&
      Number.isInteger(row[numberIndex]) &&
      Number(row[numberIndex]) >= 1 &&
      Number(row[numberIndex]) <= 20
    ) {
      const name = cleanText(row[nameIndex]);
      const total = numeric(row[totalIndex]);
      if (!name || total === null) continue;
      const overdue = numeric(row[overdueIndex]) ?? 0;
      const completed = numeric(row[completedIndex]) ?? 0;
      const rawPct = numeric(row[pctIndex]) ?? 0;
      const pct = roundOne(rawPct <= 1 ? rawPct * 100 : rawPct);
      components.push({
        name,
        total: Math.round(total),
        overdue: Math.round(overdue),
        completed: Math.round(completed),
        pct,
        status: normalizeStatus(row[statusIndex], total, pct),
      });
    }
  }

  if (totalJobs === 0 && components.length > 0) {
    totalJobs = components.reduce((sum, component) => sum + component.total, 0);
    overdueJobs = components.reduce((sum, component) => sum + component.overdue, 0);
    completedJobs = components.reduce((sum, component) => sum + component.completed, 0);
    overduePct = totalJobs ? roundOne((overdueJobs / totalJobs) * 100) : 0;
  }

  return {
    totalJobs,
    overdueJobs,
    completedJobs,
    overduePct,
    reportDate,
    status: statusFromPct(totalJobs, overduePct),
    components,
    me:
      components.find((component) => /main.*engine/i.test(component.name)) ??
      emptyComponent("Main Engine"),
    ae:
      components.find((component) => /auxiliary|aux.*engine/i.test(component.name)) ??
      emptyComponent("Auxiliary Engine"),
  };
}

function parseMeRunningHours(rows: SheetRow[]): PmsRunningHours {
  const result: PmsRunningHours = { rh: null, prevRh: null, thisMonth: null };
  for (const row of rows.slice(0, 8)) {
    const label = row.map(cleanText).find(Boolean)?.toUpperCase() ?? "";
    const number =
      row
        .slice(1)
        .map(numeric)
        .find((value) => value !== null) ?? null;
    if (number === null) continue;
    if (label.includes("PRESENT") && (label.includes("R/H") || label.includes("RUNNING"))) {
      result.rh = roundOne(number);
    } else if (label.includes("THIS MONTH") || label.includes("IN THE MONTH")) {
      result.thisMonth = roundOne(number);
    } else if (label.includes("PREV") || label.includes("PREVIOUS")) {
      result.prevRh = roundOne(number);
    }
  }
  if (
    result.thisMonth === null &&
    result.rh !== null &&
    result.prevRh !== null &&
    result.rh >= result.prevRh
  ) {
    result.thisMonth = roundOne(result.rh - result.prevRh);
  }
  return result;
}

function parseAeRunningHours(rows: SheetRow[]) {
  const result: Record<string, PmsRunningHours> = {};
  for (const row of rows.slice(0, 8)) {
    for (const value of row) {
      const unit = cleanText(value);
      if (!/^AE#\d+$/i.test(unit)) continue;
      const rh = numeric(row[4]);
      if (rh === null || rh <= 0) continue;
      const thisMonth = numeric(row[10]);
      const prevRh = numeric(row[11]);
      result[unit.toUpperCase()] = {
        rh: roundOne(rh),
        prevRh: prevRh === null ? null : roundOne(prevRh),
        thisMonth: thisMonth !== null && thisMonth > 0 ? roundOne(thisMonth) : null,
      };
    }
  }
  return result;
}

function detectAeSection(row: SheetRow, fallback: number) {
  if (row.length <= 4 || cleanText(row[0]) !== "02") return null;
  const description = cleanText(row[4]);
  if (!description.toUpperCase().includes("DIESEL")) return null;
  const match = description.match(/(?:NO\.?|NUMBER|#)\s*(\d+)\b/i);
  if (match) return Number(match[1]);
  const codeNumber = Number.parseInt(cleanText(row[2]), 10);
  return Number.isFinite(codeNumber) && codeNumber > 0 ? codeNumber : fallback;
}

function formatInterval(value: unknown) {
  const number = numeric(value);
  if (number !== null) return `${Math.trunc(number).toLocaleString("en-US")} RH`;
  if (value instanceof Date) return "Bulanan";
  return cleanText(value) || "-";
}

function parseOverdueJobs(rows: SheetRow[], engineType: PmsEngineType) {
  const items: PmsOverdueJob[] = [];
  let currentAe: string | null = null;
  let aeCounter = 0;

  for (const row of rows.slice(14)) {
    if (!row.slice(0, 12).some((value) => value !== null)) continue;
    if (engineType === "AE") {
      const sectionNumber = detectAeSection(row, aeCounter + 1);
      if (sectionNumber !== null) {
        aeCounter = Math.max(aeCounter, sectionNumber);
        currentAe = `AE#${sectionNumber}`;
      }
    }

    const description = cleanText(row[4]);
    const hoursSince = numeric(row[9]);
    if (
      hoursSince === null ||
      hoursSince >= 0 ||
      description.length <= 2 ||
      description.toUpperCase().includes("RUNNING HRS")
    ) {
      continue;
    }
    const overdueBy = roundOne(Math.abs(hoursSince));
    items.push({
      engineType,
      aeUnit: currentAe,
      description,
      count: 1,
      interval: formatInterval(row[8]),
      maxOverdue: overdueBy,
      minOverdue: overdueBy,
    });
  }

  return {
    count: items.length,
    jobs: items.sort((a, b) => b.maxOverdue - a.maxOverdue),
  };
}

export function parsePmsArrayBuffer(buffer: ArrayBuffer, filename: string): ParsedPmsVessel {
  if (!/\.(xlsx|xlsm)$/i.test(filename)) {
    throw new Error("Format file harus .xlsx atau .xlsm");
  }
  const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
  const dashboardSheet = findSheet(workbook, "DASHBOARD");
  const meSheet = findSheet(workbook, "ME");
  const aeSheet = findSheet(workbook, "AE");
  if (!dashboardSheet) throw new Error("Sheet DASHBOARD tidak ditemukan");
  if (!meSheet) throw new Error("Sheet ME tidak ditemukan");
  if (!aeSheet) throw new Error("Sheet AE tidak ditemukan");

  const dashboard = parseDashboard(rowsFromSheet(dashboardSheet));
  const meRows = rowsFromSheet(meSheet);
  const aeRows = rowsFromSheet(aeSheet);
  const meOverdue = parseOverdueJobs(meRows, "ME");
  const aeOverdue = parseOverdueJobs(aeRows, "AE");

  return {
    name: detectVesselName(workbook, filename),
    filename,
    reportDate: detectReportDate([...meRows, ...aeRows]) ?? dashboard.reportDate,
    totalJobs: dashboard.totalJobs,
    overdueJobs: dashboard.overdueJobs,
    completedJobs: dashboard.completedJobs,
    overduePct: dashboard.overduePct,
    status: dashboard.status,
    me: dashboard.me,
    ae: dashboard.ae,
    components: dashboard.components,
    meRunningHours: parseMeRunningHours(meRows),
    aeRunningHours: parseAeRunningHours(aeRows),
    meOverdueCount: meOverdue.count,
    aeOverdueCount: aeOverdue.count,
    overdueJobsList: [...meOverdue.jobs, ...aeOverdue.jobs],
  };
}

export async function parsePmsWorkbook(file: File): Promise<ParsedPmsVessel> {
  return parsePmsArrayBuffer(await file.arrayBuffer(), file.name);
}

function normalizedVesselName(name: string) {
  return name.replace(/\s+/g, " ").trim().toUpperCase();
}

type LocalPmsReport = PmsVesselDetail & {
  normalizedName: string;
  savedAt: string;
};

const LOCAL_DB_NAME = "bks-heri-control";
const LOCAL_DB_VERSION = 1;
const LOCAL_REPORT_STORE = "pms_reports";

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
        store.createIndex("period", "period", { unique: false });
        store.createIndex("vesselId", "vesselId", { unique: false });
        store.createIndex("normalizedName", "normalizedName", { unique: false });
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
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("Transaksi database lokal gagal"));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("Transaksi database lokal dibatalkan"));
  });
}

async function getLocalReports() {
  const database = await openLocalDatabase();
  try {
    const transaction = database.transaction(LOCAL_REPORT_STORE, "readonly");
    return await requestResult(
      transaction.objectStore(LOCAL_REPORT_STORE).getAll() as IDBRequest<LocalPmsReport[]>,
    );
  } finally {
    database.close();
  }
}

export async function savePmsVessels(period: string, vessels: ParsedPmsVessel[]) {
  const existingReports = await getLocalReports();
  const database = await openLocalDatabase();
  try {
    const transaction = database.transaction(LOCAL_REPORT_STORE, "readwrite");
    const store = transaction.objectStore(LOCAL_REPORT_STORE);

    for (const vessel of vessels) {
      const normalizedName = normalizedVesselName(vessel.name);
      const existingVessel = existingReports.find(
        (report) => report.normalizedName === normalizedName,
      );
      const existingReport = existingReports.find(
        (report) => report.normalizedName === normalizedName && report.period === period,
      );
      const vesselId = existingVessel?.vesselId ?? crypto.randomUUID();
      const reportId = existingReport?.reportId ?? crypto.randomUUID();
      const report: LocalPmsReport = {
        vesselId,
        reportId,
        normalizedName,
        savedAt: new Date().toISOString(),
        name: vessel.name,
        period,
        sourceFileName: vessel.filename,
        reportDate: vessel.reportDate,
        totalJobs: vessel.totalJobs,
        overdueJobs: vessel.overdueJobs,
        completedJobs: vessel.completedJobs,
        overduePct: vessel.overduePct,
        status: vessel.status,
        me: vessel.me,
        ae: vessel.ae,
        components: vessel.components,
        meRunningHours: vessel.meRunningHours,
        aeRunningHours: vessel.aeRunningHours,
        meOverdueCount: vessel.meOverdueCount,
        aeOverdueCount: vessel.aeOverdueCount,
        jobs: vessel.overdueJobsList,
      };
      store.put(report);
    }

    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}

export async function deletePmsReport(reportId: string) {
  const database = await openLocalDatabase();
  try {
    const transaction = database.transaction(LOCAL_REPORT_STORE, "readwrite");
    transaction.objectStore(LOCAL_REPORT_STORE).delete(reportId);
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}

export async function deletePmsPeriod(period: string) {
  const reports = await getLocalReports();
  const reportIds = reports
    .filter((report) => report.period === period)
    .map((report) => report.reportId);
  if (reportIds.length === 0) return;

  const database = await openLocalDatabase();
  try {
    const transaction = database.transaction(LOCAL_REPORT_STORE, "readwrite");
    const store = transaction.objectStore(LOCAL_REPORT_STORE);
    for (const reportId of reportIds) store.delete(reportId);
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}

export async function listPmsPeriods() {
  if (typeof window === "undefined") return [];
  const reports = await getLocalReports();
  return [...new Set(reports.map((report) => report.period))].sort((a, b) => b.localeCompare(a));
}

export async function listPmsFleet(period?: string): Promise<PmsVesselSummary[]> {
  if (typeof window === "undefined") return [];
  const reports = await getLocalReports();
  let selectedPeriod = period;
  if (!selectedPeriod) {
    selectedPeriod = [...new Set(reports.map((report) => report.period))].sort((a, b) =>
      b.localeCompare(a),
    )[0];
  }
  if (!selectedPeriod) return [];

  return reports
    .filter((report) => report.period === selectedPeriod)
    .map(
      ({
        components: _components,
        jobs: _jobs,
        normalizedName: _normalizedName,
        savedAt: _savedAt,
        ...summary
      }) => summary,
    )
    .sort(
      (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name),
    );
}

export async function listPmsOverdueJobs(period?: string): Promise<PmsFleetOverdueJob[]> {
  if (typeof window === "undefined") return [];
  const reports = await getLocalReports();
  const selectedPeriod =
    period ??
    [...new Set(reports.map((report) => report.period))].sort((a, b) => b.localeCompare(a))[0];
  if (!selectedPeriod) return [];

  return reports
    .filter((report) => report.period === selectedPeriod)
    .flatMap((report) =>
      report.jobs.flatMap((job, jobIndex) =>
        Array.from({ length: Math.max(1, job.count) }, (_, itemIndex) => ({
          ...job,
          count: 1,
          id: `${report.reportId}-${jobIndex}-${itemIndex}`,
          vesselId: report.vesselId,
          vesselName: report.name,
          period: report.period,
        })),
      ),
    );
}

export async function getPmsVesselDetail(
  vesselId: string,
  period?: string,
): Promise<PmsVesselDetail | null> {
  if (typeof window === "undefined") return null;
  const reports = (await getLocalReports())
    .filter((report) => report.vesselId === vesselId && (!period || report.period === period))
    .sort((a, b) => b.period.localeCompare(a.period));
  const report = reports[0];
  if (!report) return null;
  const { normalizedName: _normalizedName, savedAt: _savedAt, ...detail } = report;
  return detail;
}
