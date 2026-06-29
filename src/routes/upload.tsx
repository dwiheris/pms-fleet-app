import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  FolderOpen,
  Loader2,
  Upload as UploadIcon,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { extractPdfText } from "@/lib/pdf-extract";
import { type LocalParseResult, parseVesselPdfLocally } from "@/lib/parse-pdf-local";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/upload")({
  head: () => ({ meta: [{ title: "Upload PDF - Class Survey Tracker" }] }),
  component: UploadPage,
});

type ParsedFile = {
  file: File;
  result: LocalParseResult;
};

type FailedFile = {
  fileName: string;
  stage: "Extract PDF" | "Parse report" | "Save database";
  message: string;
};

const VALID_SURVEY_STATUSES = new Set([
  "Not Due",
  "Due",
  "Due Soon",
  "Overdue",
  "Postponed",
  "Completed",
]);

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    return String(error.message);
  }
  return fallback;
}

function databaseError(fileName: string, stage: string, error: unknown) {
  const message = getErrorMessage(error, "Unknown database error");
  return new Error(`${fileName} - ${stage}: ${message}`);
}

function UploadPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<ParsedFile[]>([]);
  const [failedFiles, setFailedFiles] = useState<FailedFile[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [activePreview, setActivePreview] = useState(0);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [phase, setPhase] = useState<"idle" | "extracting" | "parsing" | "preview" | "saving">(
    "idle",
  );

  function selectFiles(selectedFiles: FileList | null) {
    const pdfFiles = Array.from(selectedFiles ?? []).filter(
      (file) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"),
    );

    setFiles(pdfFiles);
    setPreviews([]);
    setFailedFiles([]);
    setSaveError(null);
    setActivePreview(0);
    setProgress({ current: 0, total: pdfFiles.length });
    setPhase("idle");

    if (selectedFiles && pdfFiles.length !== selectedFiles.length) {
      toast.info("Only PDF files were selected");
    }
  }

  async function handleParse() {
    if (files.length === 0) return;

    const parsedFiles: ParsedFile[] = [];
    const parseFailures: FailedFile[] = [];
    setFailedFiles([]);
    setSaveError(null);
    setProgress({ current: 0, total: files.length });

    for (let index = 0; index < files.length; index++) {
      const file = files[index];
      setProgress({ current: index + 1, total: files.length });

      try {
        setPhase("extracting");
        let text: string;
        try {
          text = await extractPdfText(file);
        } catch (error: unknown) {
          parseFailures.push({
            fileName: file.webkitRelativePath || file.name,
            stage: "Extract PDF",
            message: getErrorMessage(error, "PDF text could not be extracted"),
          });
          continue;
        }
        setPhase("parsing");
        let result: LocalParseResult;
        try {
          result = parseVesselPdfLocally(text, file.name);
        } catch (error: unknown) {
          parseFailures.push({
            fileName: file.webkitRelativePath || file.name,
            stage: "Parse report",
            message: getErrorMessage(error, "Report format could not be parsed"),
          });
          continue;
        }
        parsedFiles.push({ file, result });
      } catch (error: unknown) {
        console.error(error);
        parseFailures.push({
          fileName: file.webkitRelativePath || file.name,
          stage: "Parse report",
          message: getErrorMessage(error, "Failed to parse PDF"),
        });
      }
    }

    setPreviews(parsedFiles);
    setFailedFiles(parseFailures);
    setActivePreview(0);

    if (parsedFiles.length > 0) {
      const surveyCount = parsedFiles.reduce(
        (total, item) => total + item.result.surveys.length,
        0,
      );
      setPhase("preview");
      toast.success(`Parsed ${parsedFiles.length} PDF with ${surveyCount} survey items`);
    } else {
      setPhase("idle");
    }

    if (parseFailures.length > 0) {
      toast.error(`${parseFailures.length} PDF failed to parse`, {
        description: parseFailures
          .slice(0, 3)
          .map((failure) => failure.fileName)
          .join("\n"),
      });
    }
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (previews.length === 0) throw new Error("Nothing to save");
      setPhase("saving");
      setSaveError(null);
      const vesselIds: string[] = [];

      for (const preview of previews) {
        const vessel = preview.result.vessel;
        const fileName = preview.file.webkitRelativePath || preview.file.name;
        let existingQuery = supabase.from("vessels").select("id");
        if (vessel.imo_number) {
          existingQuery = existingQuery.eq("imo_number", vessel.imo_number);
        } else if (vessel.class_number) {
          existingQuery = existingQuery
            .eq("class_society", vessel.class_society)
            .eq("class_number", vessel.class_number);
        } else {
          existingQuery = existingQuery
            .eq("class_society", vessel.class_society)
            .ilike("name", vessel.name);
        }
        const { data: existingVessels, error: lookupError } = await existingQuery.limit(1);
        if (lookupError) throw databaseError(fileName, "checking existing vessel", lookupError);

        const vesselPayload = {
            name: vessel.name,
            class_society: vessel.class_society,
            class_number: vessel.class_number ?? null,
            imo_number: vessel.imo_number ?? null,
            flag: vessel.flag ?? null,
            port_of_registry: vessel.port_of_registry ?? null,
            call_sign: vessel.call_sign ?? null,
            vessel_type: vessel.vessel_type ?? null,
            owner: vessel.owner ?? null,
            manager: vessel.manager ?? null,
            built_date: vessel.built_date ?? null,
            report_date: vessel.report_date ?? null,
            source_pdf_name: preview.file.name,
        };
        const existingVesselId = existingVessels?.[0]?.id;
        const vesselRequest = existingVesselId
          ? supabase.from("vessels").update(vesselPayload).eq("id", existingVesselId)
          : supabase.from("vessels").insert(vesselPayload);
        const { data: vesselRow, error: vesselError } = await vesselRequest
          .select("id")
          .single();
        if (vesselError) throw databaseError(fileName, "saving vessel", vesselError);

        const vesselId = vesselRow.id as string;
        vesselIds.push(vesselId);

        const { error: clearSurveyError } = await supabase
          .from("surveys")
          .delete()
          .eq("vessel_id", vesselId);
        if (clearSurveyError) {
          throw databaseError(fileName, "replacing old survey items", clearSurveyError);
        }
        const { error: clearFindingError } = await supabase
          .from("findings")
          .delete()
          .eq("vessel_id", vesselId);
        if (clearFindingError) {
          throw databaseError(fileName, "replacing old findings", clearFindingError);
        }

        if (preview.result.surveys.length > 0) {
          const { error: surveyError } = await supabase.from("surveys").insert(
            preview.result.surveys.map((survey) => ({
              vessel_id: vesselId,
              category: survey.category,
              code: survey.code ?? null,
              name: survey.name,
              last_date: survey.last_date ?? null,
              next_date: survey.next_date ?? null,
              range_start: survey.range_start ?? null,
              range_end: survey.range_end ?? null,
              status:
                survey.status && VALID_SURVEY_STATUSES.has(survey.status)
                  ? (survey.status as
                      | "Not Due"
                      | "Due"
                      | "Due Soon"
                      | "Overdue"
                      | "Postponed"
                      | "Completed")
                  : null,
              remarks:
                survey.status && !VALID_SURVEY_STATUSES.has(survey.status)
                  ? [survey.remarks, `Report status: ${survey.status}`].filter(Boolean).join("; ")
                  : (survey.remarks ?? null),
            })),
          );
          if (surveyError) throw databaseError(fileName, "saving survey items", surveyError);
        }

        if (preview.result.findings.length > 0) {
          const { error: findingError } = await supabase.from("findings").insert(
            preview.result.findings.map((finding) => ({
              vessel_id: vesselId,
              condition_no: finding.condition_no ?? null,
              status: finding.status ?? null,
              finding_type: finding.finding_type ?? null,
              asset: finding.asset ?? null,
              description: finding.description ?? null,
              date_created: finding.date_created ?? null,
              due_date: finding.due_date ?? null,
            })),
          );
          if (findingError) throw databaseError(fileName, "saving findings", findingError);
        }
      }

      return vesselIds;
    },
    onSuccess: (vesselIds) => {
      qc.invalidateQueries({ queryKey: ["vessels"] });
      qc.invalidateQueries({ queryKey: ["surveys-all"] });
      toast.success(`${vesselIds.length} vessel saved to database`);

      if (vesselIds.length === 1) {
        navigate({ to: "/vessels/$id", params: { id: vesselIds[0] } });
      } else {
        navigate({ to: "/class-status" });
      }
    },
    onError: (error: unknown) => {
      const message = getErrorMessage(error, "Failed to save");
      setSaveError(message);
      toast.error("Failed to save", { description: message });
      setPhase("preview");
    },
  });

  const busy = phase === "extracting" || phase === "parsing" || phase === "saving";
  const preview = previews[activePreview]?.result;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Upload class report PDF</h1>
        <p className="text-muted-foreground">
          Reads BKI, KR (Korean Register), and ABS status reports locally without an AI service.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>1. Select PDF files</CardTitle>
          <CardDescription>
            Upload one or more Vessel Status Report PDFs, or select a folder containing PDFs.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="pdf">PDF files</Label>
              <Input
                id="pdf"
                type="file"
                accept="application/pdf,.pdf"
                multiple
                onChange={(event) => selectFiles(event.target.files)}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="pdf-folder">Folder containing PDFs</Label>
              <div className="relative">
                <FolderOpen className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="pdf-folder"
                  type="file"
                  accept="application/pdf,.pdf"
                  multiple
                  className="pl-9"
                  {...({
                    webkitdirectory: "",
                    directory: "",
                  } as React.InputHTMLAttributes<HTMLInputElement>)}
                  onChange={(event) => selectFiles(event.target.files)}
                />
              </div>
            </div>
          </div>

          {files.length > 0 && (
            <div className="rounded-md border">
              <div className="flex items-center justify-between border-b px-3 py-2 text-sm font-medium">
                <span>{files.length} PDF selected</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    setFiles([]);
                    setPreviews([]);
                    setFailedFiles([]);
                    setSaveError(null);
                    setPhase("idle");
                  }}
                >
                  <X className="mr-1 h-4 w-4" /> Clear
                </Button>
              </div>
              <div className="max-h-40 overflow-auto p-2">
                {files.map((file) => (
                  <div
                    key={`${file.webkitRelativePath}-${file.name}-${file.size}`}
                    className="flex items-center gap-2 px-2 py-1 text-sm text-muted-foreground"
                  >
                    <FileText className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">
                      {file.webkitRelativePath || file.name}
                    </span>
                    <span>{(file.size / 1024).toFixed(0)} KB</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <Button onClick={handleParse} disabled={files.length === 0 || busy}>
            {(phase === "extracting" || phase === "parsing") && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            )}
            {phase !== "extracting" && phase !== "parsing" && (
              <UploadIcon className="mr-2 h-4 w-4" />
            )}
            {phase === "extracting"
              ? `Extracting ${progress.current}/${progress.total}...`
              : phase === "parsing"
                ? `Reading data ${progress.current}/${progress.total}...`
                : `Parse ${files.length} PDF${files.length > 1 ? "s" : ""}`}
          </Button>
        </CardContent>
      </Card>

      {failedFiles.length > 0 && (
        <Card className="border-red-200 bg-red-50/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-red-700">
              <AlertTriangle className="h-5 w-5" />
              Failed files ({failedFiles.length})
            </CardTitle>
            <CardDescription>
              File berikut tidak ikut ke preview atau proses save. Periksa detail kesalahannya.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {failedFiles.map((failure, index) => (
              <div
                key={`${failure.fileName}-${failure.stage}-${index}`}
                className="rounded-md border border-red-200 bg-white p-3 text-sm"
              >
                <p className="font-semibold text-red-800">{failure.fileName}</p>
                <p className="mt-1 text-xs font-medium uppercase tracking-wide text-red-600">
                  {failure.stage}
                </p>
                <p className="mt-1 text-muted-foreground">{failure.message}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {preview && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-success" /> 2. Preview and confirm
            </CardTitle>
            <CardDescription>
              Review {previews.length} parsed PDF{previews.length > 1 ? "s" : ""} before saving.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {saveError && (
              <div className="rounded-md border border-red-200 bg-red-50 p-4">
                <div className="flex items-center gap-2 font-semibold text-red-700">
                  <AlertTriangle className="h-4 w-4" />
                  Database save failed
                </div>
                <p className="mt-2 text-sm text-red-700">{saveError}</p>
              </div>
            )}
            {previews.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {previews.map((item, index) => (
                  <Button
                    key={`${item.file.name}-${index}`}
                    type="button"
                    size="sm"
                    variant={activePreview === index ? "default" : "outline"}
                    onClick={() => setActivePreview(index)}
                  >
                    {index + 1}. {item.result.vessel.name}
                  </Button>
                ))}
              </div>
            )}

            <div className="text-sm text-muted-foreground">
              Source:{" "}
              {previews[activePreview].file.webkitRelativePath || previews[activePreview].file.name}
            </div>

            {preview.warnings.length > 0 && (
              <div className="rounded-md border border-warning/50 bg-warning/10 p-4">
                <div className="flex items-center gap-2 font-medium text-warning-foreground">
                  <AlertTriangle className="h-4 w-4" />
                  Review required
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                  {preview.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid gap-3 md:grid-cols-2">
              <Info label="Vessel" value={preview.vessel.name} strong />
              <Info label="Class society" value={<Badge>{preview.vessel.class_society}</Badge>} />
              <Info label="IMO" value={preview.vessel.imo_number ?? "-"} />
              <Info label="Class no." value={preview.vessel.class_number ?? "-"} />
              <Info label="Flag" value={preview.vessel.flag ?? "-"} />
              <Info label="Port of registry" value={preview.vessel.port_of_registry ?? "-"} />
              <Info label="Owner" value={preview.vessel.owner ?? "-"} />
              <Info label="Manager" value={preview.vessel.manager ?? "-"} />
            </div>

            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Survey items ({preview.surveys.length})</h3>
                {(preview.vessel.class_society === "NK" ||
                  preview.vessel.class_society === "ABS") && (
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    {(
                      preview.vessel.class_society === "NK"
                        ? (["Class", "Statutory", "CMS"] as const)
                        : (["Class", "Statutory", "CMS"] as const)
                    ).map((category) => (
                      <Badge key={category} variant="outline">
                        {category}:{" "}
                        {preview.surveys.filter((survey) => survey.category === category).length}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
              <div className="max-h-96 overflow-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Category</TableHead>
                      <TableHead>Code / Asset UID</TableHead>
                      <TableHead>Item</TableHead>
                      <TableHead>Last</TableHead>
                      <TableHead>Next</TableHead>
                      <TableHead>Details</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.surveys.map((survey, index) => (
                      <TableRow key={index}>
                        <TableCell>
                          <Badge variant="outline">{survey.category}</Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{survey.code ?? "-"}</TableCell>
                        <TableCell>{survey.name}</TableCell>
                        <TableCell>{survey.last_date ?? "-"}</TableCell>
                        <TableCell>{survey.next_date ?? "-"}</TableCell>
                        <TableCell className="max-w-sm text-xs text-muted-foreground">
                          {survey.remarks ?? "-"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>

            {preview.findings.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-semibold">
                  Findings / Memos ({preview.findings.length})
                </h3>
                <ul className="space-y-2 text-sm">
                  {preview.findings.map((finding, index) => (
                    <li key={index} className="rounded border p-3">
                      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                        {finding.condition_no && <span>#{finding.condition_no}</span>}
                        {finding.status && <Badge variant="outline">{finding.status}</Badge>}
                        {finding.finding_type && (
                          <Badge variant="outline">{finding.finding_type}</Badge>
                        )}
                        {finding.due_date && <span>Due {finding.due_date}</span>}
                      </div>
                      {finding.description && <div className="mt-1">{finding.description}</div>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
                {saveMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save {previews.length} vessel{previews.length > 1 ? "s" : ""} to database
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setPreviews([]);
                  setSaveError(null);
                  setPhase("idle");
                }}
              >
                Discard
              </Button>
              <Link
                to="/"
                className="ml-auto self-center text-sm text-muted-foreground hover:underline"
              >
                Cancel
              </Link>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Info({
  label,
  value,
  strong,
}: {
  label: string;
  value: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={strong ? "text-lg font-semibold" : "text-sm"}>{value}</div>
    </div>
  );
}
