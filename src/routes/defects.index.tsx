import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  CheckCircle2,
  FileWarning,
  Search,
  Ship,
  Trash2,
  Upload,
  Wrench,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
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
  deleteAllDefectReports,
  deleteDefectReport,
  listDefectReports,
  type DefectItem,
  type DefectPriority,
  type DefectStatus,
  type StoredDefectReport,
} from "@/lib/defects";

export const Route = createFileRoute("/defects/")({
  head: () => ({ meta: [{ title: "Defect List | BKS HERI Control" }] }),
  component: DefectDashboard,
});

type FleetDefect = DefectItem & {
  reportId: string;
  vesselName: string;
  sourceFileName: string;
};

function formatDate(value: string | null) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}

function getReportLastUpdate(report: StoredDefectReport) {
  const inspectionDates = report.defects
    .map((defect) => defect.inspectionDate)
    .filter((value): value is string => Boolean(value));

  return inspectionDates.sort((a, b) => b.localeCompare(a))[0] ?? null;
}

function formatReportLastUpdate(report: StoredDefectReport) {
  const lastUpdate = getReportLastUpdate(report);
  if (!lastUpdate) return "-";

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
  }).format(new Date(`${lastUpdate}T00:00:00`));
}

function DefectDashboard() {
  const queryClient = useQueryClient();
  const reportsQ = useQuery({ queryKey: ["defect-reports"], queryFn: listDefectReports });
  const reports = useMemo(() => reportsQ.data ?? [], [reportsQ.data]);
  const defects = useMemo(
    () =>
      reports.flatMap((report) =>
        report.defects.map((defect) => ({
          ...defect,
          reportId: report.reportId,
          vesselName: report.vesselName,
          sourceFileName: report.sourceFileName,
        })),
      ),
    [reports],
  );
  const [search, setSearch] = useState("");
  const [vessel, setVessel] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [priority, setPriority] = useState("ALL");
  const [category, setCategory] = useState("ALL");

  const vessels = useMemo(
    () => [...new Set(reports.map((report) => report.vesselName))].sort(),
    [reports],
  );
  const categories = useMemo(
    () => [...new Set(defects.map((defect) => defect.category))].sort(),
    [defects],
  );
  const filtered = useMemo(() => {
    const needle = search.toLowerCase().trim();
    return defects
      .filter((defect) => vessel === "ALL" || defect.vesselName === vessel)
      .filter((defect) => status === "ALL" || defect.status === status)
      .filter((defect) => priority === "ALL" || defect.priority === priority)
      .filter((defect) => category === "ALL" || defect.category === category)
      .filter(
        (defect) =>
          !needle ||
          [
            defect.vesselName,
            defect.description,
            defect.category,
            defect.inspectedBy,
            defect.requisitionNo,
            defect.actionPlan,
            defect.actionTaken,
          ].some((value) => value.toLowerCase().includes(needle)),
      )
      .sort(
        (a, b) =>
          a.vesselName.localeCompare(b.vesselName) ||
          statusOrder(a.status) - statusOrder(b.status) ||
          (a.targetDate ?? "9999").localeCompare(b.targetDate ?? "9999"),
      );
  }, [category, defects, priority, search, status, vessel]);

  const deleteReport = useMutation({
    mutationFn: deleteDefectReport,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["defect-reports"] });
      toast.success("Laporan Defect List dihapus");
    },
    onError: () => toast.error("Laporan tidak dapat dihapus"),
  });
  const deleteAll = useMutation({
    mutationFn: deleteAllDefectReports,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["defect-reports"] });
      toast.success("Semua data Defect List dihapus");
    },
    onError: () => toast.error("Data tidak dapat dihapus"),
  });

  const totals = {
    open: defects.filter((item) => item.status === "OPEN").length,
    overdue: defects.filter((item) => item.status === "OVERDUE").length,
    progress: defects.filter((item) => item.status === "IN PROGRESS").length,
    closed: defects.filter((item) => item.status === "CLOSED").length,
  };

  function resetFilters() {
    setSearch("");
    setVessel("ALL");
    setStatus("ALL");
    setPriority("ALL");
    setCategory("ALL");
  }

  return (
    <div className="space-y-7 pb-10">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-blue-600 p-7 text-white shadow-xl md:p-9">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(34,211,238,0.24),transparent_35%),radial-gradient(circle_at_bottom_left,rgba(37,99,235,0.2),transparent_38%)]" />
        <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full border border-white/10" />
        <div className="absolute right-20 top-12 h-32 w-32 rounded-full border border-cyan-300/10" />
        <div className="relative z-10 grid items-center gap-7 lg:grid-cols-[1fr_245px]">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
              Fleet Defect Control
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">
              Defect List Dashboard
            </h1>
            <p className="mt-3 max-w-3xl text-blue-100">
              Pantau seluruh temuan kapal, prioritas penanganan, target penyelesaian, dan progres
              close-out dalam satu tampilan.
            </p>
            <Button asChild className="mt-6 bg-white text-blue-950 shadow-lg hover:bg-cyan-50">
              <Link to="/defects/upload">
                <Upload className="mr-2 h-4 w-4" />
                Upload Excel / Folder
              </Link>
            </Button>
          </div>
          <div className="rounded-2xl border border-white/20 bg-white p-5 shadow-2xl">
            <img
              src="/bks-ship-management-logo.png"
              alt="BKS Ship Management"
              className="mx-auto h-auto max-h-28 w-full object-contain"
            />
            <div className="mt-4 border-t border-blue-100 pt-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-900">
                Ship Management
              </p>
              <p className="mt-1 text-[10px] text-slate-500">Fleet Technical Control</p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        <Metric icon={Ship} label="Vessels" value={vessels.length} color="blue" />
        <Metric icon={FileWarning} label="Total defects" value={defects.length} color="slate" />
        <Metric icon={AlertTriangle} label="Overdue" value={totals.overdue} color="red" />
        <Metric icon={Wrench} label="Open" value={totals.open} color="orange" />
        <Metric icon={Wrench} label="In progress" value={totals.progress} color="amber" />
        <Metric icon={CheckCircle2} label="Closed" value={totals.closed} color="green" />
      </div>

      {reports.length === 0 && !reportsQ.isLoading ? (
        <Card>
          <CardContent className="flex flex-col items-center py-16 text-center">
            <FileSpreadsheetIcon />
            <h2 className="mt-4 text-xl font-semibold">Belum ada data Defect List</h2>
            <p className="mt-2 max-w-lg text-sm text-muted-foreground">
              Upload satu atau beberapa workbook, atau pilih folder yang berisi laporan seluruh
              kapal.
            </p>
            <Button asChild className="mt-5">
              <Link to="/defects/upload">Mulai upload</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <section className="rounded-2xl border border-blue-100 bg-card p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold text-blue-950">Fleet defect summary</h2>
                <p className="text-xs text-muted-foreground">
                  Laporan terbaru yang tersimpan di database lokal browser
                </p>
              </div>
              <Button
                variant="destructive"
                size="sm"
                disabled={deleteAll.isPending}
                onClick={() => {
                  if (window.confirm("Hapus seluruh data Defect List?")) deleteAll.mutate();
                }}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Delete all
              </Button>
            </div>
            <VesselSummary
              reports={reports}
              onDelete={(reportId) => deleteReport.mutate(reportId)}
            />
          </section>

          <section className="overflow-hidden rounded-2xl border border-blue-100 bg-card shadow-sm">
            <div className="border-b p-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-blue-950">Complete Defect List</h2>
                  <p className="text-sm text-muted-foreground">
                    Menampilkan {filtered.length.toLocaleString()} dari{" "}
                    {defects.length.toLocaleString()} item
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  Reset filter
                </Button>
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search vessel, defect, action..."
                    className="pl-9"
                  />
                </div>
                <FilterSelect
                  value={vessel}
                  onChange={setVessel}
                  label="All vessels"
                  items={vessels}
                />
                <FilterSelect
                  value={status}
                  onChange={setStatus}
                  label="All statuses"
                  items={["OVERDUE", "OPEN", "IN PROGRESS", "CLOSED"]}
                />
                <FilterSelect
                  value={priority}
                  onChange={setPriority}
                  label="All priorities"
                  items={["URGENT", "IMPORTANT", "NORMAL", "DRY DOCK"]}
                />
                <FilterSelect
                  value={category}
                  onChange={setCategory}
                  label="All categories"
                  items={categories}
                />
              </div>
            </div>
            <Table className="table-fixed text-xs">
              <TableHeader>
                <TableRow className="bg-gradient-to-r from-blue-950 via-blue-900 to-blue-700 hover:from-blue-950 hover:via-blue-900 hover:to-blue-700">
                  <TableHead className="w-[11%] px-2 text-white">Vessel</TableHead>
                  <TableHead className="w-[4%] px-1 text-white">No.</TableHead>
                  <TableHead className="w-[22%] px-2 text-white">Deficiency description</TableHead>
                  <TableHead className="w-[13%] px-2 text-white">Category</TableHead>
                  <TableHead className="w-[8%] px-1 text-white">Priority</TableHead>
                  <TableHead className="w-[8%] px-1 text-white">Inspection</TableHead>
                  <TableHead className="w-[8%] px-1 text-white">Target</TableHead>
                  <TableHead className="w-[8%] px-1 text-white">Status</TableHead>
                  <TableHead className="w-[18%] px-2 text-white">Action / progress</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((defect) => (
                  <TableRow key={`${defect.reportId}-${defect.id}`}>
                    <TableCell className="break-words px-2 align-top font-semibold">
                      {defect.vesselName}
                    </TableCell>
                    <TableCell className="px-1 align-top">{defect.number}</TableCell>
                    <TableCell className="break-words px-2 align-top">
                      <p className="font-medium leading-5">{defect.description}</p>
                      {defect.inspectedBy && (
                        <p className="mt-1 break-words text-[11px] text-muted-foreground">
                          Inspected by {defect.inspectedBy}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="break-words px-2 align-top text-[11px] leading-4">
                      {defect.category}
                    </TableCell>
                    <TableCell className="px-1 align-top">
                      <PriorityBadge priority={defect.priority} />
                    </TableCell>
                    <TableCell className="px-1 align-top leading-4">
                      {formatDate(defect.inspectionDate)}
                    </TableCell>
                    <TableCell className="px-1 align-top leading-4">
                      {formatDate(defect.targetDate)}
                    </TableCell>
                    <TableCell className="px-1 align-top">
                      <StatusBadge status={defect.status} />
                    </TableCell>
                    <TableCell className="break-words px-2 align-top text-[11px] leading-4">
                      {defect.actionTaken || defect.actionPlan || "-"}
                      {defect.requisitionNo && (
                        <p className="mt-1 font-medium text-blue-700">
                          REQ: {defect.requisitionNo}
                        </p>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={9} className="h-28 text-center text-muted-foreground">
                      Tidak ada data yang sesuai dengan filter.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </section>
        </>
      )}
    </div>
  );
}

function statusOrder(status: DefectStatus) {
  return { OVERDUE: 0, OPEN: 1, "IN PROGRESS": 2, CLOSED: 3 }[status];
}

function Metric({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: typeof Ship;
  label: string;
  value: number;
  color: "blue" | "slate" | "red" | "orange" | "amber" | "green";
}) {
  const colors = {
    blue: "bg-blue-50 text-blue-600",
    slate: "bg-slate-100 text-slate-700",
    red: "bg-red-50 text-red-600",
    orange: "bg-orange-50 text-orange-600",
    amber: "bg-amber-50 text-amber-600",
    green: "bg-emerald-50 text-emerald-600",
  };
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${colors[color]}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-2xl font-bold">{value.toLocaleString()}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function VesselSummary({
  reports,
  onDelete,
}: {
  reports: StoredDefectReport[];
  onDelete: (reportId: string) => void;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Vessel</TableHead>
          <TableHead>File</TableHead>
          <TableHead className="text-center">Total</TableHead>
          <TableHead className="text-center">Overdue</TableHead>
          <TableHead className="text-center">Open</TableHead>
          <TableHead className="text-center">Closed</TableHead>
          <TableHead className="whitespace-nowrap text-center">Dry Dock</TableHead>
          <TableHead>Last Update</TableHead>
          <TableHead className="text-right">Action</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {reports.map((report) => (
          <TableRow key={report.reportId}>
            <TableCell className="font-semibold">{report.vesselName}</TableCell>
            <TableCell className="max-w-64 truncate text-xs text-muted-foreground">
              {report.sourceFileName}
            </TableCell>
            <TableCell className="text-center">{report.defects.length}</TableCell>
            <TableCell className="text-center font-semibold text-red-600">
              {report.defects.filter((item) => item.status === "OVERDUE").length}
            </TableCell>
            <TableCell className="text-center">
              {report.defects.filter((item) => item.status === "OPEN").length}
            </TableCell>
            <TableCell className="text-center text-emerald-700">
              {report.defects.filter((item) => item.status === "CLOSED").length}
            </TableCell>
            <TableCell className="text-center font-semibold text-violet-700">
              {report.defects.filter((item) => item.priority === "DRY DOCK").length}
            </TableCell>
            <TableCell className="whitespace-nowrap text-xs">
              {formatReportLastUpdate(report)}
            </TableCell>
            <TableCell className="text-right">
              <Button
                variant="ghost"
                size="icon"
                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                onClick={() => {
                  if (window.confirm(`Hapus laporan ${report.vesselName}?`))
                    onDelete(report.reportId);
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function FilterSelect({
  value,
  onChange,
  label,
  items,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  items: string[];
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
            {item}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function StatusBadge({ status }: { status: DefectStatus }) {
  const styles = {
    OVERDUE: "bg-red-600 text-white",
    OPEN: "bg-orange-100 text-orange-800",
    "IN PROGRESS": "bg-blue-100 text-blue-800",
    CLOSED: "bg-emerald-100 text-emerald-800",
  };
  return <Badge className={`whitespace-nowrap ${styles[status]}`}>{status}</Badge>;
}

function PriorityBadge({ priority }: { priority: DefectPriority }) {
  const styles = {
    URGENT: "border-red-300 bg-red-50 text-red-700",
    IMPORTANT: "border-orange-300 bg-orange-50 text-orange-700",
    NORMAL: "border-slate-300 bg-slate-50 text-slate-700",
    "DRY DOCK": "border-violet-300 bg-violet-50 text-violet-700",
  };
  return (
    <Badge variant="outline" className={`whitespace-nowrap ${styles[priority]}`}>
      {priority}
    </Badge>
  );
}

function FileSpreadsheetIcon() {
  return (
    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
      <FileWarning className="h-7 w-7" />
    </div>
  );
}
