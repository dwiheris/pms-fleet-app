import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getPmsVesselDetail, type PmsOverdueJob, type PmsStatus } from "@/lib/pms";

export const Route = createFileRoute("/pms/vessel/$id")({
  validateSearch: (search: Record<string, unknown>) => ({
    period: typeof search.period === "string" ? search.period : undefined,
  }),
  head: () => ({ meta: [{ title: "Detail Kapal PMS | BKS HERI Control" }] }),
  component: PmsVesselDetail,
});

function PmsVesselDetail() {
  const { id } = Route.useParams();
  const { period } = Route.useSearch();
  const detailQ = useQuery({
    queryKey: ["pms-vessel", id, period],
    queryFn: () => getPmsVesselDetail(id, period),
  });
  const vessel = detailQ.data;

  if (detailQ.isLoading) return <p>Memuat detail PMS...</p>;
  if (!vessel) {
    return (
      <p>
        Data PMS kapal tidak ditemukan.{" "}
        <Link to="/pms/dashboard" className="underline">
          Kembali
        </Link>
      </p>
    );
  }

  const meJobs = vessel.jobs.filter((job) => job.engineType === "ME");
  const aeJobs = vessel.jobs.filter((job) => job.engineType === "AE");

  return (
    <div className="space-y-6">
      <Link
        to="/pms/dashboard"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Kembali ke dashboard PMS
      </Link>

      <section className="rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-blue-600 p-6 text-white shadow-xl md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
              Vessel Maintenance Detail
            </p>
            <h1 className="mt-2 text-3xl font-bold">{vessel.name}</h1>
            <p className="mt-1 text-sm text-blue-100">
              Periode {vessel.period}
              {vessel.reportDate ? ` | Tanggal laporan ${vessel.reportDate}` : ""}
            </p>
          </div>
          <StatusBadge status={vessel.status} />
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          <HeroMetric label="Total jobs" value={vessel.totalJobs} />
          <HeroMetric label="Overdue" value={vessel.overdueJobs} />
          <HeroMetric label="Completed" value={vessel.completedJobs} />
          <HeroMetric label="Overdue ratio" value={`${vessel.overduePct.toFixed(1)}%`} />
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <EngineCard title="Main Engine" data={vessel.me} />
        <EngineCard title="Auxiliary Engine" data={vessel.ae} />
      </div>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">Running Hours</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <InfoCard label="ME tercatat" value={formatRh(vessel.meRunningHours.rh)} />
          <InfoCard label="ME periode" value={formatRh(vessel.meRunningHours.thisMonth, true)} />
          <InfoCard
            label="Unit AE aktif"
            value={String(Object.keys(vessel.aeRunningHours).length)}
          />
        </div>
        {Object.keys(vessel.aeRunningHours).length > 0 && (
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Unit AE</TableHead>
                    <TableHead>R/H Tercatat</TableHead>
                    <TableHead>R/H Sebelumnya</TableHead>
                    <TableHead>Penggunaan Periode</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Object.entries(vessel.aeRunningHours).map(([unit, hours]) => (
                    <TableRow key={unit}>
                      <TableCell className="font-semibold">{unit}</TableCell>
                      <TableCell>{formatRh(hours.rh)}</TableCell>
                      <TableCell>{formatRh(hours.prevRh)}</TableCell>
                      <TableCell>{formatRh(hours.thisMonth, true)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </section>

      <OverdueTable title={`Main Engine Overdue (${vessel.meOverdueCount} item)`} jobs={meJobs} />
      <OverdueTable
        title={`Auxiliary Engine Overdue (${vessel.aeOverdueCount} item)`}
        jobs={aeJobs}
      />

      <p className="text-xs text-muted-foreground">Sumber data: {vessel.sourceFileName ?? "-"}</p>
    </div>
  );
}

function HeroMetric({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-4">
      <p className="text-2xl font-bold">
        {typeof value === "number" ? value.toLocaleString() : value}
      </p>
      <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-blue-200">
        {label}
      </p>
    </div>
  );
}

function EngineCard({
  title,
  data,
}: {
  title: string;
  data: { total: number; overdue: number; completed: number; pct: number; status: PmsStatus };
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>{title}</CardTitle>
        <StatusBadge status={data.status} />
      </CardHeader>
      <CardContent className="grid grid-cols-3 gap-3">
        <MiniMetric label="Total" value={data.total} />
        <MiniMetric label="Overdue" value={data.overdue} />
        <MiniMetric label="Completed" value={data.completed} />
      </CardContent>
    </Card>
  );
}

function MiniMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-muted p-3">
      <p className="text-lg font-bold">{value.toLocaleString()}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function InfoCard({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className="mt-2 text-xl font-bold">{value}</p>
      </CardContent>
    </Card>
  );
}

function OverdueTable({ title, jobs }: { title: string; jobs: PmsOverdueJob[] }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold">{title}</h2>
      {jobs.length === 0 ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center text-sm text-emerald-700">
          Tidak ada item overdue.
        </div>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Engine/Unit</TableHead>
                    <TableHead>Deskripsi Pekerjaan</TableHead>
                    <TableHead>Jumlah</TableHead>
                    <TableHead>Interval</TableHead>
                    <TableHead>Overdue Maks.</TableHead>
                    <TableHead>Overdue Min.</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {jobs.map((job, index) => (
                    <TableRow key={`${job.engineType}-${job.aeUnit}-${job.description}-${index}`}>
                      <TableCell className="font-semibold">
                        {job.aeUnit ?? job.engineType}
                      </TableCell>
                      <TableCell>{job.description}</TableCell>
                      <TableCell>{job.count}</TableCell>
                      <TableCell>{job.interval}</TableCell>
                      <TableCell>{job.maxOverdue.toLocaleString()} RH</TableCell>
                      <TableCell>{job.minOverdue.toLocaleString()} RH</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </section>
  );
}

function StatusBadge({ status }: { status: PmsStatus }) {
  const styles: Record<PmsStatus, string> = {
    CRITICAL: "bg-red-100 text-red-700",
    WARNING: "bg-amber-100 text-amber-700",
    OK: "bg-emerald-100 text-emerald-700",
    "NO DATA": "bg-slate-100 text-slate-600",
  };
  return <Badge className={`border-0 ${styles[status]}`}>{status}</Badge>;
}

function formatRh(value: number | null, plus = false) {
  if (value === null) return "N/A";
  return `${plus ? "+" : ""}${value.toLocaleString()} RH`;
}
