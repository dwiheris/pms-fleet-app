import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import {
  Ship,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Search,
  Trash2,
  RotateCcw,
  ChevronDown,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import {
  listVessels,
  listSurveysAll,
  listFindingsAll,
  normalizeSurveyDatesForSociety,
  type Vessel,
  type Survey,
} from "@/lib/data";
import { bucketFromDate, bucketLabel, bucketStyles, type Bucket } from "@/lib/status-utils";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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

export const Route = createFileRoute("/class-status")({
  head: () => ({ meta: [{ title: "Dashboard — Class Survey Tracker" }] }),
  component: Dashboard,
});

const SOCIETIES = ["ALL", "BKI", "ABS", "NK", "KR", "LR", "DNV", "RINA", "CCS", "OTHER"] as const;
const BUCKETS: (Bucket | "all")[] = ["all", "overdue", "due_soon", "upcoming", "ok", "unknown"];
const PERIODIC_SURVEY_TYPES: PeriodicSurveyType[] = [
  "Annual",
  "Intermediate",
  "Special Survey",
  "Docking",
];
type SurveySort = "vessel_asc" | "vessel_desc" | "due_asc" | "item_asc";
type PeriodicSurveyType = "Annual" | "Intermediate" | "Special Survey" | "Docking";
type PeriodicSurveySummary = {
  type: PeriodicSurveyType;
  date: string | null;
  rangeStart: string | null;
  rangeEnd: string | null;
};
type DashboardItem = {
  id: string;
  vessel_id: string;
  name: string;
  code: string | null;
  category: string;
  last_date: string | null;
  next_date: string | null;
};

function getPeriodicSurveyType(survey: Survey): PeriodicSurveyType | null {
  if (survey.category !== "Class") return null;

  const name = survey.name.toLowerCase().replace(/\s+/g, " ").trim();
  if (/\bannual(?: hull| machinery)? survey\b/.test(name)) return "Annual";
  if (/\bintermediate survey\b/.test(name)) return "Intermediate";
  if (/\bspecial (?:periodical )?survey\b/.test(name)) return "Special Survey";
  if (/\b(?:dry ?docking|docking) survey\b/.test(name)) return "Docking";
  return null;
}

function compareNullableDates(a: string | null, b: string | null) {
  if (a && b) return a.localeCompare(b);
  if (a) return -1;
  if (b) return 1;
  return 0;
}

function Dashboard() {
  const queryClient = useQueryClient();
  const vesselsQ = useQuery({ queryKey: ["vessels"], queryFn: listVessels });
  const surveysQ = useQuery({ queryKey: ["surveys-all"], queryFn: listSurveysAll });
  const findingsQ = useQuery({ queryKey: ["findings-all"], queryFn: listFindingsAll });
  const [q, setQ] = useState("");
  const [society, setSociety] = useState<string>("ALL");
  const [bucket, setBucket] = useState<Bucket | "all">("all");
  const [surveyQuery, setSurveyQuery] = useState("");
  const [surveyVessels, setSurveyVessels] = useState<Set<string>>(new Set());
  const [surveyCategoriesSelected, setSurveyCategoriesSelected] = useState<Set<string>>(new Set());
  const [surveyBuckets, setSurveyBuckets] = useState<Set<Bucket>>(new Set());
  const [surveySort, setSurveySort] = useState<SurveySort>("vessel_asc");
  const [selectedVesselIds, setSelectedVesselIds] = useState<Set<string>>(new Set());

  const vessels = useMemo(() => vesselsQ.data ?? [], [vesselsQ.data]);
  const rawSurveys = useMemo(() => surveysQ.data ?? [], [surveysQ.data]);
  const findings = useMemo(() => findingsQ.data ?? [], [findingsQ.data]);

  const vesselById = useMemo(
    () => new Map(vessels.map((vessel) => [vessel.id, vessel])),
    [vessels],
  );
  const surveys = useMemo(
    () =>
      rawSurveys.map((survey) =>
        normalizeSurveyDatesForSociety(survey, vesselById.get(survey.vessel_id)?.class_society),
      ),
    [rawSurveys, vesselById],
  );
  const surveysByVessel = useMemo(() => {
    const m = new Map<string, Survey[]>();
    for (const s of surveys) {
      if (!m.has(s.vessel_id)) m.set(s.vessel_id, []);
      m.get(s.vessel_id)!.push(s);
    }
    return m;
  }, [surveys]);
  const periodicSurveysByVessel = useMemo(() => {
    const summaries = new Map<string, Map<PeriodicSurveyType, PeriodicSurveySummary>>();

    for (const survey of surveys) {
      const type = getPeriodicSurveyType(survey);
      if (!type) continue;

      const vesselSummaries =
        summaries.get(survey.vessel_id) ?? new Map<PeriodicSurveyType, PeriodicSurveySummary>();
      const date = survey.next_date;
      const sortDate = date ?? survey.range_start ?? survey.range_end;
      const existing = vesselSummaries.get(type);
      const existingSortDate = existing?.date ?? existing?.rangeStart ?? existing?.rangeEnd ?? null;

      if (!existing || compareNullableDates(sortDate, existingSortDate) < 0) {
        vesselSummaries.set(type, {
          type,
          date,
          rangeStart: survey.range_start,
          rangeEnd: survey.range_end,
        });
      }
      summaries.set(survey.vessel_id, vesselSummaries);
    }

    return new Map(
      Array.from(summaries, ([vesselId, vesselSummaries]) => [
        vesselId,
        PERIODIC_SURVEY_TYPES.flatMap((type) => {
          const summary = vesselSummaries.get(type);
          return summary ? [summary] : [];
        }),
      ]),
    );
  }, [surveys]);
  const counters = useMemo(() => {
    const c = { total: surveys.length, overdue: 0, due_soon: 0, ok: 0 };
    for (const s of surveys) {
      const b = bucketFromDate(s.next_date);
      if (b === "overdue") c.overdue++;
      else if (b === "due_soon") c.due_soon++;
      else if (b === "ok" || b === "upcoming") c.ok++;
    }
    return c;
  }, [surveys]);

  const filteredVessels = vessels.filter((v) => {
    if (society !== "ALL" && v.class_society !== society) return false;
    if (
      q &&
      !`${v.name} ${v.imo_number ?? ""} ${v.owner ?? ""}`.toLowerCase().includes(q.toLowerCase())
    )
      return false;
    return true;
  });
  const filteredVesselIds = filteredVessels.map((vessel) => vessel.id);
  const allFilteredSelected =
    filteredVesselIds.length > 0 &&
    filteredVesselIds.every((vesselId) => selectedVesselIds.has(vesselId));
  const someFilteredSelected = filteredVesselIds.some((vesselId) =>
    selectedVesselIds.has(vesselId),
  );

  const deleteVessels = useMutation({
    mutationFn: async (vesselIds: string[]) => {
      if (vesselIds.length === 0) return 0;
      const { error } = await supabase.from("vessels").delete().in("id", vesselIds);
      if (error) throw error;
      return vesselIds.length;
    },
    onSuccess: (deletedCount) => {
      setSelectedVesselIds(new Set());
      queryClient.invalidateQueries({ queryKey: ["vessels"] });
      queryClient.invalidateQueries({ queryKey: ["surveys-all"] });
      queryClient.invalidateQueries({ queryKey: ["findings-all"] });
      toast.success(`${deletedCount} vessel deleted`);
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : "Failed to delete vessel data");
    },
  });

  function toggleVessel(vesselId: string, checked: boolean) {
    setSelectedVesselIds((current) => {
      const next = new Set(current);
      if (checked) next.add(vesselId);
      else next.delete(vesselId);
      return next;
    });
  }

  function toggleAllFiltered(checked: boolean) {
    setSelectedVesselIds((current) => {
      const next = new Set(current);
      for (const vesselId of filteredVesselIds) {
        if (checked) next.add(vesselId);
        else next.delete(vesselId);
      }
      return next;
    });
  }

  const dashboardItems = useMemo<DashboardItem[]>(
    () => [
      ...surveys.map((survey) => ({
        id: `survey-${survey.id}`,
        vessel_id: survey.vessel_id,
        name: survey.name,
        code: survey.code,
        category: survey.category,
        last_date: survey.last_date,
        next_date: survey.next_date,
      })),
      ...findings.map((finding) => ({
        id: `finding-${finding.id}`,
        vessel_id: finding.vessel_id,
        name: finding.description || finding.asset || "Class finding",
        code: finding.condition_no,
        category: finding.finding_type || "Recommendation / Finding",
        last_date: finding.date_created,
        next_date: finding.due_date,
      })),
    ],
    [findings, surveys],
  );

  const surveyCategories = useMemo(
    () => Array.from(new Set(dashboardItems.map((item) => item.category))).sort(),
    [dashboardItems],
  );

  const upcoming = dashboardItems
    .filter((s) => {
      const v = vesselById.get(s.vessel_id);
      if (!v) return false;
      if (society !== "ALL" && v.class_society !== society) return false;
      const b = bucketFromDate(s.next_date);
      if (bucket !== "all" && b !== bucket) return false;
      if (q && !`${v.name} ${s.name}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (surveyVessels.size > 0 && !surveyVessels.has(s.vessel_id)) return false;
      if (surveyCategoriesSelected.size > 0 && !surveyCategoriesSelected.has(s.category))
        return false;
      if (surveyBuckets.size > 0 && !surveyBuckets.has(b)) return false;
      if (
        surveyQuery &&
        !`${v.name} ${s.name} ${s.code ?? ""} ${s.category}`
          .toLowerCase()
          .includes(surveyQuery.toLowerCase())
      )
        return false;
      return true;
    })
    .sort((a, b) => {
      const vesselA = vesselById.get(a.vessel_id)?.name ?? "";
      const vesselB = vesselById.get(b.vessel_id)?.name ?? "";
      const byDueDate = (a.next_date ?? "9999-12-31").localeCompare(b.next_date ?? "9999-12-31");

      if (surveySort === "vessel_desc") {
        return vesselB.localeCompare(vesselA) || byDueDate || a.name.localeCompare(b.name);
      }
      if (surveySort === "due_asc") {
        return byDueDate || vesselA.localeCompare(vesselB) || a.name.localeCompare(b.name);
      }
      if (surveySort === "item_asc") {
        return a.name.localeCompare(b.name) || vesselA.localeCompare(vesselB) || byDueDate;
      }
      return vesselA.localeCompare(vesselB) || byDueDate || a.name.localeCompare(b.name);
    });

  const surveyFiltersActive =
    surveyQuery !== "" ||
    surveyVessels.size > 0 ||
    surveyCategoriesSelected.size > 0 ||
    surveyBuckets.size > 0;

  function resetSurveyFilters() {
    setSurveyQuery("");
    setSurveyVessels(new Set());
    setSurveyCategoriesSelected(new Set());
    setSurveyBuckets(new Set());
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Fleet Dashboard</h1>
        <p className="text-muted-foreground">
          Track class survey status across all vessels by class society and due date.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard
          icon={<Ship className="h-5 w-5" />}
          label="Vessels"
          value={vessels.length}
          tone="info"
        />
        <StatCard
          icon={<AlertTriangle className="h-5 w-5" />}
          label="Overdue"
          value={counters.overdue}
          tone="danger"
        />
        <StatCard
          icon={<Clock className="h-5 w-5" />}
          label="Due ≤ 90d"
          value={counters.due_soon}
          tone="warn"
        />
        <StatCard
          icon={<CheckCircle2 className="h-5 w-5" />}
          label="In good standing"
          value={counters.ok}
          tone="ok"
        />
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <CardTitle>Filters</CardTitle>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search vessel / IMO / item"
                className="w-64 pl-8"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <Select value={society} onValueChange={setSociety}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SOCIETIES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s === "ALL" ? "All class" : s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={bucket} onValueChange={(v) => setBucket(v as Bucket | "all")}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BUCKETS.map((b) => (
                  <SelectItem key={b} value={b}>
                    {b === "all" ? "All status" : bucketLabel[b]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle>Vessels</CardTitle>
          <div className="flex flex-wrap justify-end gap-2">
            <Button asChild size="sm">
              <Link to="/upload">
                <Upload className="mr-2 h-4 w-4" />
                Upload PDF
              </Link>
            </Button>

            <DeleteVesselsDialog
              title={`Delete ${selectedVesselIds.size} selected vessel${selectedVesselIds.size === 1 ? "" : "s"}?`}
              description="All survey items, recommendations, findings, and memos belonging to the selected vessels will also be deleted."
              disabled={selectedVesselIds.size === 0 || deleteVessels.isPending}
              onConfirm={() => deleteVessels.mutate(Array.from(selectedVesselIds))}
            >
              <Button variant="outline" size="sm" disabled={selectedVesselIds.size === 0}>
                <Trash2 className="mr-2 h-4 w-4" />
                Delete selected ({selectedVesselIds.size})
              </Button>
            </DeleteVesselsDialog>

            <DeleteVesselsDialog
              title="Delete all vessel data?"
              description={`This will permanently delete all ${vessels.length} vessels and their survey items, recommendations, findings, and memos.`}
              disabled={vessels.length === 0 || deleteVessels.isPending}
              onConfirm={() => deleteVessels.mutate(vessels.map((vessel) => vessel.id))}
            >
              <Button variant="destructive" size="sm" disabled={vessels.length === 0}>
                <Trash2 className="mr-2 h-4 w-4" />
                Delete all
              </Button>
            </DeleteVesselsDialog>
          </div>
        </CardHeader>
        <CardContent>
          {vesselsQ.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : filteredVessels.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        aria-label="Select all visible vessels"
                        checked={
                          allFilteredSelected
                            ? true
                            : someFilteredSelected
                              ? "indeterminate"
                              : false
                        }
                        onCheckedChange={(checked) => toggleAllFiltered(checked === true)}
                      />
                    </TableHead>
                    <TableHead>Vessel</TableHead>
                    <TableHead>Class</TableHead>
                    <TableHead>IMO</TableHead>
                    <TableHead>Owner</TableHead>
                    <TableHead>Report Date</TableHead>
                    <TableHead className="text-center">Items</TableHead>
                    <TableHead className="text-center">Overdue</TableHead>
                    <TableHead className="text-center">Due ≤90d</TableHead>
                    <TableHead>Next due</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredVessels.map((v) => (
                    <VesselRow
                      key={v.id}
                      v={v}
                      surveys={surveysByVessel.get(v.id) ?? []}
                      selected={selectedVesselIds.has(v.id)}
                      onSelectedChange={(checked) => toggleVessel(v.id, checked)}
                    />
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Upcoming & overdue survey items</CardTitle>
            <span className="text-sm text-muted-foreground">
              Showing {upcoming.length} item{upcoming.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-56 flex-1">
              <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search vessel, item, or code"
                className="pl-8"
                value={surveyQuery}
                onChange={(event) => setSurveyQuery(event.target.value)}
              />
            </div>
            <MultiSelectFilter
              label="Vessels"
              allLabel="All vessels"
              className="w-48"
              options={[...vessels]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((vessel) => ({ value: vessel.id, label: vessel.name }))}
              selected={surveyVessels}
              onChange={setSurveyVessels}
            />
            <MultiSelectFilter
              label="Categories"
              allLabel="All categories"
              className="w-44"
              options={surveyCategories.map((category) => ({
                value: category,
                label: category,
              }))}
              selected={surveyCategoriesSelected}
              onChange={setSurveyCategoriesSelected}
            />
            <MultiSelectFilter
              label="Statuses"
              allLabel="All statuses"
              className="w-40"
              options={BUCKETS.filter((status): status is Bucket => status !== "all").map(
                (status) => ({
                  value: status,
                  label: bucketLabel[status],
                }),
              )}
              selected={surveyBuckets}
              onChange={setSurveyBuckets}
            />
            <Select
              value={surveySort}
              onValueChange={(value) => setSurveySort(value as SurveySort)}
            >
              <SelectTrigger className="w-44">
                <SelectValue placeholder="Sort by vessel" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="vessel_asc">Vessel A-Z</SelectItem>
                <SelectItem value="vessel_desc">Vessel Z-A</SelectItem>
                <SelectItem value="due_asc">Next due date</SelectItem>
                <SelectItem value="item_asc">Item A-Z</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={resetSurveyFilters} disabled={!surveyFiltersActive}>
              <RotateCcw className="mr-2 h-4 w-4" />
              Reset
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">No items match the current filters.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Vessel</TableHead>
                    <TableHead>Item</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Periodic Survey</TableHead>
                    <TableHead>Periodic Range</TableHead>
                    <TableHead>Last</TableHead>
                    <TableHead>Next</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {upcoming.map((s) => {
                    const v = vesselById.get(s.vessel_id);
                    const b = bucketFromDate(s.next_date);
                    const periodicSurveys = periodicSurveysByVessel.get(s.vessel_id) ?? [];
                    return (
                      <TableRow key={s.id}>
                        <TableCell>
                          {v ? (
                            <Link
                              to="/vessels/$id"
                              params={{ id: v.id }}
                              className="font-medium hover:underline"
                            >
                              {v.name}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell className="max-w-xs truncate">{s.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{s.category}</Badge>
                        </TableCell>
                        <TableCell className="min-w-36 align-top">
                          {periodicSurveys.length > 0 ? (
                            <div className="space-y-1">
                              {periodicSurveys.map((periodicSurvey) => (
                                <div
                                  key={periodicSurvey.type}
                                  className="whitespace-nowrap text-sm"
                                >
                                  {periodicSurvey.type}
                                </div>
                              ))}
                            </div>
                          ) : (
                            "-"
                          )}
                        </TableCell>
                        <TableCell className="min-w-48 align-top">
                          {periodicSurveys.length > 0 ? (
                            <div className="space-y-1">
                              {periodicSurveys.map((periodicSurvey) => (
                                <div
                                  key={periodicSurvey.type}
                                  className="whitespace-nowrap text-sm"
                                >
                                  {fmtPeriodicRange(periodicSurvey)}
                                </div>
                              ))}
                            </div>
                          ) : (
                            "-"
                          )}
                        </TableCell>
                        <TableCell>{fmt(s.last_date)}</TableCell>
                        <TableCell>{fmt(s.next_date)}</TableCell>
                        <TableCell>
                          <span
                            className={`inline-flex rounded px-2 py-0.5 text-xs font-medium ${bucketStyles[b]}`}
                          >
                            {bucketLabel[b]}
                          </span>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function MultiSelectFilter<T extends string>({
  label,
  allLabel,
  options,
  selected,
  onChange,
  className,
}: {
  label: string;
  allLabel: string;
  options: Array<{ value: T; label: string }>;
  selected: Set<T>;
  onChange: (selected: Set<T>) => void;
  className?: string;
}) {
  function toggle(value: T, checked: boolean) {
    const next = new Set(selected);
    if (checked) next.add(value);
    else next.delete(value);
    onChange(next);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className={`justify-between ${className ?? ""}`}>
          <span className="truncate">
            {selected.size === 0 ? allLabel : `${label} (${selected.size})`}
          </span>
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 min-w-56">
        {options.map((option) => (
          <DropdownMenuCheckboxItem
            key={option.value}
            checked={selected.has(option.value)}
            onCheckedChange={(checked) => toggle(option.value, checked === true)}
            onSelect={(event) => event.preventDefault()}
          >
            {option.label}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function VesselRow({
  v,
  surveys,
  selected,
  onSelectedChange,
}: {
  v: Vessel;
  surveys: Survey[];
  selected: boolean;
  onSelectedChange: (checked: boolean) => void;
}) {
  const overdue = surveys.filter((s) => bucketFromDate(s.next_date) === "overdue").length;
  const dueSoon = surveys.filter((s) => bucketFromDate(s.next_date) === "due_soon").length;
  const next = surveys
    .filter((s) => s.next_date)
    .sort((a, b) => (a.next_date! < b.next_date! ? -1 : 1))[0];
  return (
    <TableRow data-state={selected ? "selected" : undefined}>
      <TableCell>
        <Checkbox
          aria-label={`Select ${v.name}`}
          checked={selected}
          onCheckedChange={(checked) => onSelectedChange(checked === true)}
        />
      </TableCell>
      <TableCell>
        <Link to="/vessels/$id" params={{ id: v.id }} className="font-medium hover:underline">
          {v.name}
        </Link>
      </TableCell>
      <TableCell>
        <Badge>{v.class_society}</Badge>
      </TableCell>
      <TableCell className="text-muted-foreground">{v.imo_number ?? "—"}</TableCell>
      <TableCell className="text-muted-foreground">{v.owner ?? "—"}</TableCell>
      <TableCell className="whitespace-nowrap text-muted-foreground">
        {fmt(v.report_date)}
      </TableCell>
      <TableCell className="text-center">{surveys.length}</TableCell>
      <TableCell className="text-center">
        {overdue > 0 ? (
          <Badge className="bg-destructive text-destructive-foreground">{overdue}</Badge>
        ) : (
          <span className="text-muted-foreground">0</span>
        )}
      </TableCell>
      <TableCell className="text-center">
        {dueSoon > 0 ? (
          <Badge className="bg-warning text-warning-foreground">{dueSoon}</Badge>
        ) : (
          <span className="text-muted-foreground">0</span>
        )}
      </TableCell>
      <TableCell className="text-muted-foreground">
        {next?.next_date ? `${fmt(next.next_date)} · ${next.name}` : "—"}
      </TableCell>
    </TableRow>
  );
}

function DeleteVesselsDialog({
  title,
  description,
  disabled,
  onConfirm,
  children,
}: {
  title: string;
  description: string;
  disabled: boolean;
  onConfirm: () => void;
  children: React.ReactNode;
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
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={onConfirm}
          >
            Delete permanently
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function StatCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  tone: "info" | "danger" | "warn" | "ok";
}) {
  const toneCls = {
    info: "bg-info/10 text-info",
    danger: "bg-destructive/10 text-destructive",
    warn: "bg-warning/15 text-warning",
    ok: "bg-success/10 text-success",
  }[tone];
  return (
    <Card>
      <CardContent className="flex items-center gap-3 pt-6">
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${toneCls}`}>
          {icon}
        </div>
        <div>
          <div className="text-2xl font-semibold">{value}</div>
          <div className="text-xs text-muted-foreground">{label}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function EmptyState() {
  return (
    <div className="rounded-lg border border-dashed p-10 text-center">
      <Ship className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
      <p className="font-medium">No vessels yet</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Upload a class report PDF to add vessel data.
      </p>
      <div className="mt-4 flex justify-center">
        <Link
          to="/upload"
          className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Upload PDF
        </Link>
      </div>
    </div>
  );
}

function fmt(d: string | null | undefined) {
  if (!d) return "—";
  try {
    return format(parseISO(d), "dd MMM yyyy");
  } catch {
    return d;
  }
}

function fmtPeriodicRange(survey: PeriodicSurveySummary) {
  if (survey.rangeStart && survey.rangeEnd) {
    return `${fmt(survey.rangeStart)} - ${fmt(survey.rangeEnd)}`;
  }
  return fmt(survey.rangeStart ?? survey.rangeEnd ?? survey.date);
}
