import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CalendarDays,
  Fuel,
  Gauge,
  MapPin,
  Navigation,
  Search,
  Ship,
  Trash2,
  Upload,
  Waves,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  deleteAllNoonReports,
  deleteNoonReport,
  listNoonReports,
  type NoonFuelData,
  type StoredNoonReport,
} from "@/lib/noon-reports";

export const Route = createFileRoute("/noon-report/")({
  head: () => ({ meta: [{ title: "Noon Report | BKS HERI Control" }] }),
  component: NoonReportDashboard,
});

function formatDate(value: string | null) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}

function formatNumber(value: number | null, digits = 1) {
  return value == null
    ? "-"
    : value.toLocaleString("en-US", { maximumFractionDigits: digits });
}

function totalFuel(data: NoonFuelData) {
  return [data.hsfo, data.lsfo, data.mfo, data.mdo, data.hsd].reduce<number>(
    (sum, value) => sum + (value ?? 0),
    0,
  );
}

const EMPTY_FUEL: NoonFuelData = {
  hsfo: null,
  lsfo: null,
  mfo: null,
  mdo: null,
  hsd: null,
  lo: null,
  freshWater: null,
};

function operationalSpeed(report: StoredNoonReport) {
  if (report.averageSpeed != null && report.averageSpeed > 0) return report.averageSpeed;
  if (report.generalAverageSpeed != null && report.generalAverageSpeed > 0) {
    return report.generalAverageSpeed;
  }
  return report.bySpeed ?? report.averageSpeed;
}

type FleetPeriodSummary = {
  vesselName: string;
  firstDate: string;
  lastDate: string;
  reportCount: number;
  sailingReportCount: number;
  actualSpeed: number | null;
  referenceSpeed: number | null;
  rpm: number | null;
  totalDistance: number;
  averageRob: number | null;
  averageSupply: number | null;
  averageConsumption: number | null;
  averageCargoPump: number | null;
  latestReport: StoredNoonReport;
};

