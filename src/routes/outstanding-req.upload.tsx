import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  FolderOpen,
  Layers3,
  Upload,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  parseOutstandingReqWorkbook,
  saveOutstandingReqReports,
  type ParsedOutstandingReqReport,
} from "@/lib/outstanding-reqs";

export const Route = createFileRoute("/outstanding-req/upload")({
  head: () => ({ meta: [{ title: "Upload Outstanding REQ | BKS HERI Control" }] }),
  component: OutstandingReqUpload,
});

type ParsedFile = {
  file: File;
  report?: ParsedOutstandingReqReport;
  error?: string;
};

function OutstandingReqUpload() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const folderInput = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [parsed, setParsed] = useState<ParsedFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const excelFiles = useMemo(
    () =>
      files.filter((file) => /\.(xlsx|xlsm|xls)$/i.test(file.name) && !file.name.startsWith("~$")),
    [files],
  );

  function selectFiles(list: FileList | null) {
    setFiles(list ? Array.from(list) : []);
    setParsed([]);
  }

  async function parseFiles() {
    if (!excelFiles.length) {
      toast.error("Pilih file atau folder yang berisi Excel Outstanding REQ");
      return;
    }
    setBusy(true);
    const results = await Promise.all(
      excelFiles.map(async (file): Promise<ParsedFile> => {
        try {
          return { file, report: await parseOutstandingReqWorkbook(file) };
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
    const valid = results.filter((item) => item.report).length;
    if (valid) {
      toast.success(`${valid} workbook Outstanding REQ siap disimpan`);
    } else {
      toast.error("Tidak ada workbook yang berhasil diproses");
    }
  }

  async function saveReports() {
    const reports = parsed.flatMap((item) => (item.report ? [item.report] : []));
    if (!reports.length) return;
    setSaving(true);
    try {
      await saveOutstandingReqReports(reports);
      await queryClient.invalidateQueries({ queryKey: ["outstanding-req-reports"] });
      toast.success(`${reports.length} laporan tersimpan di database lokal`);
      navigate({ to: "/outstanding-req" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Laporan gagal disimpan");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-violet-950 to-purple-600 p-7 text-white shadow-xl md:p-9">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.18),transparent_34%)]" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-200">
              Fleet Requisition Control
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">
              Upload Outstanding REQ
            </h1>
            <p className="mt-3 leading-7 text-violet-100">
              Sistem membaca seluruh data pada sheet DECK dan ENGINE. File asli tetap berada di
              komputer dan tidak disimpan.
            </p>
          </div>
          <Button asChild variant="secondary">
            <Link to="/outstanding-req">Kembali ke dashboard</Link>
          </Button>
        </div>
      </section>

      <Card className="border-violet-100 shadow-sm">
        <CardHeader>
          <CardTitle>Pilih sumber data Excel</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="cursor-pointer rounded-2xl border border-dashed border-violet-200 p-8 text-center transition hover:border-violet-500 hover:bg-violet-50/50">
              <FileSpreadsheet className="mx-auto mb-3 h-10 w-10 text-violet-600" />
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
              className="cursor-pointer rounded-2xl border border-dashed border-blue-200 p-8 text-center transition hover:border-blue-500 hover:bg-blue-50/50"
            >
              <FolderOpen className="mx-auto mb-3 h-10 w-10 text-blue-600" />
              <span className="block font-semibold">Pilih satu folder</span>
              <span className="mt-1 block text-sm text-muted-foreground">
                Semua workbook Excel di dalam folder akan dibaca
              </span>
            </button>
            <input
              ref={folderInput}
              type="file"
              multiple
              className="sr-only"
              onChange={(event) => selectFiles(event.target.files)}
              {...({
                webkitdirectory: "",
                directory: "",
              } as React.InputHTMLAttributes<HTMLInputElement>)}
            />
          </div>

          <div className="rounded-xl border border-violet-100 bg-violet-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-violet-950">
                  {excelFiles.length} file Excel siap dibaca
                </p>
                <p className="mt-1 text-xs text-violet-700">
                  Kolom: PR Number, Category, Req Date, Defect Num, Description, Status, Delivery
                  Place, Recie Date, dan Remarks.
                </p>
              </div>
              <Button
                onClick={parseFiles}
                disabled={busy || !excelFiles.length}
                className="bg-violet-700 hover:bg-violet-600"
              >
                <Upload className="mr-2 h-4 w-4" />
                {busy ? "Membaca DECK & ENGINE..." : "Baca Outstanding REQ"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {parsed.length > 0 && (
        <Card className="border-violet-100 shadow-sm">
          <CardHeader>
            <CardTitle>Hasil pembacaan workbook</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {parsed.map((item) => {
              const deck =
                item.report?.items.filter((row) => row.department === "DECK").length ?? 0;
              const engine =
                item.report?.items.filter((row) => row.department === "ENGINE").length ?? 0;
              return (
                <div
                  key={`${item.file.name}-${item.file.size}`}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4"
                >
                  <div className="flex items-start gap-3">
                    {item.report ? (
                      item.report.items.length ? (
                        <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-600" />
                      )
                    ) : (
                      <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-600" />
                    )}
                    <div>
                      <p className="font-semibold">{item.report?.vesselName ?? item.file.name}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {item.report
                          ? item.report.items.length
                            ? `${item.report.items.length} data ditemukan`
                            : "0 data ditemukan pada sheet DECK/ENGINE"
                          : item.error}
                      </p>
                    </div>
                  </div>
                  {item.report && (
                    <div className="flex items-center gap-3 text-xs font-semibold">
                      <span className="rounded-full bg-blue-50 px-3 py-1.5 text-blue-700">
                        DECK {deck}
                      </span>
                      <span className="rounded-full bg-orange-50 px-3 py-1.5 text-orange-700">
                        ENGINE {engine}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
            <div className="flex items-center justify-between gap-3 pt-3">
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                <Layers3 className="h-4 w-4" />
                Data disimpan per workbook dan dapat diperbarui dengan upload file yang sama.
              </span>
              <Button
                onClick={saveReports}
                disabled={saving || !parsed.some((item) => item.report)}
                className="bg-violet-700 hover:bg-violet-600"
              >
                {saving ? "Menyimpan..." : "Simpan ke database lokal"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
