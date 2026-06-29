import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  Boxes,
  CalendarDays,
  CheckCircle2,
  FileSpreadsheet,
  Search,
  Ship,
  Trash2,
  Upload,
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
  criticalSpareStatus,
  deleteCriticalSpareReport,
  gasAltheaSample,
  listCriticalSpareReports,
  parseCriticalSpareWorkbook,
  saveCriticalSpareReport,
  type CriticalSpareItem,
  type CriticalSpareStatus,
} from "@/lib/critical-spares";

export const Route = createFileRoute("/critical-spare")({
  head: () => ({ meta: [{ title: "Critical Spare | BKS HERI Control" }] }),
  component: CriticalSpare,
});

const ALL = "ALL";

function statusBadge(status: CriticalSpareStatus) {
  if (status === "SUFFICIENT") {
    return <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">Sufficient</Badge>;
  }
  if (status === "BELOW MINIMUM") {
    return <Badge variant="destructive">Below minimum</Badge>;
  }
  if (status === "N/A") {
    return <Badge variant="secondary">N/A</Badge>;
  }
  return <Badge className="border-amber-200 bg-amber-50 text-amber-800">ROB not updated</Badge>;
}

function CriticalSpare() {
  const queryClient = useQueryClient();
  const reportsQ = useQuery({
    queryKey: ["critical-spare-reports"],
    queryFn: listCriticalSpareReports,
  });
  const reports = reportsQ.data?.length ? reportsQ.data : [gasAltheaSample];
  const [vesselId, setVesselId] = useState("");
  const [equipment, setEquipment] = useState(ALL);
  const [status, setStatus] = useState<CriticalSpareStatus | typeof ALL>(ALL);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const activeReport = reports.find((report) => report.reportId === vesselId) ?? reports[0];
  const isSample = activeReport?.reportId === gasAltheaSample.reportId;

  const equipmentOptions = useMemo(
    () => Array.from(new Set(activeReport?.items.map((item) => item.equipment) ?? [])),
    [activeReport],
  );
  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (activeReport?.items ?? []).filter((item) => {
      if (equipment !== ALL && item.equipment !== equipment) return false;
      if (status !== ALL && criticalSpareStatus(item) !== status) return false;
      if (
        query &&
        !`${item.equipment} ${item.component} ${item.spare} ${item.remarks}`
          .toLowerCase()
          .includes(query)
      )
        return false;
      return true;
    });
  }, [activeReport, equipment, search, status]);

  const allItems = reports.flatMap((report) => report.items);
  const belowMinimum = allItems.filter(
    (item) => criticalSpareStatus(item) === "BELOW MINIMUM",
  ).length;
  const missingRob = allItems.filter(
    (item) => criticalSpareStatus(item) === "ROB NOT UPDATED",
  ).length;
  const readyItems = allItems.filter((item) => criticalSpareStatus(item) === "SUFFICIENT").length;

  const deleteReport = useMutation({
    mutationFn: deleteCriticalSpareReport,
    onSuccess: async () => {
      setVesselId("");
      await queryClient.invalidateQueries({ queryKey: ["critical-spare-reports"] });
      toast.success("Data critical spare vessel dihapus");
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Data gagal dihapus"),
  });

  async function importWorkbook(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const report = await parseCriticalSpareWorkbook(file);
      await saveCriticalSpareReport(report);
      await queryClient.invalidateQueries({ queryKey: ["critical-spare-reports"] });
      setVesselId("");
      setEquipment(ALL);
      setStatus(ALL);
      toast.success(`${report.vesselName}: ${report.items.length} critical spare berhasil dibaca`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Workbook tidak dapat dibaca");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 pb-10">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-rose-950 to-orange-600 p-7 text-white shadow-xl md:p-9">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.2),transparent_32%)]" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-3xl">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
                <Boxes className="h-6 w-6" />
              </div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/75">
                Fleet Inventory Control
              </p>
            </div>
            <h1 className="mt-5 text-3xl font-bold tracking-tight md:text-4xl">Critical Spare</h1>
            <p className="mt-3 leading-7 text-white/80">
              Monitoring minimum stock dan remaining on board sesuai standardized critical spares
              list BKS.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center rounded-md bg-white px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-white/90">
            <Upload className="mr-2 h-4 w-4" />
            {busy ? "Reading workbook..." : "Import Critical Spare"}
            <input
              type="file"
              accept=".xlsx,.xlsm,.xls"
              className="sr-only"
              disabled={busy}
              onChange={(event) => {
                void importWorkbook(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={Ship} value={reports.length} label="Vessels" detail="Inventory coverage" />
        <Metric
          icon={Boxes}
          value={allItems.length}
          label="Critical items"
          detail="Registered spares"
        />
        <Metric
          icon={AlertTriangle}
          value={belowMinimum}
          label="Below minimum"
          detail="Replenishment required"
          tone="rose"
        />
        <Metric
          icon={FileSpreadsheet}
          value={missingRob}
          label="ROB not updated"
          detail={`${readyItems} items sufficient`}
          tone="amber"
        />
      </div>

      {activeReport && (
        <Card className="overflow-hidden border-slate-200 shadow-sm">
          <div className="border-b bg-slate-950 px-5 py-4 text-white">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-orange-300">
                  {activeReport.vesselType || "Vessel"} Critical Spare Register
                </p>
                <h2 className="mt-1 text-2xl font-bold">{activeReport.vesselName}</h2>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {activeReport.documentNumber && (
                  <Badge className="border-white/20 bg-white/10 text-white">
                    {activeReport.documentNumber}
                  </Badge>
                )}
                <Badge className="border-white/20 bg-white/10 text-white">
                  Rev. {activeReport.revision || "-"}
                </Badge>
                {activeReport.updateDate && (
                  <span className="flex items-center gap-1.5 text-white/75">
                    <CalendarDays className="h-4 w-4" />
                    Update{" "}
                    {new Date(`${activeReport.updateDate}T00:00:00`).toLocaleDateString("en-GB")}
                  </span>
                )}
              </div>
            </div>
          </div>

          <CardContent className="p-0">
            <div className="grid gap-3 border-b bg-slate-50 p-4 md:grid-cols-2 xl:grid-cols-[220px_240px_200px_1fr_auto]">
              <Select
                value={activeReport.reportId}
                onValueChange={(value) => {
                  setVesselId(value);
                  setEquipment(ALL);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select vessel" />
                </SelectTrigger>
                <SelectContent>
                  {reports.map((report) => (
                    <SelectItem key={report.reportId} value={report.reportId}>
                      {report.vesselName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={equipment} onValueChange={setEquipment}>
                <SelectTrigger>
                  <SelectValue placeholder="All equipment" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All equipment</SelectItem>
                  {equipmentOptions.map((value) => (
                    <SelectItem key={value} value={value}>
                      {value}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={status}
                onValueChange={(value) => setStatus(value as CriticalSpareStatus | typeof ALL)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="All status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All status</SelectItem>
                  <SelectItem value="SUFFICIENT">Sufficient</SelectItem>
                  <SelectItem value="BELOW MINIMUM">Below minimum</SelectItem>
                  <SelectItem value="ROB NOT UPDATED">ROB not updated</SelectItem>
                  <SelectItem value="N/A">N/A</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search component, spare, or remarks..."
                  className="pl-9"
                />
              </div>
              {!isSample && (
                <Button
                  variant="outline"
                  size="icon"
                  title="Delete vessel data"
                  onClick={() => deleteReport.mutate(activeReport.reportId)}
                  disabled={deleteReport.isPending}
                >
                  <Trash2 className="h-4 w-4 text-rose-600" />
                </Button>
              )}
            </div>

            <Table>
              <TableHeader>
                <TableRow className="bg-slate-100 hover:bg-slate-100">
                  <TableHead className="w-14 text-center">No.</TableHead>
                  <TableHead>Equipment / Component</TableHead>
                  <TableHead>Critical Spare</TableHead>
                  <TableHead className="text-center">Min.</TableHead>
                  <TableHead className="text-center">ROB</TableHead>
                  <TableHead>Unit</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Remarks</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredItems.map((item, index) => {
                  const previous = filteredItems[index - 1];
                  const firstInGroup = !previous || previous.equipment !== item.equipment;
                  return (
                    <TableRow
                      key={item.id}
                      className={firstInGroup && index > 0 ? "border-t-2 border-t-slate-300" : ""}
                    >
                      <TableCell className="text-center font-semibold text-slate-500">
                        {firstInGroup ? item.groupNumber : ""}
                      </TableCell>
                      <TableCell className="min-w-60">
                        {firstInGroup && (
                          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-orange-700">
                            {item.equipment}
                          </p>
                        )}
                        <p className="text-sm text-slate-700">{item.component}</p>
                      </TableCell>
                      <TableCell className="min-w-64 font-semibold text-slate-950">
                        {item.spare}
                      </TableCell>
                      <TableCell className="text-center font-semibold">
                        {item.minimumStock ?? "-"}
                      </TableCell>
                      <TableCell className="text-center font-semibold">
                        {item.rob ?? (item.robLabel || "-")}
                      </TableCell>
                      <TableCell>{item.unit || "-"}</TableCell>
                      <TableCell>{statusBadge(criticalSpareStatus(item))}</TableCell>
                      <TableCell className="max-w-80 whitespace-normal text-xs leading-5 text-muted-foreground">
                        {item.remarks || "-"}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {!filteredItems.length && (
                  <TableRow>
                    <TableCell colSpan={8} className="py-12 text-center text-muted-foreground">
                      No critical spare matches the selected filters.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-slate-50 px-5 py-3 text-xs text-muted-foreground">
              <span>
                {filteredItems.length} of {activeReport.items.length} items shown
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Source: {activeReport.sourceFileName} / {activeReport.sheetName}
              </span>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Metric({
  icon: Icon,
  value,
  label,
  detail,
  tone = "blue",
}: {
  icon: typeof Ship;
  value: number;
  label: string;
  detail: string;
  tone?: "blue" | "rose" | "amber";
}) {
  const styles = {
    blue: "bg-blue-50 text-blue-700",
    rose: "bg-rose-50 text-rose-700",
    amber: "bg-amber-50 text-amber-700",
  };
  return (
    <Card className="border-slate-200 shadow-sm">
      <CardContent className="flex items-center gap-3 p-4">
        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${styles[tone]}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-2xl font-bold text-slate-950">{value}</p>
          <p className="text-sm font-semibold">{label}</p>
          <p className="text-[11px] text-muted-foreground">{detail}</p>
        </div>
      </CardContent>
    </Card>
  );
}