function average(values: number[]) {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function averageFuel(reports: StoredNoonReport[], field: "rob" | "supply" | "consumption") {
  return average(
    reports
      .map((report) => totalFuel(report[field] ?? EMPTY_FUEL))
      .filter((value) => value > 0),
  );
}

function summarizeFleetPeriods(reports: StoredNoonReport[]): FleetPeriodSummary[] {
  const grouped = new Map<string, StoredNoonReport[]>();
  reports.forEach((report) => {
    const vesselReports = grouped.get(report.vesselName) ?? [];
    vesselReports.push(report);
    grouped.set(report.vesselName, vesselReports);
  });

  return [...grouped.entries()]
    .map(([vesselName, vesselReports]) => {
      const ordered = [...vesselReports].sort((a, b) =>
        a.reportDate.localeCompare(b.reportDate),
      );
      const sailingReports = ordered.filter(
        (report) =>
          (report.distanceRun ?? 0) > 0 ||
          (report.steamingTime ?? 0) > 0 ||
          (operationalSpeed(report) ?? 0) > 0,
      );
      const totalDistance = sailingReports.reduce(
        (sum, report) => sum + Math.max(0, report.distanceRun ?? 0),
        0,
      );
      const validSpeeds = sailingReports
        .map(operationalSpeed)
        .filter((value): value is number => value != null && value > 0 && value < 40);
      const latestValidRpm = [...ordered]
        .reverse()
        .map((report) => report.rpm)
        .find((value): value is number => value != null && value >= 50 && value < 500);
      const cargoPumpRates = ordered.flatMap((report) =>
        (report.cargo ?? [])
          .map((cargo) => cargo.pumpRate)
          .filter((value): value is number => value != null && value >= 0),
      );

      return {
        vesselName,
        firstDate: ordered[0].reportDate,
        lastDate: ordered.at(-1)!.reportDate,
        reportCount: ordered.length,
        sailingReportCount: sailingReports.length,
        actualSpeed: average(validSpeeds),
        referenceSpeed: average(
          sailingReports
            .map((report) => report.bySpeed)
            .filter((value): value is number => value != null && value > 0 && value < 40),
        ),
        rpm: latestValidRpm ?? null,
        totalDistance,
        averageRob: averageFuel(ordered, "rob"),
        averageSupply: averageFuel(ordered, "supply"),
        averageConsumption: averageFuel(ordered, "consumption"),
        averageCargoPump: average(cargoPumpRates),
        latestReport: ordered.at(-1)!,
      };
    })
    .sort((a, b) => a.vesselName.localeCompare(b.vesselName));
}

function NoonReportDashboard() {
  const queryClient = useQueryClient();
  const reportsQ = useQuery({ queryKey: ["noon-reports"], queryFn: listNoonReports });
  const reports = reportsQ.data ?? [];
  const [search, setSearch] = useState("");
  const [vessel, setVessel] = useState("ALL");
  const [period, setPeriod] = useState("ALL");
  const [summaryFromDate, setSummaryFromDate] = useState("");
  const [summaryToDate, setSummaryToDate] = useState("");
  const vessels = useMemo(
    () => [...new Set(reports.map((report) => report.vesselName))].sort(),
    [reports],
  );
  const periods = useMemo(
    () => [...new Set(reports.map((report) => report.reportDate.slice(0, 7)))].sort().reverse(),
    [reports],
  );
  const filtered = useMemo(() => {
    const needle = search.toLowerCase().trim();
    return reports.filter(
      (report) =>
        (vessel === "ALL" || report.vesselName === vessel) &&
        (period === "ALL" || report.reportDate.startsWith(period)) &&
        (!needle ||
          [
            report.vesselName,
            report.currentLocation,
            report.from,
            report.to,
            report.voyageNumber,
            report.weather,
          ].some((value) => value.toLowerCase().includes(needle))),
    );
  }, [period, reports, search, vessel]);
  const summaryReports = useMemo(
    () =>
      reports.filter(
        (report) =>
          (!summaryFromDate || report.reportDate >= summaryFromDate) &&
          (!summaryToDate || report.reportDate <= summaryToDate),
      ),
    [reports, summaryFromDate, summaryToDate],
  );
  const fleetPeriodSummaries = useMemo(
    () => summarizeFleetPeriods(summaryReports),
    [summaryReports],
  );

  const remove = useMutation({
    mutationFn: deleteNoonReport,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["noon-reports"] });
      toast.success("Noon Report dihapus");
    },
  });
  const removeAll = useMutation({
    mutationFn: deleteAllNoonReports,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["noon-reports"] });
      toast.success("Semua Noon Report dihapus");
    },
  });

  const speedReports = filtered
    .map(operationalSpeed)
    .filter((speed): speed is number => speed != null && speed > 0);
  const averageSpeed =
    speedReports.reduce((sum, speed) => sum + speed, 0) / Math.max(1, speedReports.length);
  const totalDistance = filtered.reduce((sum, report) => sum + (report.distanceRun ?? 0), 0);
  const consumption = filtered.reduce(
    (sum, report) => sum + totalFuel(report.consumption ?? EMPTY_FUEL),
    0,
  );

  return (
    <div className="space-y-7 pb-10">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-cyan-600 p-7 text-white shadow-xl md:p-9">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(103,232,249,0.28),transparent_35%),radial-gradient(circle_at_bottom_left,rgba(37,99,235,0.25),transparent_40%)]" />
        <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full border border-white/10" />
        <div className="relative z-10 grid items-center gap-8 lg:grid-cols-[1fr_245px]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
              Voyage Performance Control
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">
              Noon Report Dashboard
            </h1>
            <p className="mt-3 max-w-3xl text-blue-100">
              Monitor posisi kapal, voyage progress, speed, distance, cuaca, ROB bunker, dan
              konsumsi harian seluruh fleet.
            </p>
            <Button asChild className="mt-6 bg-white text-blue-950 hover:bg-cyan-50">
              <Link to="/noon-report/upload">
                <Upload className="mr-2 h-4 w-4" />
                Upload Excel / Folder
              </Link>
            </Button>
          </div>
          <div className="rounded-2xl border border-white/20 bg-white p-5 shadow-2xl">
            <img
              src="/bks-ship-management-logo.png"
              alt="BKS Ship Management"
              className="mx-auto max-h-28 w-full object-contain"
            />
            <p className="mt-3 border-t border-blue-100 pt-3 text-center text-[10px] font-bold uppercase tracking-[0.2em] text-blue-900">
              Fleet Voyage Monitoring
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Metric icon={Ship} label="Vessels" value={vessels.length.toLocaleString()} />
        <Metric icon={CalendarDays} label="Reports" value={filtered.length.toLocaleString()} />
        <Metric icon={Gauge} label="Average speed" value={`${formatNumber(averageSpeed)} kn`} />
        <Metric icon={Navigation} label="Distance run" value={`${formatNumber(totalDistance)} NM`} />
        <Metric icon={Fuel} label="Fuel consumed" value={`${formatNumber(consumption, 2)} MT`} />
      </div>

      {reports.length === 0 && !reportsQ.isLoading ? (
        <Card className="border-blue-100">
          <CardContent className="flex flex-col items-center py-16 text-center">
            <Waves className="h-12 w-12 text-cyan-600" />
            <h2 className="mt-4 text-xl font-semibold">Belum ada data Noon Report</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Upload file satuan atau folder laporan kapal untuk memulai monitoring.
            </p>
            <Button asChild className="mt-5 bg-blue-700 hover:bg-blue-600">
              <Link to="/noon-report/upload">Mulai upload</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <section className="overflow-hidden rounded-2xl border border-blue-100 bg-card shadow-sm">
            <div className="border-b p-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-blue-950">
                    Fleet Operational Summary
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Nilai average per periode, kecuali RPM terbaru dan total Distance
                  </p>
                </div>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    if (window.confirm("Hapus seluruh data Noon Report?")) removeAll.mutate();
                  }}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete all
                </Button>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    From date
                  </label>
                  <Input
                    type="date"
                    value={summaryFromDate}
                    max={summaryToDate || undefined}
                    onChange={(event) => setSummaryFromDate(event.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    To date
                  </label>
                  <Input
                    type="date"
                    value={summaryToDate}
                    min={summaryFromDate || undefined}
                    onChange={(event) => setSummaryToDate(event.target.value)}
                  />
                </div>
                <Button
                  variant="outline"
                  className="self-end"
                  disabled={!summaryFromDate && !summaryToDate}
                  onClick={() => {
                    setSummaryFromDate("");
                    setSummaryToDate("");
                  }}
                >
                  Reset date
                </Button>
              </div>
            </div>
            <FleetOperations summaries={fleetPeriodSummaries} />
          </section>

          <section className="overflow-hidden rounded-2xl border border-blue-100 bg-card shadow-sm">
            <div className="border-b p-5">
              <div>
                <h2 className="text-lg font-semibold text-blue-950">Complete Noon Report</h2>
                <p className="text-sm text-muted-foreground">
                  Menampilkan {filtered.length.toLocaleString()} dari {reports.length.toLocaleString()} report
                </p>
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-3">
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search vessel, location, voyage..."
                    className="pl-9"
                  />
                </div>
                <Filter value={vessel} onChange={setVessel} label="All vessels" items={vessels} />
                <Filter
                  value={period}
                  onChange={setPeriod}
                  label="All periods"
                  items={periods}
                  format={(item) =>
                    new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(
                      new Date(`${item}-01T00:00:00`),
                    )
                  }
                />
              </div>
            </div>
            <ReportTable reports={filtered} onDelete={(id) => remove.mutate(id)} />
          </section>
        </>
      )}
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Ship;
  label: string;
  value: string;
}) {
  return (
    <Card className="border-blue-100">
      <CardContent className="flex items-center gap-3 p-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-100 to-cyan-50 text-blue-700">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-xl font-bold text-blue-950">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function FleetOperations({
  summaries,
}: {
  summaries: FleetPeriodSummary[];
}) {
  if (summaries.length === 0) {
    return (
      <p className="p-8 text-center text-sm text-muted-foreground">
        Tidak ada Noon Report pada range tanggal yang dipilih.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table className="text-xs">
        <TableHeader>
          <TableRow className="bg-blue-950 hover:bg-blue-950">
            {[
              "Vessel / Period",
              "Reports",
              "Avg Actual",
              "Avg Reference",
              "RPM",
              "Distance",
              "Avg ROB",
              "Avg Supply",
              "Avg Consumption",
              "Avg Cargo Pump",
              "Latest Data",
            ].map((heading) => (
              <TableHead key={heading} className="whitespace-nowrap text-white">
                {heading}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {summaries.map((summary) => (
            <TableRow key={summary.vesselName}>
              <TableCell className="min-w-52">
                <p className="font-semibold text-blue-950">{summary.vesselName}</p>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {formatDate(summary.firstDate)} - {formatDate(summary.lastDate)}
                </p>
              </TableCell>
              <TableCell>
                <p className="font-semibold">{summary.reportCount}</p>
                <p className="text-[10px] text-muted-foreground">
                  {summary.sailingReportCount} sailing
                </p>
              </TableCell>
              <TableCell className="whitespace-nowrap font-semibold text-blue-700">
                {formatNumber(summary.actualSpeed)} kn
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {formatNumber(summary.referenceSpeed)} kn
              </TableCell>
              <TableCell className="whitespace-nowrap font-semibold">
                {formatNumber(summary.rpm, 0)} RPM
              </TableCell>
              <TableCell className="whitespace-nowrap font-semibold">
                {formatNumber(summary.totalDistance)} NM
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {formatNumber(summary.averageRob, 2)} MT
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {formatNumber(summary.averageSupply, 2)} MT
              </TableCell>
              <TableCell className="whitespace-nowrap text-amber-700">
                {formatNumber(summary.averageConsumption, 2)} MT/day
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {formatNumber(summary.averageCargoPump, 2)} /hour
              </TableCell>
              <TableCell className="min-w-36">
                <p>{formatDate(summary.latestReport.reportDate)}</p>
                <p className="mt-1 max-w-44 truncate text-[10px] text-muted-foreground">
                  {summary.latestReport.currentLocation || "-"}
                </p>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function ReportTable({
  reports,
  onDelete,
}: {
  reports: StoredNoonReport[];
  onDelete: (id: string) => void;
}) {
  return (
    <Table className="text-xs">
      <TableHeader>
        <TableRow className="bg-blue-950 hover:bg-blue-950">
          {[
            "Vessel / Date",
            "Voyage / Location",
            "Speed / RPM",
            "Distance",
            "ROB bunker",
            "Supply",
            "Consumption",
            "Cargo pump",
            "Weather",
            "",
          ].map((heading) => (
            <TableHead key={heading} className="text-white">
              {heading}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {reports.map((report) => (
          <TableRow key={report.reportId}>
            <TableCell className="min-w-40 align-top">
              <p className="font-semibold">{report.vesselName}</p>
              <p className="mt-1 text-muted-foreground">{formatDate(report.reportDate)}</p>
            </TableCell>
            <TableCell className="min-w-48 align-top">
              <p>{report.voyageNumber || "-"}</p>
              <p className="mt-1 font-medium text-blue-700">
                <MapPin className="mr-1 inline h-3 w-3" />
                {report.currentLocation || "-"}
              </p>
              {(report.from || report.to) && (
                <p className="mt-1 text-muted-foreground">
                  {report.from || "-"} → {report.to || "-"}
                </p>
              )}
            </TableCell>
            <TableCell className="align-top">
              <p>{formatNumber(report.averageSpeed)} kn actual</p>
              <p className="mt-1 text-muted-foreground">
                {formatNumber(report.bySpeed ?? null)} kn reference
              </p>
              <p className="mt-1 font-medium text-blue-700">
                {formatNumber(report.rpm, 0)} RPM
              </p>
            </TableCell>
            <TableCell className="align-top">
              <p>{formatNumber(report.distanceRun)} NM run</p>
              <p className="mt-1 text-muted-foreground">
                {formatNumber(report.distanceToGo)} NM to go
              </p>
            </TableCell>
            <TableCell className="min-w-36 align-top">
              <FuelLines data={report.rob ?? EMPTY_FUEL} />
            </TableCell>
            <TableCell className="min-w-36 align-top">
              <FuelLines data={report.supply ?? EMPTY_FUEL} />
            </TableCell>
            <TableCell className="min-w-36 align-top">
              <FuelLines data={report.consumption ?? EMPTY_FUEL} suffix="/day" />
            </TableCell>
            <TableCell className="min-w-40 align-top">
              {(report.cargo ?? []).length
                ? report.cargo.map((item) => (
                    <p key={`${item.grade}-${item.cargoName}`}>
                      <span className="font-semibold">{item.cargoName || item.grade}</span>{" "}
                      {formatNumber(item.pumpRate, 3)}/h
                    </p>
                  ))
                : "-"}
            </TableCell>
            <TableCell className="max-w-52 align-top">{report.weather || "-"}</TableCell>
            <TableCell className="align-top">
              <DeleteButton report={report} onDelete={onDelete} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function FuelLines({
  data,
  suffix = "",
  includeFluids = false,
}: {
  data: NoonFuelData;
  suffix?: string;
  includeFluids?: boolean;
}) {
  const items = [
    ["HSFO", data.hsfo],
    ["LSFO", data.lsfo],
    ["MFO", data.mfo],
    ["MDO", data.mdo],
    ["HSD", data.hsd],
    ...(includeFluids
      ? ([
          ["LO", data.lo],
          ["FW", data.freshWater],
        ] as [string, number | null][])
      : []),
  ].filter((item) => item[1] != null) as [string, number][];
  return items.length ? (
    <>
      {items.map(([label, value]) => (
        <p key={label} className="flex items-baseline justify-between gap-2 border-b border-black/5 py-1 last:border-0">
          <span className="font-semibold">{label}</span>
          <span>
            {formatNumber(value, 3)} {label === "LO" ? "L" : "MT"}
            {suffix}
          </span>
        </p>
      ))}
    </>
  ) : (
    <span className="text-muted-foreground">-</span>
  );
}

function DeleteButton({
  report,
  onDelete,
  inverse = false,
}: {
  report: StoredNoonReport;
  onDelete: (id: string) => void;
  inverse?: boolean;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className={
        inverse
          ? "text-white hover:bg-white/15 hover:text-white"
          : "text-red-600 hover:bg-red-50 hover:text-red-700"
      }
      onClick={() => {
        if (window.confirm(`Hapus Noon Report ${report.vesselName} ${report.reportDate}?`)) {
          onDelete(report.reportId);
        }
      }}
    >
      <Trash2 className="h-4 w-4" />
    </Button>
  );
}

function Filter({
  value,
  onChange,
  label,
  items,
  format = (item) => item,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  items: string[];
  format?: (item: string) => string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="ALL">{label}</SelectItem>
        {items.map((item) => (
          <SelectItem key={item} value={item}>
            {format(item)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
