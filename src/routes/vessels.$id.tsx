import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { format, parseISO } from "date-fns";
import { ArrowLeft, Plus, Trash2, Save, Pencil } from "lucide-react";
import { toast } from "sonner";
import {
  getVessel,
  listSurveys,
  listFindings,
  normalizeSurveyDatesForSociety,
  type Survey,
  type Finding,
} from "@/lib/data";
import { bucketFromDate, bucketLabel, bucketStyles } from "@/lib/status-utils";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/vessels/$id")({
  head: () => ({ meta: [{ title: "Vessel — Class Survey Tracker" }] }),
  component: VesselDetail,
});

function VesselDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const vesselQ = useQuery({ queryKey: ["vessel", id], queryFn: () => getVessel(id) });
  const surveysQ = useQuery({ queryKey: ["surveys", id], queryFn: () => listSurveys(id) });
  const findingsQ = useQuery({ queryKey: ["findings", id], queryFn: () => listFindings(id) });

  const deleteVessel = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("vessels").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Vessel deleted");
      qc.invalidateQueries({ queryKey: ["vessels"] });
      navigate({ to: "/class-status" });
    },
  });

  if (vesselQ.isLoading) return <p>Loading…</p>;
  if (!vesselQ.data)
    return (
      <p>
        Vessel not found.{" "}
        <Link to="/class-status" className="underline">
          Back
        </Link>
      </p>
    );
  const v = vesselQ.data;
  const surveys = (surveysQ.data ?? []).map((survey) =>
    normalizeSurveyDatesForSociety(survey, v.class_society),
  );
  const findings = findingsQ.data ?? [];
  const recommendations = findings.filter((finding) =>
    finding.finding_type?.toLowerCase().includes("recommendation"),
  );

  return (
    <div className="space-y-6">
      <Link
        to="/class-status"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> Back to dashboard
      </Link>

      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight">{v.name}</h1>
            <Badge className="text-sm">{v.class_society}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {[
              v.vessel_type,
              v.flag,
              v.imo_number && `IMO ${v.imo_number}`,
              v.class_number && `Class ${v.class_number}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <Button
          variant="destructive"
          onClick={() => {
            if (confirm(`Delete ${v.name} and all its records?`)) deleteVessel.mutate();
          }}
        >
          <Trash2 className="mr-2 h-4 w-4" /> Delete vessel
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <InfoCard label="Owner" value={v.owner ?? "—"} />
        <InfoCard label="Manager" value={v.manager ?? "—"} />
        <InfoCard label="Port of Registry" value={v.port_of_registry ?? "—"} />
        <InfoCard label="Call sign" value={v.call_sign ?? "—"} />
      </div>

      {recommendations.length > 0 && (
        <Card className="border-warning/50">
          <CardHeader>
            <CardTitle>Class Recommendations ({recommendations.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y rounded-md border">
              {recommendations.map((recommendation) => (
                <FindingRow key={recommendation.id} f={recommendation} />
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="surveys">
        <TabsList>
          <TabsTrigger value="surveys">Survey items ({surveys.length})</TabsTrigger>
          <TabsTrigger value="findings">
            Recommendations / Findings / Memos ({findings.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="surveys" className="space-y-3">
          <div className="flex justify-end">
            <SurveyEditor vesselId={id} />
          </div>
          <Card>
            <CardContent className="p-0">
              {surveys.length === 0 ? (
                <p className="p-6 text-sm text-muted-foreground">No survey items yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Category</TableHead>
                        <TableHead>Item</TableHead>
                        <TableHead>Last</TableHead>
                        <TableHead>Next</TableHead>
                        <TableHead>Range</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {surveys.map((s) => (
                        <SurveyRow key={s.id} s={s} vesselId={id} />
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="findings" className="space-y-3">
          <Card>
            <CardContent className="p-0">
              {findings.length === 0 ? (
                <p className="p-6 text-sm text-muted-foreground">No findings recorded.</p>
              ) : (
                <ul className="divide-y">
                  {findings.map((f) => (
                    <FindingRow key={f.id} f={f} />
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SurveyRow({ s, vesselId }: { s: Survey; vesselId: string }) {
  const qc = useQueryClient();
  const b = bucketFromDate(s.next_date);
  const del = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("surveys").delete().eq("id", s.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["surveys", vesselId] });
      qc.invalidateQueries({ queryKey: ["surveys-all"] });
      toast.success("Removed");
    },
  });
  return (
    <TableRow>
      <TableCell>
        <Badge variant="outline">{s.category}</Badge>
      </TableCell>
      <TableCell className="max-w-md">
        <div>
          {s.name}
          {s.code && <span className="ml-2 font-mono text-xs text-muted-foreground">[{s.code}]</span>}
        </div>
        {s.remarks && <p className="mt-1 text-xs text-muted-foreground">{s.remarks}</p>}
      </TableCell>
      <TableCell>{fmt(s.last_date)}</TableCell>
      <TableCell className="font-medium">{fmt(s.next_date)}</TableCell>
      <TableCell className="text-xs text-muted-foreground">
        {s.range_start || s.range_end ? `${fmt(s.range_start)} → ${fmt(s.range_end)}` : "—"}
      </TableCell>
      <TableCell>
        <span className={`inline-flex rounded px-2 py-0.5 text-xs font-medium ${bucketStyles[b]}`}>
          {bucketLabel[b]}
        </span>
      </TableCell>
      <TableCell className="text-right">
        <div className="flex justify-end gap-1">
          <SurveyEditor vesselId={vesselId} existing={s} compact />
          <Button
            size="icon"
            variant="ghost"
            onClick={() => {
              if (confirm("Remove this item?")) del.mutate();
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

function FindingRow({ f }: { f: Finding }) {
  return (
    <li className="p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {f.condition_no && <span className="font-mono">#{f.condition_no}</span>}
        {f.status && <Badge variant="outline">{f.status}</Badge>}
        {f.finding_type && <Badge variant="outline">{f.finding_type}</Badge>}
        {f.asset && <span>· {f.asset}</span>}
        {f.due_date && <span className="ml-auto">Due {fmt(f.due_date)}</span>}
      </div>
      {f.description && <p className="mt-1 text-sm">{f.description}</p>}
    </li>
  );
}

function SurveyEditor({
  vesselId,
  existing,
  compact,
}: {
  vesselId: string;
  existing?: Survey;
  compact?: boolean;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(() => ({
    category: existing?.category ?? "Class",
    code: existing?.code ?? "",
    name: existing?.name ?? "",
    last_date: existing?.last_date ?? "",
    next_date: existing?.next_date ?? "",
    range_start: existing?.range_start ?? "",
    range_end: existing?.range_end ?? "",
    remarks: existing?.remarks ?? "",
  }));

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        vessel_id: vesselId,
        category: form.category as Survey["category"],
        code: form.code || null,
        name: form.name,
        last_date: form.last_date || null,
        next_date: form.next_date || null,
        range_start: form.range_start || null,
        range_end: form.range_end || null,
        remarks: form.remarks || null,
      };
      if (existing) {
        const { error } = await supabase.from("surveys").update(payload).eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("surveys").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["surveys", vesselId] });
      qc.invalidateQueries({ queryKey: ["surveys-all"] });
      toast.success(existing ? "Updated" : "Added");
      setOpen(false);
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Failed to save survey"),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {compact ? (
          <Button size="icon" variant="ghost">
            <Pencil className="h-4 w-4" />
          </Button>
        ) : (
          <Button>
            <Plus className="mr-2 h-4 w-4" /> Add survey item
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{existing ? "Edit" : "Add"} survey item</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Category</Label>
              <Select
                value={form.category}
                onValueChange={(v) => setForm({ ...form, category: v as Survey["category"] })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["Class", "Statutory", "CMS", "Cargo Gear", "Other"].map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Code</Label>
              <Input
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
              />
            </div>
          </div>
          <div>
            <Label>Item name</Label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Last survey date</Label>
              <Input
                type="date"
                value={form.last_date}
                onChange={(e) => setForm({ ...form, last_date: e.target.value })}
              />
            </div>
            <div>
              <Label>Next due date</Label>
              <Input
                type="date"
                value={form.next_date}
                onChange={(e) => setForm({ ...form, next_date: e.target.value })}
              />
            </div>
            <div>
              <Label>Range start</Label>
              <Input
                type="date"
                value={form.range_start}
                onChange={(e) => setForm({ ...form, range_start: e.target.value })}
              />
            </div>
            <div>
              <Label>Range end</Label>
              <Input
                type="date"
                value={form.range_end}
                onChange={(e) => setForm({ ...form, range_end: e.target.value })}
              />
            </div>
          </div>
          <div>
            <Label>Remarks</Label>
            <Textarea
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
            />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => save.mutate()} disabled={!form.name || save.isPending}>
            <Save className="mr-2 h-4 w-4" /> Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function InfoCard({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent className="text-sm">{value}</CardContent>
    </Card>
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
