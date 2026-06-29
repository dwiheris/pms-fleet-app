import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BarChart3, FileSpreadsheet, Ship, Upload, Wrench } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listPmsFleet, listPmsPeriods } from "@/lib/pms";

export const Route = createFileRoute("/pms/")({
  head: () => ({ meta: [{ title: "PMS | BKS HERI Control" }] }),
  component: PmsHome,
});

function PmsHome() {
  const periodsQ = useQuery({ queryKey: ["pms-periods"], queryFn: listPmsPeriods });
  const latestPeriod = periodsQ.data?.[0];
  const fleetQ = useQuery({
    queryKey: ["pms-fleet", latestPeriod],
    queryFn: () => listPmsFleet(latestPeriod),
    enabled: !!latestPeriod,
  });
  const vessels = fleetQ.data ?? [];
  const overdue = vessels.reduce((sum, vessel) => sum + vessel.overdueJobs, 0);

  return (
    <div className="space-y-7">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-blue-600 p-7 text-white shadow-xl md:p-10">
        <div className="relative z-10 max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
            Planned Maintenance System
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">
            Fleet maintenance intelligence
          </h1>
          <p className="mt-3 max-w-2xl text-blue-100">
            Baca workbook PMS langsung di browser, simpan hasil parsing ke database lokal, dan
            pantau status ME, AE, running hours, serta pekerjaan overdue per kapal.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild className="bg-white text-blue-950 hover:bg-blue-50">
              <Link to="/pms/dashboard">
                <BarChart3 className="mr-2 h-4 w-4" />
                Buka Dashboard
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
            >
              <Link to="/pms/upload">
                <Upload className="mr-2 h-4 w-4" />
                Upload Excel PMS
              </Link>
            </Button>
          </div>
        </div>
        <Wrench className="absolute -bottom-12 -right-10 h-64 w-64 rotate-12 text-white/5" />
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <MetricCard icon={Ship} label="Kapal periode terakhir" value={vessels.length} />
        <MetricCard
          icon={FileSpreadsheet}
          label="Periode tersimpan"
          value={periodsQ.data?.length ?? 0}
        />
        <MetricCard icon={Wrench} label="Total overdue terakhir" value={overdue} danger />
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Dashboard PMS</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-6 text-muted-foreground">
              Lihat KPI fleet, status kapal, total pekerjaan, dan ringkasan overdue ME/AE per
              periode.
            </p>
            <Button asChild variant="outline" className="mt-5">
              <Link to="/pms/dashboard">
                Lihat dashboard <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Upload laporan baru</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-6 text-muted-foreground">
              Pilih beberapa file `.xlsx` atau `.xlsm`. File diproses lokal di browser dan hanya
              hasil parsing yang disimpan pada database lokal browser.
            </p>
            <Button asChild variant="outline" className="mt-5">
              <Link to="/pms/upload">
                Mulai upload <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  danger,
}: {
  icon: typeof Ship;
  label: string;
  value: number;
  danger?: boolean;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-5">
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-xl ${
            danger ? "bg-red-50 text-red-600" : "bg-blue-50 text-blue-600"
          }`}
        >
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
