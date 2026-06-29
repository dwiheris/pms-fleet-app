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
  parseDefectWorkbook,
  saveDefectReports,
  type ParsedDefectReport,
} from "@/lib/defects";

export const Route = createFileRoute("/defects/upload")({
  head: () => ({ meta: [{ title: "Upload Defect List | BKS HERI Control" }] }),
  component: DefectUpload,
});

type ParsedFile = {
  file: File;
  report?: ParsedDefectReport;
  error?: string;
};

function DefectUpload() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const folderInput = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [parsed, setParsed] = useState<ParsedFile[]>([]);
  const [busy, setBusy] = useState(false);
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
    if (excelFiles.length === 0) {
      toast.error("Pilih file atau folder yang berisi Excel Defect List");
      return;
    }
    setBusy(true);
    const results = await Promise.all(
      excelFiles.map(async (file): Promise<ParsedFile> => {
        try {
          return { file, report: await parseDefectWorkbook(file) };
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
    const valid = results.filter((result) => result.report).length;
    valid
      ? toast.success(`${valid} laporan Defect List siap disimpan`)
      : toast.error("Tidak ada laporan yang berhasil diproses");
  }

  async function saveReports() {
    const reports = parsed.flatMap((result) => (result.report ? [result.report] : []));
    if (!reports.length) return;
    try {
      await saveDefectReports(reports);
      await queryClient.invalidateQueries({ queryKey: ["defect-reports"] });
      toast.success(`${reports.length} laporan tersimpan di database lokal`);
      navigate({ to: "/defects" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Laporan gagal disimpan");
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-orange-600">
            Defect Control
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Upload Defect List</h1>
          <p className="mt-2 text-muted-foreground">
            Pilih file satuan atau satu folder. File asli tetap di komputer dan tidak disimpan.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/defects">Kembali ke dashboard</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Pilih sumber data Excel</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="cursor-pointer rounded-xl border border-dashed p-7 text-center transition hover:border-orange-400 hover:bg-orange-50/40">
              <FileSpreadsheet className="mx-auto mb-3 h-9 w-9 text-orange-600" />
              <span className="block font-semibold">Pilih file Excel</span>
              <span className="mt-1 block text-sm text-muted-foreground">
                Bisa memilih beberapa file sekaligus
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
              className="cursor-pointer rounded-xl border border-dashed p-7 text-center transition hover:border-blue-400 hover:bg-blue-50/40"
            >
              <FolderOpen className="mx-auto mb-3 h-9 w-9 text-blue-600" />
              <span className="block font-semibold">Pilih satu folder</span>
              <span className="mt-1 block text-sm text-muted-foreground">
                Semua Excel di dalam folder akan dibaca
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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted p-4">
            <span className="text-sm">
              <strong>{excelFiles.length}</strong> file Excel siap dibaca
              {files.length !== excelFiles.length && (
                <span className="ml-2 text-amber-700">
                  ({files.length - excelFiles.length} file lain diabaikan)
                </span>
              )}
            </span>
            <Button onClick={parseFiles} disabled={busy || excelFiles.length === 0}>
              <Upload className="mr-2 h-4 w-4" />
              {busy ? "Membaca workbook..." : "Baca Defect List"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {parsed.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Hasil pembacaan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {parsed.map((result) => (
              <div
                key={`${result.file.name}-${result.file.size}`}
                className="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-4"
              >
                <div className="flex items-start gap-3">
                  {result.report ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-600" />
                  )}
                  <div>
                    <p className="font-semibold">
                      {result.report?.vesselName ?? result.file.name}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {result.report
                        ? `${result.report.defects.length} defect dari sheet ${result.report.sheetName}`
                        : result.error}
                    </p>
                  </div>
                </div>
                {result.report && (
                  <span className="text-xs text-muted-foreground">
                    {result.report.sourcePath}
                  </span>
                )}
              </div>
            ))}
            <div className="flex justify-end pt-3">
              <Button onClick={saveReports} disabled={!parsed.some((result) => result.report)}>
                Simpan hasil parsing
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
