import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays, FilterX, RotateCcw, Search, Ship, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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
  deletePmsPeriod,
  deletePmsReport,
  listPmsFleet,
  listPmsOverdueJobs,
  listPmsPeriods,
  type PmsFleetOverdueJob,
  type PmsRunningHours,
  type PmsStatus,
  type PmsVesselSummary,
  savePmsVessels,
} from "@/lib/pms";
import { refreshPmsWorkbooks } from "@/lib/pms-refresh.functions";

export const Route = createFileRoute("/pms/dashboard")({
  head: () => ({ meta: [{ title: "PMS Dashboard | BKS HERI Control" }] }),
  component: PmsDashboard,
});

const ALL = "ALL";

function PmsDashboard() {
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState("");
  const [search, setSearch] = useState("");
  const [selectedVessel, setSelectedVessel] = useState(ALL);
  const [selectedStatus, setSelectedStatus] = useState(ALL);
  const [dataFilter, setDataFilter] = useState(ALL);
  const [overdueSearch, setOverdueSearch] = useState("");
  const [overdueVessel, setOverdueVessel] = useState(ALL);
  const [overdueEngine, setOverdueEngine] = useState(ALL);
  const [overdueUnit, setOverdueUnit] = useState(ALL);
  const [overduePriority, setOverduePriority] = useState(ALL);
  const [overdueSort, setOverdueSort] = useState("vessel_asc");
  const [refreshAttemptedPeriod, setRefreshAttemptedPeriod] = useState("");
  const [deleting, setDeleting] = useState(false);
  const periodsQ = useQuery({ queryKey: ["pms-periods"], queryFn: listPmsPeriods });

  useEffect(() => {
    if (!period && periodsQ.data?.[0]) setPeriod(periodsQ.data[0]);
  }, [period, periodsQ.data]);

  const fleetQ = useQuery({
    queryKey: ["pms-fleet", period],
    queryFn: () => listPmsFleet(period),
    enabled: !!period,
  });
  const overdueJobsQ = useQuery({
    queryKey: ["pms-overdue-jobs", period],
    queryFn: () => listPmsOverdueJobs(period),
    enabled: !!period,
  });
  const vessels = useMemo(() => fleetQ.data ?? [], [fleetQ.data]);
  useEffect(() => {
    const staleVessels = vessels.filter(
      (vessel) =>
        vessel.sourceFileName &&
        (vessel.me.total === 0 || vessel.ae.total === 0 || !vessel.reportDate),
    );
    if (!period || refreshAttemptedPeriod === period || staleVessels.length === 0) return;
    setRefreshAttemptedPeriod(period);
    void refreshPmsWorkbooks({
      data: { fileNames: staleVessels.map((vessel) => vessel.sourceFileName!) },
    })
      .then(async (refreshed) => {
        if (refreshed.length === 0) return;
        await savePmsVessels(period, refreshed);
        await Promise.all([fleetQ.refetch(), overdueJobsQ.refetch()]);
      })
      .catch((error) => {
        console.error("PMS local refresh failed", error);
      });
  }, [fleetQ, overdueJobsQ, period, refreshAttemptedPeriod, vessels]);
  const filteredVessels = useMemo(() => {
    const query = search.trim().toLowerCase();
    return vessels.filter((vessel) => {
      const matchesSearch = !query || vessel.name.toLowerCase().includes(query);
      const matchesVessel = selectedVessel === ALL || vessel.vesselId === selectedVessel;
      const matchesStatus = selectedStatus === ALL || vessel.status === selectedStatus;
      const matchesData =
        dataFilter === ALL ||
        (dataFilter === "OVERDUE" && vessel.overdueJobs > 0) ||
        (dataFilter === "RH" &&
          (vessel.meRunningHours.rh !== null ||
            Object.values(vessel.aeRunningHours).some((hours) => hours.rh !== null))) ||
        (dataFilter === "NO_RH" &&
          vessel.meRunningHours.rh === null &&
          Object.values(vessel.aeRunningHours).every((hours) => hours.rh === null));
      return matchesSearch && matchesVessel && matchesStatus && matchesData;
    });
  }, [dataFilter, search, selectedStatus, selectedVessel, vessels]);

  const totals = useMemo(() => calculateTotals(filteredVessels), [filteredVessels]);
  const aeUnits = useMemo(
    () =>
      [...new Set(filteredVessels.flatMap((vessel) => Object.keys(vessel.aeRunningHours)))].sort(
        compareAeUnits,
      ),
    [filteredVessels],
  );
  const overdueJobs = useMemo(() => overdueJobsQ.data ?? [], [overdueJobsQ.data]);
  const overdueUnits = useMemo(
    () =>
      [
        ...new Set(overdueJobs.map((job) => job.aeUnit).filter((unit): unit is string => !!unit)),
      ].sort(compareAeUnits),
    [overdueJobs],
  );
  const filteredOverdueJobs = useMemo(() => {
    const query = overdueSearch.trim().toLowerCase();
    return overdueJobs
      .filter((job) => {
        const matchesSearch =
          !query ||
          job.vesselName.toLowerCase().includes(query) ||
          job.description.toLowerCase().includes(query) ||
          job.interval.toLowerCase().includes(query) ||
          job.aeUnit?.toLowerCase().includes(query);
        const matchesVessel = overdueVessel === ALL || job.vesselId === overdueVessel;
        const matchesEngine = overdueEngine === ALL || job.engineType === overdueEngine;
        const matchesUnit = overdueUnit === ALL || job.aeUnit === overdueUnit;
        const matchesPriority =
          overduePriority === ALL || overduePriorityFromHours(job.maxOverdue) === overduePriority;
        return matchesSearch && matchesVessel && matchesEngine && matchesUnit && matchesPriority;
      })
      .sort((a, b) => sortOverdueJobs(a, b, overdueSort));
  }, [
    overdueEngine,
    overdueJobs,
    overduePriority,
    overdueSearch,
    overdueSort,
    overdueUnit,
    overdueVessel,
  ]);

  function resetFilters() {
    setSearch("");
    setSelectedVessel(ALL);
    setSelectedStatus(ALL);
    setDataFilter(ALL);
  }

  function resetOverdueFilters() {
    setOverdueSearch("");
    setOverdueVessel(ALL);
    setOverdueEngine(ALL);
    setOverdueUnit(ALL);
    setOverduePriority(ALL);
    setOverdueSort("vessel_asc");
  }

  async function refreshPmsQueries() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["pms-periods"] }),
      queryClient.invalidateQueries({ queryKey: ["pms-fleet"] }),
      queryClient.invalidateQueries({ queryKey: ["pms-overdue-jobs"] }),
    ]);
  }

  async function removeReport(reportId: string, vesselName: string) {
    setDeleting(true);
    try {
      await deletePmsReport(reportId);
      await refreshPmsQueries();
      toast.success(`Laporan ${vesselName} periode ${period} dihapus`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menghapus laporan kapal");
    } finally {
      setDeleting(false);
    }
  }

  async function removePeriod() {
    setDeleting(true);
    try {
      await deletePmsPeriod(period);
      setRefreshAttemptedPeriod("");
      await refreshPmsQueries();
      const remainingPeriods = await listPmsPeriods();
      setPeriod(remainingPeriods[0] ?? "");
      toast.success(`Seluruh laporan periode ${period} dihapus`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menghapus periode");
    } finally {
      setDeleting(false);
    }
  }

  if (!periodsQ.isLoading && periodsQ.data?.length === 0) {
    return (
      <div className="mx-auto max-w-2xl py-16 text-center">
        <Ship className="mx-auto h-12 w-12 text-blue-600" />
        <h1 className="mt-5 text-3xl font-bold">Belum ada laporan PMS</h1>
        <p className="mt-2 text-muted-foreground">
          Upload workbook PMS kapal untuk membuat dashboard fleet pertama.
        </p>
        <Button asChild className="mt-6">
          <Link to="/pms/upload">Upload Excel PMS</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <section className="rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-blue-600 p-6 text-white shadow-xl md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
              Monthly Maintenance Intelligence
            </p>
            <h1 className="mt-2 text-3xl font-bold">Fleet PMS Dashboard</h1>
            <p className="mt-1 text-sm text-blue-100">
              Main Engine & Auxiliary Engine | {formatPeriod(period)}
            </p>
          </div>
          <img
            src="/bks-ship-management-logo.png"
            alt="BKS"
            className="hidden h-16 w-28 rounded-lg bg-white object-contain p-2 sm:block"
          />
        </div>
        <div className="mt-7 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-7">
          <HeroMetric label="Kapal tampil" value={filteredVessels.length} />
          <HeroMetric label="Total job" value={totals.jobs} />
          <HeroMetric label="Overdue" value={totals.overdue} />
          <HeroMetric label="Completed" value={totals.completed} />
          <HeroMetric label="Critical" value={totals.critical} />
          <HeroMetric label="Warning" value={totals.warning} />
          <HeroMetric label="OK" value={totals.ok} />
        </div>
      </section>

      <Card className="border-blue-100 shadow-sm">
        <CardContent className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-900">Filter & Pencarian Kapal</h2>
              <p className="text-xs text-muted-foreground">
                {filteredVessels.length} dari {vessels.length} kapal ditampilkan
              </p>
            </div>
            <div className="flex gap-2">
              <Button asChild variant="outline" size="sm">
                <Link to="/pms/upload">
                  <Upload className="mr-2 h-4 w-4" />
                  Upload
                </Link>
              </Button>
              <Button variant="outline" size="sm" onClick={resetFilters}>
                <FilterX className="mr-2 h-4 w-4" />
                Reset
              </Button>
              <DeleteConfirmation
                title={`Hapus seluruh periode ${formatPeriod(period)}?`}
                description={`Semua laporan ${vessels.length} kapal dan detail overdue pada periode ini akan dihapus dari database lokal.`}
                onConfirm={removePeriod}
                disabled={!period || vessels.length === 0 || deleting}
              >
                <Button variant="destructive" size="sm" disabled={!period || vessels.length === 0}>
                  <Trash2 className="mr-2 h-4 w-4" />
                  Hapus periode
                </Button>
              </DeleteConfirmation>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama kapal..."
                className="pl-9"
              />
            </div>
            <Select value={selectedVessel} onValueChange={setSelectedVessel}>
              <SelectTrigger>
                <SelectValue placeholder="Pilih kapal" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Semua kapal</SelectItem>
                {vessels.map((vessel) => (
                  <SelectItem key={vessel.vesselId} value={vessel.vesselId}>
                    {vessel.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger>
                <SelectValue placeholder="Status PMS" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Semua status</SelectItem>
                {(["CRITICAL", "WARNING", "OK", "NO DATA"] as PmsStatus[]).map((status) => (
                  <SelectItem key={status} value={status}>
                    {status}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={dataFilter} onValueChange={setDataFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Kondisi data" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Semua data</SelectItem>
                <SelectItem value="OVERDUE">Ada overdue</SelectItem>
                <SelectItem value="RH">Ada running hours</SelectItem>
                <SelectItem value="NO_RH">Running hours kosong</SelectItem>
              </SelectContent>
            </Select>
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger>
                <CalendarDays className="mr-2 h-4 w-4" />
                <SelectValue placeholder="Pilih periode" />
              </SelectTrigger>
              <SelectContent>
                {(periodsQ.data ?? []).map((item) => (
                  <SelectItem key={item} value={item}>
                    {formatPeriod(item)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <DashboardSection
        number="01"
        title="Complete PMS Fleet Status"
        description="Status lengkap pekerjaan PMS, Main Engine, Auxiliary Engine, dan overdue seluruh kapal."
      >
        <Card className="overflow-hidden shadow-sm">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-[#12385f]">
                  <TableRow className="hover:bg-[#12385f]">
                    {[
                      "Kapal",
                      "Total Job",
                      "Overdue",
                      "Completed",
                      "OD %",
                      "Fleet Status",
                      "ME Job",
                      "ME OD",
                      "ME %",
                      "AE Job",
                      "AE OD",
                      "AE %",
                      "Jumlah AE",
                      "Tanggal Data",
                      "Aksi",
                    ].map((heading) => (
                      <TableHead key={heading} className="whitespace-nowrap text-xs text-white">
                        {heading}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredVessels.map((vessel) => (
                    <TableRow key={vessel.reportId}>
                      <TableCell className="min-w-48">
                        <Link
                          to="/pms/vessel/$id"
                          params={{ id: vessel.vesselId }}
                          search={{ period }}
                          className="font-bold text-slate-900 hover:text-blue-700 hover:underline"
                        >
                          {vessel.name}
                        </Link>
                        <p className="mt-1 max-w-48 truncate text-[10px] text-muted-foreground">
                          {vessel.sourceFileName ?? "-"}
                        </p>
                      </TableCell>
                      <NumberCell value={vessel.totalJobs} />
                      <NumberCell value={vessel.overdueJobs} alert={vessel.overdueJobs > 0} />
                      <NumberCell value={vessel.completedJobs} />
                      <TableCell className={pctTone(vessel.overduePct)}>
                        {vessel.overduePct.toFixed(1)}%
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={vessel.status} />
                      </TableCell>
                      <NumberCell value={vessel.me.total} />
                      <NumberCell
                        value={vessel.me.overdue || vessel.meOverdueCount}
                        alert={(vessel.me.overdue || vessel.meOverdueCount) > 0}
                      />
                      <TableCell>{vessel.me.pct.toFixed(1)}%</TableCell>
                      <NumberCell value={vessel.ae.total} />
                      <NumberCell
                        value={vessel.ae.overdue || vessel.aeOverdueCount}
                        alert={(vessel.ae.overdue || vessel.aeOverdueCount) > 0}
                      />
                      <TableCell>{vessel.ae.pct.toFixed(1)}%</TableCell>
                      <TableCell className="text-center font-semibold">
                        {Object.keys(vessel.aeRunningHours).length || "-"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        {formatReportDate(vessel.reportDate)}
                      </TableCell>
                      <TableCell>
                        <DeleteConfirmation
                          title={`Hapus laporan ${vessel.name}?`}
                          description={`Data PMS kapal ini untuk periode ${formatPeriod(period)} akan dihapus. File Excel asli tidak ikut dihapus.`}
                          onConfirm={() => removeReport(vessel.reportId, vessel.name)}
                          disabled={deleting}
                        >
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                            title="Hapus laporan kapal"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </DeleteConfirmation>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredVessels.length === 0 && <EmptyRow colSpan={15} />}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </DashboardSection>

      <DashboardSection
        number="02"
        title={`Engine Running Hour Usage - ${formatPeriod(period)}`}
        description="Total pembacaan meter dan penggunaan running hour ME/AE pada periode yang dipilih."
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <RunningHourCard
            label="ME total tercatat"
            value={totals.meRh}
            note={`Akumulasi pembacaan ME dari ${totals.meRhCount} kapal.`}
          />
          <RunningHourCard
            label="ME penggunaan periode"
            value={totals.mePeriodRh}
            note={`Data periode tersedia untuk ${totals.mePeriodCount} kapal.`}
          />
          <RunningHourCard
            label="AE total tercatat"
            value={totals.aeRh}
            note={`Akumulasi ${totals.aeUnitCount} unit AE aktif.`}
          />
          <RunningHourCard
            label="AE penggunaan periode"
            value={totals.aePeriodRh}
            note="Total penggunaan seluruh unit AE pada periode terpilih."
          />
        </div>

        <Card className="mt-3 overflow-hidden shadow-sm">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-[#12385f]">
                  <TableRow className="hover:bg-[#12385f]">
                    <TableHead className="min-w-52 text-xs text-white">Kapal</TableHead>
                    <TableHead className="whitespace-nowrap text-xs text-white">ME R/H</TableHead>
                    <TableHead className="whitespace-nowrap text-xs text-white">
                      ME Sebelumnya
                    </TableHead>
                    <TableHead className="whitespace-nowrap text-xs text-white">
                      ME + Periode
                    </TableHead>
                    <TableHead className="whitespace-nowrap text-xs text-white">
                      AE Total R/H
                    </TableHead>
                    <TableHead className="whitespace-nowrap text-xs text-white">
                      AE + Periode
                    </TableHead>
                    {aeUnits.map((unit) => (
                      <TableHead key={unit} className="whitespace-nowrap text-xs text-white">
                        {unit} R/H
                      </TableHead>
                    ))}
                    {aeUnits.map((unit) => (
                      <TableHead
                        key={`${unit}-period`}
                        className="whitespace-nowrap text-xs text-white"
                      >
                        {unit} + Periode
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredVessels.map((vessel) => (
                    <TableRow key={vessel.reportId}>
                      <TableCell>
                        <Link
                          to="/pms/vessel/$id"
                          params={{ id: vessel.vesselId }}
                          search={{ period }}
                          className="font-bold text-slate-900 hover:text-blue-700 hover:underline"
                        >
                          {vessel.name}
                        </Link>
                      </TableCell>
                      <RhCell value={vessel.meRunningHours.rh} />
                      <RhCell value={vessel.meRunningHours.prevRh} />
                      <RhCell value={vessel.meRunningHours.thisMonth} period />
                      <RhCell value={sumAe(vessel.aeRunningHours, "rh")} />
                      <RhCell value={sumAe(vessel.aeRunningHours, "thisMonth")} period />
                      {aeUnits.map((unit) => (
                        <RhCell key={unit} value={vessel.aeRunningHours[unit]?.rh ?? null} />
                      ))}
                      {aeUnits.map((unit) => (
                        <RhCell
                          key={`${unit}-period`}
                          value={vessel.aeRunningHours[unit]?.thisMonth ?? null}
                          period
                        />
                      ))}
                    </TableRow>
                  ))}
                  {filteredVessels.length === 0 && <EmptyRow colSpan={6 + aeUnits.length * 2} />}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </DashboardSection>

      <DashboardSection
        number="03"
        title="Overdue Control Summary"
        description="Daftar pekerjaan overdue ME dan AE seluruh kapal untuk menentukan prioritas tindak lanjut."
      >
        <Card className="shadow-sm">
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-slate-900">PMS overdue maintenance items</h3>
              <span className="text-sm text-muted-foreground">
                Semua data: {filteredOverdueJobs.length} item
                {filteredOverdueJobs.length !== overdueJobs.length
                  ? ` dari ${overdueJobs.length} item karena filter aktif`
                  : ""}
              </span>
            </div>
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-7">
              <div className="relative xl:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={overdueSearch}
                  onChange={(event) => setOverdueSearch(event.target.value)}
                  placeholder="Cari kapal, pekerjaan, unit..."
                  className="pl-9"
                />
              </div>
              <Select value={overdueVessel} onValueChange={setOverdueVessel}>
                <SelectTrigger>
                  <SelectValue placeholder="Semua kapal" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Semua kapal</SelectItem>
                  {vessels
                    .slice()
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((vessel) => (
                      <SelectItem key={vessel.vesselId} value={vessel.vesselId}>
                        {vessel.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <Select value={overdueEngine} onValueChange={setOverdueEngine}>
                <SelectTrigger>
                  <SelectValue placeholder="Semua engine" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Semua engine</SelectItem>
                  <SelectItem value="ME">Main Engine</SelectItem>
                  <SelectItem value="AE">Auxiliary Engine</SelectItem>
                </SelectContent>
              </Select>
              <Select value={overdueUnit} onValueChange={setOverdueUnit}>
                <SelectTrigger>
                  <SelectValue placeholder="Semua unit" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Semua unit AE</SelectItem>
                  {overdueUnits.map((unit) => (
                    <SelectItem key={unit} value={unit}>
                      {unit}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={overduePriority} onValueChange={setOverduePriority}>
                <SelectTrigger>
                  <SelectValue placeholder="Semua prioritas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Semua prioritas</SelectItem>
                  <SelectItem value="CRITICAL">Critical</SelectItem>
                  <SelectItem value="HIGH">High</SelectItem>
                  <SelectItem value="OVERDUE">Overdue</SelectItem>
                </SelectContent>
              </Select>
              <div className="flex gap-2">
                <Select value={overdueSort} onValueChange={setOverdueSort}>
                  <SelectTrigger className="min-w-40 flex-1">
                    <SelectValue placeholder="Urutkan" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="vessel_asc">Kapal A-Z</SelectItem>
                    <SelectItem value="vessel_desc">Kapal Z-A</SelectItem>
                    <SelectItem value="overdue_desc">Terbesar dulu</SelectItem>
                    <SelectItem value="overdue_asc">Terkecil dulu</SelectItem>
                    <SelectItem value="item_asc">Pekerjaan A-Z</SelectItem>
                  </SelectContent>
                </Select>
                <Button variant="outline" size="icon" onClick={resetOverdueFilters} title="Reset">
                  <RotateCcw className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
          <CardContent className="p-0">
            <div className="overflow-x-auto border-t">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kapal</TableHead>
                    <TableHead className="min-w-80">Pekerjaan PMS</TableHead>
                    <TableHead>Engine</TableHead>
                    <TableHead>Unit</TableHead>
                    <TableHead>Jumlah</TableHead>
                    <TableHead>Interval</TableHead>
                    <TableHead>Overdue Maks.</TableHead>
                    <TableHead>Overdue Min.</TableHead>
                    <TableHead>Prioritas</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredOverdueJobs.map((job) => (
                    <TableRow key={job.id}>
                      <TableCell className="min-w-48">
                        <Link
                          to="/pms/vessel/$id"
                          params={{ id: job.vesselId }}
                          search={{ period }}
                          className="font-bold text-slate-900 hover:text-blue-700 hover:underline"
                        >
                          {job.vesselName}
                        </Link>
                      </TableCell>
                      <TableCell>{job.description}</TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {job.engineType === "ME" ? "Main Engine" : "Auxiliary Engine"}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-semibold">
                        {job.aeUnit ?? job.engineType}
                      </TableCell>
                      <TableCell className="font-mono">{job.count}</TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs">
                        {job.interval}
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono font-bold text-red-600">
                        +{formatRh(job.maxOverdue)} RH
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-amber-700">
                        +{formatRh(job.minOverdue)} RH
                      </TableCell>
                      <TableCell>
                        <OverduePriorityBadge hours={job.maxOverdue} />
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredOverdueJobs.length === 0 && <EmptyRow colSpan={9} />}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </DashboardSection>

      <p className="text-xs text-muted-foreground">
        KPI: overdue sampai 6% = OK, di atas 6% sampai 15% = WARNING, di atas 15% = CRITICAL.
      </p>
    </div>
  );
}

function calculateTotals(vessels: PmsVesselSummary[]) {
  return vessels.reduce(
    (totals, vessel) => {
      totals.jobs += vessel.totalJobs;
      totals.overdue += vessel.overdueJobs;
      totals.completed += vessel.completedJobs;
      totals[vessel.status === "NO DATA" ? "noData" : vessel.status.toLowerCase()] += 1;
      if (vessel.meRunningHours.rh !== null) {
        totals.meRh += vessel.meRunningHours.rh;
        totals.meRhCount += 1;
      }
      if (vessel.meRunningHours.thisMonth !== null) {
        totals.mePeriodRh += vessel.meRunningHours.thisMonth;
        totals.mePeriodCount += 1;
      }
      for (const hours of Object.values(vessel.aeRunningHours)) {
        if (hours.rh !== null) {
          totals.aeRh += hours.rh;
          totals.aeUnitCount += 1;
        }
        if (hours.thisMonth !== null) totals.aePeriodRh += hours.thisMonth;
      }
      return totals;
    },
    {
      jobs: 0,
      overdue: 0,
      completed: 0,
      critical: 0,
      warning: 0,
      ok: 0,
      noData: 0,
      meRh: 0,
      meRhCount: 0,
      mePeriodRh: 0,
      mePeriodCount: 0,
      aeRh: 0,
      aePeriodRh: 0,
      aeUnitCount: 0,
    },
  );
}

function DashboardSection({
  number,
  title,
  description,
  children,
}: {
  number: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-4 flex items-start gap-3">
        <span className="mt-0.5 rounded-md bg-blue-700 px-2 py-1 text-xs font-bold text-white">
          {number}
        </span>
        <div>
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function DeleteConfirmation({
  title,
  description,
  onConfirm,
  disabled,
  children,
}: {
  title: string;
  description: string;
  onConfirm: () => void | Promise<void>;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild disabled={disabled}>
        {children}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => void onConfirm()}
            className="bg-red-600 text-white hover:bg-red-700"
          >
            Hapus
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function HeroMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-4">
      <p className="text-2xl font-bold">{formatNumber(value)}</p>
      <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-blue-200">
        {label}
      </p>
    </div>
  );
}

function RunningHourCard({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <Card className="relative overflow-hidden border-blue-100 border-t-4 border-t-blue-600 shadow-sm">
      <span className="absolute right-4 top-3 text-2xl font-bold text-blue-100">RH</span>
      <CardContent className="p-5">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
        <p className="mt-2 font-mono text-2xl font-bold text-slate-900">
          {formatRh(value)} <span className="font-sans text-xs text-blue-600">jam</span>
        </p>
        <p className="mt-2 text-[10px] text-muted-foreground">{note}</p>
      </CardContent>
    </Card>
  );
}

function StatusBadge({ status }: { status: PmsStatus }) {
  const styles: Record<PmsStatus, string> = {
    CRITICAL: "bg-red-100 text-red-700",
    WARNING: "bg-amber-100 text-amber-700",
    OK: "bg-emerald-100 text-emerald-700",
    "NO DATA": "bg-slate-100 text-slate-600",
  };
  return <Badge className={`whitespace-nowrap border-0 ${styles[status]}`}>{status}</Badge>;
}

function OverduePriorityBadge({ hours }: { hours: number }) {
  const priority = overduePriorityFromHours(hours);
  const styles = {
    CRITICAL: "bg-red-600 text-white",
    HIGH: "bg-orange-100 text-orange-700",
    OVERDUE: "bg-amber-100 text-amber-700",
  };
  return <Badge className={`border-0 ${styles[priority]}`}>{priority}</Badge>;
}

function NumberCell({ value, alert }: { value: number; alert?: boolean }) {
  return (
    <TableCell className={`font-mono ${alert ? "font-bold text-red-600" : ""}`}>
      {formatNumber(value)}
    </TableCell>
  );
}

function RhCell({ value, period }: { value: number | null; period?: boolean }) {
  return (
    <TableCell
      className={`whitespace-nowrap font-mono text-xs ${
        period && value !== null ? "text-blue-600" : ""
      }`}
    >
      {value === null ? "-" : `${period ? "+" : ""}${formatRh(value)}`}
    </TableCell>
  );
}

function EmptyRow({ colSpan }: { colSpan: number }) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="h-28 text-center text-muted-foreground">
        Tidak ada data yang sesuai dengan filter.
      </TableCell>
    </TableRow>
  );
}

function sumAe(
  runningHours: Record<string, PmsRunningHours>,
  field: keyof PmsRunningHours,
): number | null {
  const values = Object.values(runningHours)
    .map((hours) => hours[field])
    .filter((value): value is number => typeof value === "number");
  return values.length ? values.reduce((sum, value) => sum + value, 0) : null;
}

function compareAeUnits(a: string, b: string) {
  const aNumber = Number(a.match(/\d+/)?.[0] ?? Number.MAX_SAFE_INTEGER);
  const bNumber = Number(b.match(/\d+/)?.[0] ?? Number.MAX_SAFE_INTEGER);
  return aNumber - bNumber || a.localeCompare(b);
}

function overduePriorityFromHours(hours: number) {
  if (hours >= 1000) return "CRITICAL" as const;
  if (hours >= 500) return "HIGH" as const;
  return "OVERDUE" as const;
}

function sortOverdueJobs(a: PmsFleetOverdueJob, b: PmsFleetOverdueJob, sort: string) {
  if (sort === "overdue_asc") return a.maxOverdue - b.maxOverdue;
  if (sort === "vessel_desc") {
    return b.vesselName.localeCompare(a.vesselName) || b.maxOverdue - a.maxOverdue;
  }
  if (sort === "vessel_asc") {
    return a.vesselName.localeCompare(b.vesselName) || b.maxOverdue - a.maxOverdue;
  }
  if (sort === "item_asc") {
    return a.description.localeCompare(b.description) || b.maxOverdue - a.maxOverdue;
  }
  return b.maxOverdue - a.maxOverdue;
}

function pctTone(value: number) {
  if (value > 15) return "font-bold text-red-600";
  if (value > 6) return "font-bold text-amber-600";
  return "font-bold text-emerald-600";
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value);
}

function formatRh(value: number) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value);
}

function formatPeriod(period: string) {
  const [year, month] = period.split("-").map(Number);
  if (!year || !month) return period;
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(
    new Date(year, month - 1, 1),
  );
}

function formatReportDate(date: string | null) {
  if (!date) return "-";
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) return date;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}
