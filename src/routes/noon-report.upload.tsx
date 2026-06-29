import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  FolderOpen,
  Upload,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  parseNoonWorkbook,
  saveNoonReports,
  type ParsedNoonReport,
} from "@/lib/noon-reports";

export const Route = createFileRoute("/noon-report/upload")({
  head: () => ({ meta: [{ title: "Upload Noon Report | BKS HERI Control" }] }),
  component: NoonReportUpload,
});

type ParsedFile = {
  file: File;
  reports?: ParsedNoonReport[];
  error?: string;
};

function NoonReportUpload() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const folderInput = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [parsed, setParsed] = useState<ParsedFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const excelFiles = useMemo(
    () =>
      files.filter(
        (file) => /\.(xlsx|xlsm|xls)$/i.test(file.name) && !file.name.startsWith("~$"),
      ),
    [files],
  );

  function selectFiles(list: FileList | null) {
    setFiles(list ? Array.from(list) : []);
    setParsed([]);
  }

  async function parseFiles() {
    if (!excelFiles.length) {
      toast.error("Pilih file atau folder yang berisi Excel Noon Report");
      return;
    }
    setBusy(true);
    const results = await Promise.all(
      excelFiles.map(async (file): Promise<ParsedFile> => {
        try {
          return { file, reports: await parseNoonWorkbook(file) };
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
    const reportCount = results.reduce((sum, item) => sum + (item.reports?.length ?? 0), 0);
    reportCount
      ? toast.success(`${reportCount} Noon Report siap disimpan`)
      : toast.error("Tidak ada Noon Report yang berhasil diproses");
  }

  async function saveReports() {
    const reports = parsed.flatMap((item) => item.reports ?? []);
    if (!reports.length) return;
    setSaving(true);
    try {
      await saveNoonReports(reports);
      await queryClient.invalidateQueries({ queryKey: ["noon-reports"] });
      toast.success(`${reports.length} Noon Report tersimpan di database lokal`);
      navigate({ to: "/noon-report" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Noon Report gagal disimpan");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-cyan-600">
            Voyage Performance
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-blue-950">
            Upload Noon Report
          </h1>
          <p className="mt-2 text-muted-foreground">
            File diproses langsung di browser. File Excel asli tidak disimpan ke database.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/noon-report">Kembali ke dashboard</Link>
        </Button>
      </div>

      <Card className="border-blue-100">
        <CardHeader>
          <CardTitle>Pilih sumber data Excel</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="cursor-pointer rounded-xl border border-dashed p-8 text-center transition hover:border-cyan-400 hover:bg-cyan-50/40">
              <FileSpreadsheet className="mx-auto mb-3 h-10 w-10 text-cyan-600" />
              <span className="block font-semibold">Pilih file Excel</span>
              <span className="mt-1 block text-sm text-muted-foreground">
                Mendukung beberapa file `.xlsx`, `.xlsm`, atau `.xls`
              </span>
              <input
                type="file"
                multiple
                accept=".xlsx,.xlsm,.xls"
                className="sr-only"
                onChange={(event) => selectFiles(event.target.files)}
              />
            </label>
            <button
              type="button"
              onClick={() => folderInput.current?.click()}
              className="cursor-pointer rounded-xl border border-dashed p-8 text-center transition hover:border-blue-400 hover:bg-blue-50/40"
            >
              <FolderOpen className="mx-auto mb-3 h-10 w-10 text-blue-600" />
              <span className="block font-semibold">Pilih satu folder</span>
              <span className="mt-1 block text-sm text-muted-foreground">
                Semua workbook Noon Report di dalam folder akan dibaca
              </span>
            </button>
            <input
              ref={folderInput}
              type="file"
              multiple
              className="sr-only"
              onChange={(event) => selectFiles(event.target.files)}
              {...({ webkitdirectory: "", directory: "" } as React.InputHTMLAttributes<HTMLInputElement>)}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-blue-50 p-4">
            <span className="text-sm text-blue-950">
              <strong>{excelFiles.length}</strong> file Excel siap dibaca
              {files.length !== excelFiles.length && (
                <span className="ml-2 text-amber-700">
                  ({files.length - excelFiles.length} file lain diabaikan)
                </span>
              )}
            </span>
            <Button
              onClick={parseFiles}
              disabled={busy || !excelFiles.length}
              className="bg-blue-700 hover:bg-blue-600"
            >
              <Upload className="mr-2 h-4 w-4" />
              {busy ? "Membaca workbook..." : "Baca Noon Report"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {parsed.length > 0 && (
        <Card className="border-blue-100">
          <CardHeader>
            <CardTitle>Hasil pembacaan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {parsed.map((item) => (
              <div
                key={`${item.file.name}-${item.file.size}`}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4"
              >
                <div className="flex items-start gap-3">
                  {item.reports?.length ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-600" />
                  )}
                  <div>
                    <p className="font-semibold">{item.file.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {item.reports?.length
                        ? `${item.reports.length} report: ${item.reports
                            .map((report) => `${report.vesselName} - ${report.reportDate}`)
                            .join(", ")}`
                        : item.error}
                    </p>
                  </div>
                </div>
              </div>
            ))}
            <div className="flex justify-end pt-3">
              <Button
                onClick={saveReports}
                disabled={saving || !parsed.some((item) => item.reports?.length)}
                className="bg-blue-700 hover:bg-blue-600"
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
