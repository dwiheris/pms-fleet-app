import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { parsePmsWorkbook, savePmsVessels, type ParsedPmsVessel } from "@/lib/pms";

export const Route = createFileRoute("/pms/upload")({
  head: () => ({ meta: [{ title: "Upload PMS Excel | BKS HERI Control" }] }),
  component: PmsUpload,
});

type ParsedFile = {
  file: File;
  vessel?: ParsedPmsVessel;
  error?: string;
};

function PmsUpload() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [files, setFiles] = useState<File[]>([]);
  const [parsed, setParsed] = useState<ParsedFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const excelFiles = useMemo(
    () => files.filter((file) => /\.(xlsx|xlsm)$/i.test(file.name)),
    [files],
  );

  function selectFiles(list: FileList | null) {
    setFiles(list ? Array.from(list) : []);
    setParsed([]);
  }

  async function parseFiles() {
    if (excelFiles.length === 0) {
      toast.error("Pilih minimal satu file .xlsx atau .xlsm");
      return;
    }
    setBusy(true);
    const results = await Promise.all(
      excelFiles.map(async (file): Promise<ParsedFile> => {
        try {
          return { file, vessel: await parsePmsWorkbook(file) };
        } catch (error) {
          return {
            file,
            error: error instanceof Error ? error.message : "Workbook tidak dapat dibaca",
          };
        }
      }),
    );
    setParsed(results);
    setBusy(false);
    const valid = results.filter((result) => result.vessel).length;
    if (valid) toast.success(`${valid} workbook PMS siap disimpan`);
    else toast.error("Tidak ada workbook yang berhasil diproses");
  }

  async function saveReports() {
    const vessels = parsed.flatMap((result) => (result.vessel ? [result.vessel] : []));
    if (!period || vessels.length === 0) return;
    setSaving(true);
    try {
      await savePmsVessels(period, vessels);
      await queryClient.invalidateQueries({ queryKey: ["pms-periods"] });
      await queryClient.invalidateQueries({ queryKey: ["pms-fleet"] });
      toast.success(`Laporan PMS ${period} tersimpan di database lokal`);
      navigate({ to: "/pms/dashboard" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan laporan PMS");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-blue-600">
            Planned Maintenance System
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Upload PMS Excel</h1>
          <p className="mt-2 text-muted-foreground">
            Workbook dibaca langsung di browser. File asli tidak diunggah atau disimpan.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/pms/dashboard">Kembali ke dashboard</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>1. Pilih periode dan workbook</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="max-w-xs">
            <label className="mb-2 block text-sm font-medium">Periode laporan</label>
            <Input
              type="month"
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
            />
          </div>
          <label className="block cursor-pointer rounded-xl border border-dashed p-8 text-center transition hover:border-blue-400 hover:bg-blue-50/40">
            <FileSpreadsheet className="mx-auto mb-3 h-9 w-9 text-blue-600" />
            <span className="block font-semibold">Pilih beberapa file Excel PMS</span>
            <span className="mt-1 block text-sm text-muted-foreground">
              Mendukung `.xlsx` dan `.xlsm`
            </span>
            <input
              type="file"
              multiple
              accept=".xlsx,.xlsm"
              className="sr-only"
              onChange={(event) => selectFiles(event.target.files)}
            />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted p-4">
            <span className="text-sm">
              <strong>{excelFiles.length}</strong> file Excel dipilih
              {files.length !== excelFiles.length && (
                <span className="ml-2 text-amber-700">
                  ({files.length - excelFiles.length} file lain diabaikan)
                </span>
              )}
            </span>
            <Button onClick={parseFiles} disabled={busy || excelFiles.length === 0}>
              <Upload className="mr-2 h-4 w-4" />
              {busy ? "Membaca workbook..." : "Baca data PMS"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {parsed.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>2. Periksa hasil parsing</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {parsed.map((result) => (
              <div
                key={`${result.file.name}-${result.file.size}`}
                className="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-4"
              >
                <div className="flex items-start gap-3">
                  {result.vessel ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-600" />
                  )}
                  <div>
                    <p className="font-medium">{result.vessel?.name ?? result.file.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {result.vessel
                        ? `${result.vessel.totalJobs.toLocaleString()} job, ${result.vessel.overdueJobs.toLocaleString()} overdue, ME ${result.vessel.meRunningHours.rh?.toLocaleString() ?? "-"} RH`
                        : result.error}
                    </p>
                  </div>
                </div>
                {result.vessel && (
                  <div className="text-right text-sm">
                    <p className="font-semibold">{result.vessel.status}</p>
                    <p className="text-muted-foreground">
                      {result.vessel.meOverdueCount} ME / {result.vessel.aeOverdueCount} AE overdue
                    </p>
                  </div>
                )}
              </div>
            ))}
            <div className="flex justify-end pt-3">
              <Button
                onClick={saveReports}
                disabled={saving || !parsed.some((result) => result.vessel)}
              >
                {saving ? "Menyimpan ke database lokal..." : "Simpan hasil parsing"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
