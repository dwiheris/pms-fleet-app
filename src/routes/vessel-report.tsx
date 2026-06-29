import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  ClipboardCheck,
  Download,
  FileText,
  Printer,
  RefreshCw,
  Ship,
  Wrench,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { bucketLabel } from "@/lib/status-utils";
import {
  loadVesselReportDataset,
  type VesselReportData,
  type VesselReportType,
} from "@/lib/vessel-reports";

export const Route = createFileRoute("/vessel-report")({
  head: () => ({ meta: [{ title: "Vessel Report | BKS HERI Control" }] }),
  component: VesselReport,
});

const REPORT_TYPES: { value: VesselReportType; label: string }[] = [
  { value: "SUMMARY", label: "Summary Report" },
  { value: "CLASS", label: "Class Status Report" },
  { value: "PMS", label: "PMS Report" },
  { value: "DEFECT", label: "Defect Report" },
  { value: "REQ", label: "Outstanding REQ / PR Report" },
  { value: "COMPLETE", label: "Complete Vessel Report" },
];

const ALL_VESSELS_KEY = "__ALL_VESSELS__";

function fmtDate(value: string | null | undefined) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}

function VesselReport() {
  const reportsQ = useQuery({
    queryKey: ["vessel-report-dataset"],
    queryFn: loadVesselReportDataset,
  });
  const [vesselKey, setVesselKey] = useState("");
  const [reportType, setReportType] = useState<VesselReportType>("SUMMARY");
  const vessels = reportsQ.data?.vessels ?? [];
  const allVesselsReport = useMemo<VesselReportData>(
    () => ({
      key: ALL_VESSELS_KEY,
      vesselName: "All Vessel",
      aliases: [],
      classSurveys: vessels.flatMap((vessel) => vessel.classSurveys),
      classFindings: vessels.flatMap((vessel) => vessel.classFindings),
      pmsSummary: null,
      pmsJobs: vessels.flatMap((vessel) => vessel.pmsJobs),
      defects: vessels.flatMap((vessel) => vessel.defects),
      requisitions: vessels.flatMap((vessel) => vessel.requisitions),
    }),
    [vessels],
  );
  const selected =
    vesselKey === ALL_VESSELS_KEY
      ? allVesselsReport
      : vessels.find((vessel) => vessel.key === vesselKey) ?? null;
  const generatedAt = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(new Date());

  function printReport(exportPdf = false) {
    if (!selected) {
      toast.error("Pilih kapal terlebih dahulu");
      return;
    }
    if (exportPdf) toast.info('Pilih printer "Save as PDF" pada dialog berikutnya');
    window.print();
  }

  return (
    <div className="space-y-7 pb-10">
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 10mm 10mm 16mm; }
          body { background: white !important; }
          .app-navbar, .vessel-report-controls, .no-print { display: none !important; }
          main { max-width: none !important; padding: 0 !important; margin: 0 !important; }
          .vessel-report-document { border: 0 !important; box-shadow: none !important; }
          .report-section { break-inside: avoid; page-break-inside: avoid; }
          .report-section + .report-section { break-before: page; page-break-before: always; }
          table { width: 100% !important; table-layout: auto !important; font-size: 8px !important; }
          th, td { padding: 4px !important; white-space: normal !important; overflow-wrap: anywhere; }
          thead { display: table-header-group; }
          tr { break-inside: avoid; page-break-inside: avoid; }
          .report-footer { position: fixed; right: 0; bottom: 0; left: 0; background: white !important; }
          .print-only { display: block !important; }
        }
      `}</style>

      <section className="no-print relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-cyan-600 p-7 text-white shadow-xl md:p-9">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.2),transparent_34%)]" />
        <div className="relative grid items-center gap-7 lg:grid-cols-[1fr_230px]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-200">
              Integrated Fleet Reporting
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">Vessel Report</h1>
            <p className="mt-3 max-w-3xl leading-7 text-blue-100">
              Laporan follow-up kapal yang menggabungkan Class Status, PMS, Defect List, dan
              Outstanding REQ / PR dari data dashboard aktif.
            </p>
          </div>
          <div className="rounded-2xl border border-white/20 bg-white p-5 shadow-xl">
            <img
              src="/bks-ship-management-logo.png"
              alt="BKS Ship Management"
              className="mx-auto max-h-24 w-full object-contain"
            />
          </div>
        </div>
      </section>

      <Card className="vessel-report-controls border-blue-100 shadow-sm">
        <CardContent className="p-5">
          <div className="grid gap-4 lg:grid-cols-[1fr_1fr_auto]">
            <div>
              <label className="mb-2 block text-sm font-semibold">Pilih kapal</label>
              <Select value={vesselKey} onValueChange={setVesselKey}>
                <SelectTrigger>
                  <SelectValue placeholder="Select vessel..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_VESSELS_KEY}>All Vessel</SelectItem>
                  {vessels.map((vessel) => (
                    <SelectItem key={vessel.key} value={vessel.key}>
                      {vessel.vesselName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="mb-2 block text-sm font-semibold">Jenis laporan</label>
              <Select
                value={reportType}
                onValueChange={(value) => setReportType(value as VesselReportType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REPORT_TYPES.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end gap-2">
              <Button variant="outline" onClick={() => reportsQ.refetch()}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Refresh
              </Button>
              <Button variant="outline" onClick={() => printReport()}>
                <Printer className="mr-2 h-4 w-4" />
                Print
              </Button>
              <Button className="bg-blue-700 hover:bg-blue-600" onClick={() => printReport(true)}>
                <Download className="mr-2 h-4 w-4" />
                Export PDF
              </Button>
            </div>
          </div>
          {reportsQ.data?.unavailableSources.length ? (
            <div className="mt-4 flex items-center gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <AlertTriangle className="h-4 w-4" />
              Data source unavailable: {reportsQ.data.unavailableSources.join(", ")}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {reportsQ.isLoading ? (
        <Card>
          <CardContent className="py-16 text-center text-muted-foreground">
            Loading vessel data...
          </CardContent>
        </Card>
      ) : selected ? (
        <ReportDocument vessel={selected} reportType={reportType} generatedAt={generatedAt} />
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center py-16 text-center">
            <Ship className="h-12 w-12 text-blue-600" />
            <h2 className="mt-4 text-xl font-semibold">Select a vessel to generate report</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              No data available for selected vessel
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function ReportDocument({
  vessel,
  reportType,
  generatedAt,
}: {
  vessel: VesselReportData;
  reportType: VesselReportType;
  generatedAt: string;
}) {
  const show = (type: VesselReportType) =>
    reportType === type || reportType === "SUMMARY" || reportType === "COMPLETE";
  const classCount = vessel.classSurveys.length + vessel.classFindings.length;
  const pmsCount = vessel.pmsJobs.length || (vessel.pmsSummary ? 1 : 0);
  const totalFollowUp = classCount + pmsCount + vessel.defects.length + vessel.requisitions.length;

  return (
    <article className="vessel-report-document overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
      <header className="border-b-4 border-blue-800 px-6 py-5">
        <div className="flex items-center justify-between gap-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-700">
              BKS Ship Management / Vessel Report
            </p>
            <h2 className="mt-2 text-3xl font-bold text-slate-950">{vessel.vesselName}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {REPORT_TYPES.find((type) => type.value === reportType)?.label}
            </p>
          </div>
          <img
            src="/bks-ship-management-logo.png"
            alt="BKS Ship Management"
            className="h-16 w-auto object-contain"
          />
        </div>
      </header>

      <div className="space-y-6 p-6">
        {totalFollowUp === 0 ? (
          <div className="rounded-xl border border-dashed bg-slate-50 px-5 py-16 text-center font-medium text-slate-500">
            No data available for selected vessel
          </div>
        ) : (
          <>
            {(reportType === "SUMMARY" || reportType === "COMPLETE") && (
              <SummarySection
                classCount={classCount}
                pmsCount={pmsCount}
                defectCount={vessel.defects.length}
                reqCount={vessel.requisitions.length}
                total={totalFollowUp}
              />
            )}
            {show("CLASS") && <ClassSection vessel={vessel} />}
            {show("PMS") && <PmsSection vessel={vessel} />}
            {show("DEFECT") && <DefectSection vessel={vessel} />}
            {show("REQ") && <ReqSection vessel={vessel} />}
          </>
        )}
      </div>

      <footer className="report-footer border-t bg-slate-50 px-6 py-3 text-xs text-slate-500">
        Generated date: {generatedAt}
      </footer>
    </article>
  );
}

function SummarySection({
  classCount,
  pmsCount,
  defectCount,
  reqCount,
  total,
}: {
  classCount: number;
  pmsCount: number;
  defectCount: number;
  reqCount: number;
  total: number;
}) {
  const items = [
    { label: "Class follow-up", value: classCount, icon: ClipboardCheck, color: "text-blue-700" },
    { label: "PMS overdue", value: pmsCount, icon: Wrench, color: "text-indigo-700" },
    { label: "Open defects", value: defectCount, icon: AlertTriangle, color: "text-orange-700" },
    { label: "Outstanding PR", value: reqCount, icon: FileText, color: "text-violet-700" },
  ];
  return (
    <section className="report-section">
      <SectionTitle title="Summary Report" subtitle={`${total} total items require follow-up`} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="rounded-xl border bg-slate-50 p-4">
              <Icon className={`h-5 w-5 ${item.color}`} />
              <p className="mt-3 text-2xl font-bold">{item.value}</p>
              <p className="text-sm text-slate-600">{item.label}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function ClassSection({ vessel }: { vessel: VesselReportData }) {
  const isAllVessels = vessel.key === ALL_VESSELS_KEY;
  return (
    <section className="report-section">
      <SectionTitle
        title="Class Status Report"
        subtitle="Surveys, recommendations, and findings requiring follow-up"
      />
      {vessel.classSurveys.length > 0 && (
        <ReportTable
          headers={[
            ...(isAllVessels ? ["Vessel"] : []),
            "Item",
            "Category",
            "Last Date",
            "Next Date",
            "Status",
            "Remarks",
          ]}
          rows={vessel.classSurveys.map((item) => [
            ...(isAllVessels ? [item.vesselName] : []),
            item.name,
            item.category,
            fmtDate(item.last_date),
            fmtDate(item.next_date),
            bucketLabel[item.followUpStatus],
            item.remarks || "-",
          ])}
        />
      )}
      {vessel.classFindings.length > 0 && (
        <div className="mt-4">
          <div className="mb-2">
            <h4 className="text-sm font-bold text-slate-800">Recommendations / Findings / Memos</h4>
            <p className="text-xs text-slate-500">
              Open class recommendations, memoranda, conditions, findings, and notes requiring
              follow-up
            </p>
          </div>
          <ReportTable
            headers={[
              ...(isAllVessels ? ["Vessel"] : []),
              "Type",
              "Reference No.",
              "Asset",
              "Description",
              "Created Date",
              "Due Date",
              "Status",
            ]}
            rows={vessel.classFindings.map((item) => [
              ...(isAllVessels ? [item.vesselName] : []),
              item.finding_type || "-",
              item.condition_no || "-",
              item.asset || "-",
              item.description || "-",
              fmtDate(item.date_created),
              fmtDate(item.due_date),
              item.status || "OPEN",
            ])}
          />
        </div>
      )}
      {!vessel.classSurveys.length && !vessel.classFindings.length && <NoFollowUp />}
    </section>
  );
}

function PmsSection({ vessel }: { vessel: VesselReportData }) {
  const isAllVessels = vessel.key === ALL_VESSELS_KEY;
  return (
    <section className="report-section">
      <SectionTitle
        title="PMS Report"
        subtitle={
          vessel.pmsSummary
            ? `Period ${vessel.pmsSummary.period} | Fleet status ${vessel.pmsSummary.status} | ${vessel.pmsSummary.overdueJobs} overdue jobs`
            : "Overdue maintenance jobs requiring follow-up"
        }
      />
      {vessel.pmsSummary && (
        <div className="mb-4">
          <ReportTable
            headers={[
              "Period",
              "Report Date",
              "Status",
              "Total Jobs",
              "Overdue Jobs",
              "Overdue %",
              "ME Overdue",
              "AE Overdue",
            ]}
            rows={[
              [
                vessel.pmsSummary.period,
                fmtDate(vessel.pmsSummary.reportDate),
                vessel.pmsSummary.status,
                vessel.pmsSummary.totalJobs.toLocaleString(),
                vessel.pmsSummary.overdueJobs.toLocaleString(),
                `${vessel.pmsSummary.overduePct.toLocaleString()}%`,
                vessel.pmsSummary.meOverdueCount.toLocaleString(),
                vessel.pmsSummary.aeOverdueCount.toLocaleString(),
              ],
            ]}
          />
        </div>
      )}
      {vessel.pmsJobs.length ? (
        <ReportTable
          headers={[
            ...(isAllVessels ? ["Vessel"] : []),
            "Engine",
            "Unit",
            "Job Description",
            "Interval",
            "Max Overdue",
            "Min Overdue",
          ]}
          rows={vessel.pmsJobs.map((item) => [
            ...(isAllVessels ? [item.vesselName] : []),
            item.engineType,
            item.aeUnit || item.engineType,
            item.description,
            item.interval,
            `${item.maxOverdue.toLocaleString()} RH`,
            `${item.minOverdue.toLocaleString()} RH`,
          ])}
        />
      ) : !vessel.pmsSummary ? (
        <NoFollowUp />
      ) : null}
    </section>
  );
}

function DefectSection({ vessel }: { vessel: VesselReportData }) {
  const isAllVessels = vessel.key === ALL_VESSELS_KEY;
  return (
    <section className="report-section">
      <SectionTitle title="Defect Report" subtitle="Open, overdue, and in-progress defects" />
      {vessel.defects.length ? (
        <ReportTable
          headers={[
            ...(isAllVessels ? ["Vessel"] : []),
            "No.",
            "Category",
            "Description",
            "Priority",
            "Inspection",
            "Target",
            "Status",
            "Action / Progress",
          ]}
          rows={vessel.defects.map((item) => [
            ...(isAllVessels ? [item.vesselName] : []),
            item.number,
            item.category,
            item.description,
            item.priority,
            fmtDate(item.inspectionDate),
            fmtDate(item.targetDate),
            item.status,
            item.actionTaken || item.actionPlan || "-",
          ])}
        />
      ) : (
        <NoFollowUp />
      )}
    </section>
  );
}

function ReqSection({ vessel }: { vessel: VesselReportData }) {
  const isAllVessels = vessel.key === ALL_VESSELS_KEY;
  return (
    <section className="report-section">
      <SectionTitle
        title="Outstanding REQ / PR Report"
        subtitle="Open requisitions requiring purchasing or delivery follow-up"
      />
      {vessel.requisitions.length ? (
        <ReportTable
          headers={[
            ...(isAllVessels ? ["Vessel"] : []),
            "Department",
            "PR Number",
            "Category",
            "Req Date",
            "Defect No.",
            "Description",
            "Status",
            "Delivery Place",
            "Remarks",
          ]}
          rows={vessel.requisitions.map((item) => [
            ...(isAllVessels ? [item.vesselName] : []),
            item.department,
            item.prNumber || "-",
            item.category || "-",
            fmtDate(item.reqDate),
            item.defectNumber || "-",
            item.description,
            item.status,
            item.deliveryPlace || "-",
            item.remarks || "-",
          ])}
        />
      ) : (
        <NoFollowUp />
      )}
    </section>
  );
}

function SectionTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-4 border-l-4 border-blue-700 pl-3">
      <h3 className="text-xl font-bold text-slate-950">{title}</h3>
      <p className="text-xs text-slate-500">{subtitle}</p>
    </div>
  );
}

function ReportTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full border-collapse text-xs">
        <thead className="bg-slate-900 text-white">
          <tr>
            {headers.map((header) => (
              <th
                key={header}
                className="border border-slate-700 px-2 py-2 text-left font-semibold"
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={`${row[0]}-${rowIndex}`} className="even:bg-slate-50">
              {row.map((value, cellIndex) => (
                <td
                  key={`${cellIndex}-${value}`}
                  className="border border-slate-200 px-2 py-2 align-top leading-5"
                >
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NoFollowUp() {
  return (
    <div className="rounded-lg border border-dashed bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
      No follow-up items for this section.
    </div>
  );
}
