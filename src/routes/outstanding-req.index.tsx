import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CheckCircle2,
  Clock3,
  FileSpreadsheet,
  PackageCheck,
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
  deleteAllOutstandingReqReports,
  deleteOutstandingReqReport,
  isReqCompleted,
  listOutstandingReqReports,
  type OutstandingReqItem,
  type ReqDepartment,
} from "@/lib/outstanding-reqs";

export const Route = createFileRoute("/outstanding-req/")({
  head: () => ({ meta: [{ title: "Outstanding REQ | BKS HERI Control" }] }),
  component: OutstandingReqDashboard,
});

type FleetReq = OutstandingReqItem & {
  reportId: string;
  vesselName: string;
};

const ALL = "ALL";

function formatDate(value: string | null) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
  }).format(new Date(`${value}T00:00:00`));
}

function getLastReqDate(items: OutstandingReqItem[]) {
  return (
    items
      .map((item) => item.reqDate)
      .filter((value): value is string => Boolean(value))
      .sort((a, b) => b.localeCompare(a))[0] ?? null
  );
}

function OutstandingReqDashboard() {
  const queryClient = useQueryClient();
  const reportsQ = useQuery({
    queryKey: ["outstanding-req-reports"],
    queryFn: listOutstandingReqReports,
  });
  const reports = useMemo(() => reportsQ.data ?? [], [reportsQ.data]);
  const items = useMemo(
    () =>
      reports.flatMap((report) =>
        report.items.map((item) => ({
          ...item,
          reportId: report.reportId,
          vesselName: report.vesselName,
        })),
      ),
    [reports],
  );
  const [search, setSearch] = useState("");
  const [vessel, setVessel] = useState(ALL);
  const [department, setDepartment] = useState(ALL);
  const [completion, setCompletion] = useState(ALL);
  const statuses = useMemo(
    () => [...new Set(items.map((item) => item.status).filter(Boolean))].sort(),
    [items],
  );
  const [status, setStatus] = useState(ALL);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return items.filter((item) => {
      if (vessel !== ALL && item.vesselName !== vessel) return false;
      if (department !== ALL && item.department !== department) return false;
      if (status !== ALL && item.status !== status) return false;
      if (completion === "OUTSTANDING" && isReqCompleted(item)) return false;
      if (completion === "COMPLETED" && !isReqCompleted(item)) return false;
      return (
        !needle ||
        [
          item.vesselName,
          item.prNumber,
          item.category,
          item.defectNumber,
          item.description,
          item.status,
          item.deliveryPlace,
          item.remarks,
        ].some((value) => value.toLowerCase().includes(needle))
      );
    });
  }, [completion, department, items, search, status, vessel]);

  const completed = items.filter(isReqCompleted).length;
  const outstanding = items.length - completed;
  const deck = items.filter((item) => item.department === "DECK").length;
  const engine = items.filter((item) => item.department === "ENGINE").length;

  const deleteReport = useMutation({
    mutationFn: deleteOutstandingReqReport,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["outstanding-req-reports"] });
      toast.success("Laporan Outstanding REQ dihapus");
    },
    onError: () => toast.error("Laporan tidak dapat dihapus"),
  });
  const deleteAll = useMutation({
    mutationFn: deleteAllOutstandingReqReports,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["outstanding-req-reports"] });
      toast.success("Semua data Outstanding REQ dihapus");
    },
    onError: () => toast.error("Data tidak dapat dihapus"),
  });

  return (
    <div className="space-y-7 pb-10">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-violet-950 to-purple-600 p-7 text-white shadow-xl md:p-9">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.2),transparent_34%),radial-gradient(circle_at_bottom_left,rgba(59,130,246,0.2),transparent_38%)]" />
        <div className="relative grid items-center gap-7 lg:grid-cols-[1fr_245px]">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-200">
              Fleet Requisition Control
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">
              Outstanding REQ Dashboard
            </h1>
            <p className="mt-3 leading-7 text-violet-100">
              Monitoring Outstanding PR untuk departemen DECK dan ENGINE, mulai dari requisition
              date hingga penerimaan barang.
            </p>
            <Button asChild className="mt-6 bg-white text-violet-950 hover:bg-violet-50">
              <Link to="/outstanding-req/upload">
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
            <p className="mt-3 border-t border-violet-100 pt-3 text-center text-[10px] font-bold uppercase tracking-[0.2em] text-violet-950">
              Requisition Monitoring
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={Ship} value={reports.length} label="Vessels" detail="Fleet coverage" />
        <Metric
          icon={FileSpreadsheet}
          value={items.length}
          label="Total PR"
          detail={`DECK ${deck} | ENGINE ${engine}`}
        />
        <Metric
          icon={Clock3}
          value={outstanding}
          label="Outstanding"
          detail="Still in progress"
          tone="amber"
        />
        <Metric
          icon={PackageCheck}
          value={completed}
          label="Received / Closed"
          detail="Completed PR"
          tone="green"
        />
      </div>

      {reports.length === 0 && !reportsQ.isLoading ? (
        <Card className="border-violet-100">
          <CardContent className="flex flex-col items-center py-16 text-center">
            <FileSpreadsheet className="h-12 w-12 text-violet-600" />
            <h2 className="mt-4 text-xl font-semibold">Belum ada data Outstanding REQ</h2>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              Upload workbook yang memiliki sheet DECK atau ENGINE untuk mulai membangun register
              Outstanding PR.
            </p>
            <Button asChild className="mt-5 bg-violet-700 hover:bg-violet-600">
              <Link to="/outstanding-req/upload">Upload Excel / Folder</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <section className="rounded-2xl border border-violet-100 bg-card p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold text-violet-950">Fleet requisition summary</h2>
                <p className="text-xs text-muted-foreground">
                  Ringkasan workbook yang tersimpan di database lokal browser
                </p>
              </div>
              <Button
                variant="destructive"
                size="sm"
                disabled={deleteAll.isPending}
                onClick={() => {
                  if (window.confirm("Hapus seluruh data Outstanding REQ?")) deleteAll.mutate();
                }}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Delete all
              </Button>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Vessel</TableHead>
                    <TableHead>Last Req Date</TableHead>
                    <TableHead className="text-center">Total</TableHead>
                    <TableHead className="text-center">Deck</TableHead>
                    <TableHead className="text-center">Engine</TableHead>
                    <TableHead className="text-center">Outstanding</TableHead>
                    <TableHead className="text-center">Completed</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reports.map((report) => {
                    const done = report.items.filter(isReqCompleted).length;
                    return (
                      <TableRow key={report.reportId}>
                        <TableCell className="font-semibold">{report.vesselName}</TableCell>
                        <TableCell className="whitespace-nowrap text-xs">
                          {formatDate(getLastReqDate(report.items))}
                        </TableCell>
                        <TableCell className="text-center">{report.items.length}</TableCell>
                        <TableCell className="text-center text-blue-700">
                          {report.items.filter((item) => item.department === "DECK").length}
                        </TableCell>
                        <TableCell className="text-center text-orange-700">
                          {report.items.filter((item) => item.department === "ENGINE").length}
                        </TableCell>
                        <TableCell className="text-center font-semibold text-amber-700">
                          {report.items.length - done}
                        </TableCell>
                        <TableCell className="text-center text-emerald-700">{done}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-red-600"
                            onClick={() => {
                              if (window.confirm(`Hapus laporan ${report.vesselName}?`))
                                deleteReport.mutate(report.reportId);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-violet-100 bg-card shadow-sm">
            <div className="border-b bg-slate-50/70 p-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-violet-950">Complete PR Register</h2>
                  <p className="text-sm text-muted-foreground">
                    Menampilkan {filtered.length.toLocaleString()} dari{" "}
                    {items.length.toLocaleString()} data
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearch("");
                    setVessel(ALL);
                    setDepartment(ALL);
                    setCompletion(ALL);
                    setStatus(ALL);
                  }}
                >
                  Reset filter
                </Button>
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search PR, defect, description..."
                    className="pl-9"
                  />
                </div>
                <Filter
                  value={vessel}
                  onChange={setVessel}
                  label="All vessels"
                  items={reports.map((report) => report.vesselName)}
                />
                <Filter
                  value={department}
                  onChange={setDepartment}
                  label="All departments"
                  items={["DECK", "ENGINE"]}
                />
                <Filter
                  value={completion}
                  onChange={setCompletion}
                  label="All progress"
                  items={["OUTSTANDING", "COMPLETED"]}
                />
                <Filter value={status} onChange={setStatus} label="All statuses" items={statuses} />
              </div>
            </div>

            <div className="overflow-x-auto">
              <Table className="min-w-[1500px] text-xs">
                <TableHeader>
                  <TableRow className="bg-gradient-to-r from-slate-950 via-violet-950 to-purple-700 hover:from-slate-950 hover:via-violet-950 hover:to-purple-700">
                    <TableHead className="text-white">Vessel</TableHead>
                    <TableHead className="text-white">Dept.</TableHead>
                    <TableHead className="text-white">PR Number</TableHead>
                    <TableHead className="text-white">Category</TableHead>
                    <TableHead className="text-white">Req Date</TableHead>
                    <TableHead className="text-white">Defect Num</TableHead>
                    <TableHead className="min-w-72 text-white">Description</TableHead>
                    <TableHead className="text-white">Status</TableHead>
                    <TableHead className="text-white">Delivery Place</TableHead>
                    <TableHead className="text-white">Recie Date</TableHead>
                    <TableHead className="min-w-64 text-white">Remarks</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((item) => (
                    <TableRow key={`${item.reportId}-${item.id}`}>
                      <TableCell className="font-semibold">{item.vesselName}</TableCell>
                      <TableCell>
                        <DepartmentBadge department={item.department} />
                      </TableCell>
                      <TableCell className="font-semibold text-violet-800">
                        {item.prNumber || "-"}
                      </TableCell>
                      <TableCell>{item.category || "-"}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatDate(item.reqDate)}
                      </TableCell>
                      <TableCell>{item.defectNumber || "-"}</TableCell>
                      <TableCell className="whitespace-normal leading-5">
                        {item.description || "-"}
                      </TableCell>
                      <TableCell>
                        <StatusBadge item={item} />
                      </TableCell>
                      <TableCell>{item.deliveryPlace || "-"}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatDate(item.receivedDate)}
                      </TableCell>
                      <TableCell className="whitespace-normal leading-5 text-muted-foreground">
                        {item.remarks || "-"}
                      </TableCell>
                    </TableRow>
                  ))}
                  {!filtered.length && (
                    <TableRow>
                      <TableCell colSpan={11} className="py-14 text-center text-muted-foreground">
                        Tidak ada data yang sesuai dengan filter.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Metric({
  icon: Icon,
  value,
  label,
  detail,
  tone = "violet",
}: {
  icon: typeof Ship;
  value: number;
  label: string;
  detail: string;
  tone?: "violet" | "amber" | "green";
}) {
  const styles = {
    violet: "bg-violet-50 text-violet-700",
    amber: "bg-amber-50 text-amber-700",
    green: "bg-emerald-50 text-emerald-700",
  };
  return (
    <Card className="border-violet-100 shadow-sm">
      <CardContent className="flex items-center gap-3 p-4">
        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${styles[tone]}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-2xl font-bold text-slate-950">{value.toLocaleString()}</p>
          <p className="text-sm font-semibold">{label}</p>
          <p className="text-[11px] text-muted-foreground">{detail}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function Filter({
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
        <SelectItem value={ALL}>{label}</SelectItem>
        {[...new Set(items)].map((item) => (
          <SelectItem key={item} value={item}>
            {item}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function DepartmentBadge({ department }: { department: ReqDepartment }) {
  return department === "DECK" ? (
    <Badge className="bg-blue-100 text-blue-800">DECK</Badge>
  ) : (
    <Badge className="bg-orange-100 text-orange-800">ENGINE</Badge>
  );
}

function StatusBadge({ item }: { item: OutstandingReqItem }) {
  if (isReqCompleted(item)) {
    return (
      <Badge className="whitespace-nowrap bg-emerald-100 text-emerald-800">
        <CheckCircle2 className="mr-1 h-3 w-3" />
        {item.status || "COMPLETED"}
      </Badge>
    );
  }
  return (
    <Badge className="whitespace-nowrap bg-amber-100 text-amber-800">
      {item.status || "OUTSTANDING"}
    </Badge>
  );
}
